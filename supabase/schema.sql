-- Acquisti in Lume (Nico, 20 novembre 2026). Da incollare una volta in Supabase → SQL Editor → Run.
-- Il saldo del Lume e le consegne stanno solo qui: il gioco li legge tramite api/ e non può scriverli.
-- Le funzioni che muovono il Lume girano solo col service role (dalle funzioni Vercel), mai dal browser.

create table if not exists public.wallets (
  user_id uuid primary key references auth.users on delete cascade,
  lume integer not null default 0 check (lume >= 0),
  updated_at timestamptz not null default now()
);

-- Un pagamento Stripe = una riga: la chiave è la sessione di Checkout, così un webhook ripetuto non accredita due volte.
create table if not exists public.purchases (
  session_id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  pack text not null,
  lume integer not null,
  amount_cents integer not null,
  currency text not null,
  created_at timestamptz not null default now()
);

-- Cosa il server ha consegnato dopo una spesa in Lume; il gioco lo applica al profilo e poi lo segna come ritirato.
create table if not exists public.grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  item text not null,
  cost integer not null,
  payload jsonb not null,
  claimed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists grants_open on public.grants (user_id) where not claimed;
-- Offerte del giorno e pacchetto di risorse: una volta per giorno UTC anche con due richieste insieme (2 dicembre 2026:
-- prima il controllo in api/spend.ts e l'inserimento erano separati, due clic contemporanei passavano entrambi).
create unique index if not exists grants_daily on public.grants (user_id, item, ((created_at at time zone 'utc')::date))
  where item = 'resources' or item like 'offer:%';

-- Oggetti estetici posseduti (uno per tipo).
create table if not exists public.owned (
  user_id uuid not null references auth.users on delete cascade,
  item text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item)
);

-- Ognuno vede solo le sue righe; nessuna regola di scrittura = dal browser non si scrive niente.
alter table public.wallets enable row level security;
alter table public.purchases enable row level security;
alter table public.grants enable row level security;
alter table public.owned enable row level security;
drop policy if exists "own wallet" on public.wallets;
create policy "own wallet" on public.wallets for select using (auth.uid() = user_id);
drop policy if exists "own purchases" on public.purchases;
create policy "own purchases" on public.purchases for select using (auth.uid() = user_id);
drop policy if exists "own grants" on public.grants;
create policy "own grants" on public.grants for select using (auth.uid() = user_id);
drop policy if exists "own items" on public.owned;
create policy "own items" on public.owned for select using (auth.uid() = user_id);

-- Accredito dopo un pagamento confermato da Stripe. Ritorna false se la sessione era già stata accreditata.
create or replace function public.credit_lume(p_session text, p_user uuid, p_pack text, p_lume integer, p_amount integer, p_currency text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into purchases (session_id, user_id, pack, lume, amount_cents, currency)
  values (p_session, p_user, p_pack, p_lume, p_amount, p_currency)
  on conflict (session_id) do nothing;
  if not found then
    return false;
  end if;
  insert into wallets (user_id, lume) values (p_user, p_lume)
  on conflict (user_id) do update set lume = wallets.lume + excluded.lume, updated_at = now();
  return true;
end $$;

-- Spesa: scala il Lume solo se basta, registra l'oggetto estetico (se c'è) e la consegna, tutto insieme o niente.
create or replace function public.spend_lume(p_user uuid, p_item text, p_cost integer, p_payload jsonb, p_own text)
returns table (grant_id uuid, lume integer) language plpgsql security definer set search_path = public as $$
declare
  left_lume integer;
  gid uuid;
begin
  if p_cost <= 0 then
    raise exception 'bad_cost';
  end if;
  update wallets set lume = wallets.lume - p_cost, updated_at = now()
  where user_id = p_user and wallets.lume >= p_cost
  returning wallets.lume into left_lume;
  if not found then
    raise exception 'insufficient_lume';
  end if;
  if p_own is not null then
    insert into owned (user_id, item) values (p_user, p_own); -- già posseduto = errore = niente scalato
  end if;
  insert into grants (user_id, item, cost, payload) values (p_user, p_item, p_cost, p_payload) returning id into gid;
  return query select gid, left_lume;
end $$;

-- Rimborso da Stripe (2 dicembre 2026): toglie le Gemme di quel pagamento, in proporzione se il rimborso è parziale e una
-- volta sola anche se Stripe ripete l'evento. Il saldo non scende sotto zero: le Gemme già spese restano spese.
alter table public.purchases add column if not exists lume_refunded integer not null default 0;
create or replace function public.refund_lume(p_session text, p_refunded integer)
returns integer language plpgsql security definer set search_path = public as $$
declare
  r purchases;
  target integer;
  delta integer;
begin
  select * into r from purchases where session_id = p_session for update;
  if not found then
    return -1;
  end if;
  target := least(r.lume, floor(r.lume::numeric * p_refunded / r.amount_cents)::integer);
  delta := target - r.lume_refunded;
  if delta <= 0 then
    return 0;
  end if;
  update purchases set lume_refunded = target where session_id = p_session;
  update wallets set lume = greatest(wallets.lume - delta, 0), updated_at = now() where user_id = r.user_id;
  return delta;
end $$;
revoke all on function public.refund_lume(text, integer) from public, anon, authenticated;
grant execute on function public.refund_lume(text, integer) to service_role;

revoke all on function public.credit_lume(text, uuid, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.spend_lume(uuid, text, integer, jsonb, text) from public, anon, authenticated;
grant execute on function public.credit_lume(text, uuid, text, integer, integer, text) to service_role;
grant execute on function public.spend_lume(uuid, text, integer, jsonb, text) to service_role;

-- Feedback dei giocatori dal tasto in home (Nico, 1 dicembre 2026). Scrive solo il server (api/feedback.ts); si legge
-- dalla dashboard di Supabase (Table Editor → feedback). Nessuna regola di riga = dal browser non si legge né si scrive.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 1 and 2000),
  user_id uuid references auth.users on delete set null,
  email text,
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- Limite anti-spam del feedback (audit 1 dicembre 2026): impronta dell'indirizzo, non l'IP in chiaro.
alter table public.feedback add column if not exists ip_hash text;
create index if not exists feedback_ip_time on public.feedback (ip_hash, created_at);

-- Cassa del Comandante (1 dicembre 2026): pagamento che porta Lume, risorse e un oggetto estetico, tutto insieme o niente.
-- Come credit_lume, ma con la consegna (p_bag) e l'oggetto (p_item) nella stessa transazione.
create or replace function public.credit_bundle(p_session text, p_user uuid, p_pack text, p_lume integer, p_amount integer, p_currency text, p_bag jsonb, p_item text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not credit_lume(p_session, p_user, p_pack, p_lume, p_amount, p_currency) then
    return false;
  end if;
  insert into grants (user_id, item, cost, payload) values (p_user, 'bundle:' || p_pack, 0, jsonb_build_object('kind', 'bag', 'bag', p_bag));
  insert into owned (user_id, item) values (p_user, p_item) on conflict do nothing;
  insert into grants (user_id, item, cost, payload) values (p_user, 'cosmetic', 0, jsonb_build_object('kind', 'cosmetic', 'item', p_item));
  return true;
end $$;
revoke all on function public.credit_bundle(text, uuid, text, integer, integer, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.credit_bundle(text, uuid, text, integer, integer, text, jsonb, text) to service_role;

-- Permessi espliciti sulle tabelle (3 dicembre 2026, progetto nuovo): sui progetti Supabase creati dopo il 30 maggio 2026 le
-- tabelle non hanno più i permessi di base per l'API, quindi il server (service_role) va abilitato a mano. I giocatori leggono
-- solo le proprie consegne (policy "own grants"); anon niente.
grant usage on schema public to service_role, authenticated;
grant select, insert, update, delete on public.wallets, public.purchases, public.grants, public.owned, public.feedback to service_role;
grant select on public.grants to authenticated;

-- Salvataggio online (9 dicembre 2026, feedback: "it doesn't show me my progression from my computer on my phone"): una riga
-- per account col profilo intero; ognuno legge e scrive solo la sua dal gioco (src/online/cloudSave.ts). Limite di grandezza.
create table if not exists public.saves (
  user_id uuid primary key references auth.users on delete cascade,
  profile jsonb not null check (octet_length(profile::text) < 1000000),
  runs integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.saves enable row level security;
drop policy if exists "own save read" on public.saves;
drop policy if exists "own save insert" on public.saves;
drop policy if exists "own save update" on public.saves;
create policy "own save read" on public.saves for select to authenticated using (auth.uid() = user_id);
create policy "own save insert" on public.saves for insert to authenticated with check (auth.uid() = user_id);
create policy "own save update" on public.saves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.saves to authenticated;
grant select, insert, update, delete on public.saves to service_role;

-- Amici e clan (Nico, 9 dicembre 2026: "amici e clan sì, il multiplayer competitivo no, non c'è abbastanza gente"; nella Sala
-- Radar, account obbligatorio). Una riga pubblica per comandante (nome, codice amico, numeri), letta da tutti gli account e
-- scritta solo dal suo; il clan si cambia solo con le funzioni qui sotto. I numeri li manda il gioco (src/online/social.ts):
-- chi modifica il salvataggio può gonfiarli, come le risorse.
create table if not exists public.clans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 24),
  tag text not null check (tag ~ '^[A-Z0-9]{2,4}$'),
  owner uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists clans_name on public.clans (lower(name));
create unique index if not exists clans_tag on public.clans (tag);
-- stemma e colore del clan (Nico, 10 dicembre 2026: "simboli che si può scegliere per il clan"): id di un'icona di
-- src/data/clanEmblems.ts e indice del colore; li cambia solo il capo (set_clan_emblem)
alter table public.clans add column if not exists emblem text not null default 'eagle-emblem' check (emblem ~ '^[a-z0-9-]{2,40}$');
alter table public.clans add column if not exists color smallint not null default 0 check (color between 0 and 7);

create table if not exists public.players (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  runs integer not null default 0 check (runs >= 0),
  wins integer not null default 0 check (wins >= 0 and wins <= runs),
  best integer not null default 0 check (best >= 0),
  score integer generated always as (wins * 100 + runs * 10) stored,
  clan_id uuid references public.clans on delete set null,
  clan_joined timestamptz,
  last_seen timestamptz not null default now()
);
create index if not exists players_clan on public.players (clan_id);
create index if not exists players_name on public.players (lower(name));

-- Amicizia = due righe (io → te e te → me); una sola = richiesta in attesa. Ognuno toglie le righe in cui compare.
create table if not exists public.friend_links (
  from_id uuid not null references auth.users on delete cascade,
  to_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index if not exists friend_links_to on public.friend_links (to_id);

-- Invito di un amico in una stanza privata del multiplayer (il codice di 8 lettere della stanza).
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users on delete cascade,
  to_id uuid not null references auth.users on delete cascade,
  room text not null check (room ~ '^[A-Z]{8}$'),
  created_at timestamptz not null default now()
);
create index if not exists invites_to on public.invites (to_id);

create table if not exists public.clan_messages (
  id bigint generated always as identity primary key,
  clan_id uuid not null references public.clans on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists clan_messages_clan on public.clan_messages (clan_id, id desc);

alter table public.clans enable row level security;
alter table public.players enable row level security;
alter table public.friend_links enable row level security;
alter table public.invites enable row level security;
alter table public.clan_messages enable row level security;

-- il clan di chi chiama (per le regole della chat)
create or replace function public.my_clan() returns uuid language sql stable security definer set search_path = public as $$
  select clan_id from players where user_id = auth.uid()
$$;

drop policy if exists "clans read" on public.clans;
create policy "clans read" on public.clans for select to authenticated using (true);
drop policy if exists "players read" on public.players;
drop policy if exists "own player insert" on public.players;
drop policy if exists "own player update" on public.players;
create policy "players read" on public.players for select to authenticated using (true);
create policy "own player insert" on public.players for insert to authenticated with check (auth.uid() = user_id);
create policy "own player update" on public.players for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "links read" on public.friend_links;
drop policy if exists "links insert" on public.friend_links;
drop policy if exists "links delete" on public.friend_links;
create policy "links read" on public.friend_links for select to authenticated using (auth.uid() in (from_id, to_id));
create policy "links insert" on public.friend_links for insert to authenticated with check (auth.uid() = from_id);
create policy "links delete" on public.friend_links for delete to authenticated using (auth.uid() in (from_id, to_id));
drop policy if exists "invites read" on public.invites;
drop policy if exists "invites insert" on public.invites;
drop policy if exists "invites delete" on public.invites;
create policy "invites read" on public.invites for select to authenticated using (auth.uid() in (from_id, to_id));
-- solo fra amici veri (le due righe)
create policy "invites insert" on public.invites for insert to authenticated with check (auth.uid() = from_id
  and exists (select 1 from friend_links where from_id = auth.uid() and to_id = invites.to_id)
  and exists (select 1 from friend_links where from_id = invites.to_id and to_id = auth.uid()));
create policy "invites delete" on public.invites for delete to authenticated using (auth.uid() in (from_id, to_id));
drop policy if exists "chat read" on public.clan_messages;
drop policy if exists "chat insert" on public.clan_messages;
create policy "chat read" on public.clan_messages for select to authenticated using (clan_id = public.my_clan());
create policy "chat insert" on public.clan_messages for insert to authenticated with check (auth.uid() = user_id and clan_id = public.my_clan());

-- Classifica dei clan: membri e punti sommati.
create or replace view public.clan_board with (security_invoker = true) as
  select c.id, c.name, c.tag, c.owner, count(p.user_id)::integer as members, coalesce(sum(p.score), 0)::integer as score, c.emblem, c.color
  from public.clans c left join public.players p on p.clan_id = c.id
  group by c.id;

-- Crea un clan (chi chiama ne diventa il capo e il primo membro). Errori: no_player, in_clan, name_taken, tag_taken.
create or replace function public.create_clan(p_name text, p_tag text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
begin
  perform 1 from players where user_id = auth.uid() and clan_id is null for update;
  if not found then
    if exists (select 1 from players where user_id = auth.uid()) then raise exception 'in_clan'; end if;
    raise exception 'no_player';
  end if;
  if exists (select 1 from clans where lower(name) = lower(trim(p_name))) then raise exception 'name_taken'; end if;
  if exists (select 1 from clans where tag = upper(trim(p_tag))) then raise exception 'tag_taken'; end if;
  insert into clans (name, tag, owner) values (trim(p_name), upper(trim(p_tag)), auth.uid()) returning id into cid;
  update players set clan_id = cid, clan_joined = now() where user_id = auth.uid();
  return cid;
end $$;

-- Entra in un clan (al massimo 30 membri). Errori: no_player, in_clan, no_clan, full.
create or replace function public.join_clan(p_clan uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from players where user_id = auth.uid() and clan_id is null for update;
  if not found then
    if exists (select 1 from players where user_id = auth.uid()) then raise exception 'in_clan'; end if;
    raise exception 'no_player';
  end if;
  perform 1 from clans where id = p_clan for update;
  if not found then raise exception 'no_clan'; end if;
  if (select count(*) from players where clan_id = p_clan) >= 30 then raise exception 'full'; end if;
  update players set clan_id = p_clan, clan_joined = now() where user_id = auth.uid();
end $$;

-- Esce dal clan; se esce il capo il clan passa al membro più vecchio, se resta vuoto si chiude (chat compresa).
create or replace function public.leave_clan() returns void
language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  heir uuid;
begin
  select clan_id into cid from players where user_id = auth.uid() for update;
  if cid is null then return; end if;
  perform 1 from clans where id = cid for update;
  update players set clan_id = null, clan_joined = null where user_id = auth.uid();
  select user_id into heir from players where clan_id = cid order by clan_joined nulls last limit 1;
  if heir is null then delete from clans where id = cid;
  else update clans set owner = heir where id = cid and owner = auth.uid();
  end if;
end $$;

-- Stemma e colore del clan: solo il capo. Errori: not_owner.
create or replace function public.set_clan_emblem(p_emblem text, p_color integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  update clans set emblem = p_emblem, color = p_color where owner = auth.uid() and id = (select clan_id from players where user_id = auth.uid());
  if not found then raise exception 'not_owner'; end if;
end $$;

grant select on public.clans, public.players, public.friend_links, public.invites, public.clan_messages, public.clan_board to authenticated;
grant insert (user_id, name, runs, wins, best, last_seen), update (user_id, name, runs, wins, best, last_seen) on public.players to authenticated;
grant insert, delete on public.friend_links, public.invites to authenticated;
grant insert (clan_id, user_id, text) on public.clan_messages to authenticated;
grant select, insert, update, delete on public.clans, public.players, public.friend_links, public.invites, public.clan_messages to service_role;
revoke all on function public.create_clan(text, text), public.join_clan(uuid), public.leave_clan(), public.my_clan(), public.set_clan_emblem(text, integer) from public, anon;
grant execute on function public.create_clan(text, text), public.join_clan(uuid), public.leave_clan(), public.my_clan(), public.set_clan_emblem(text, integer) to authenticated;

-- inviti e chat arrivano subito (Realtime, con le stesse regole di lettura)
do $$ begin
  alter publication supabase_realtime add table public.invites;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.clan_messages;
exception when duplicate_object then null; end $$;

-- Controllo di sicurezza di amici e clan (9 dicembre 2026). Supabase dà da solo REFERENCES, TRIGGER e TRUNCATE sulle tabelle
-- nuove anche a anon: via l'accesso di anon e quei permessi per authenticated (dal gioco non si usavano, ma non servono).
revoke all on public.clans, public.players, public.friend_links, public.invites, public.clan_messages, public.clan_board from anon;
revoke truncate, references, trigger on public.clans, public.players, public.friend_links, public.invites, public.clan_messages, public.clan_board from authenticated;

-- Limiti contro lo spam: chat al massimo un messaggio ogni 2 s e 15 al minuto; 30 richieste d'amicizia all'ora; un invito
-- allo stesso amico ogni 10 s. Gli inviti più vecchi di un giorno si cancellano a ogni invito nuovo.
create or replace function public.social_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'clan_messages' then
    if exists (select 1 from clan_messages where user_id = new.user_id and created_at > now() - interval '2 seconds')
      or (select count(*) from clan_messages where user_id = new.user_id and created_at > now() - interval '1 minute') >= 15 then
      raise exception 'slow_down';
    end if;
  elsif tg_table_name = 'friend_links' then
    if (select count(*) from friend_links where from_id = new.from_id and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'slow_down';
    end if;
  elsif tg_table_name = 'invites' then
    if exists (select 1 from invites where from_id = new.from_id and to_id = new.to_id and created_at > now() - interval '10 seconds') then
      raise exception 'slow_down';
    end if;
    delete from invites where created_at < now() - interval '1 day';
  end if;
  return new;
end $$;
revoke all on function public.social_limits() from public, anon, authenticated;
drop trigger if exists social_limits on public.clan_messages;
drop trigger if exists social_limits on public.friend_links;
drop trigger if exists social_limits on public.invites;
create trigger social_limits before insert on public.clan_messages for each row execute function public.social_limits();
create trigger social_limits before insert on public.friend_links for each row execute function public.social_limits();
create trigger social_limits before insert on public.invites for each row execute function public.social_limits();

-- Giocatori cercabili (Nico, 9 dicembre 2026: "add a friend non funziona, se scrivo il nome non lo trova"): prima la riga del
-- comandante nasceva solo aprendo la Sala Radar (6 giocatori su 42 account). Ora ogni salvataggio online la crea e la aggiorna
-- (nome, partite, vittorie, record); un dato strano nel salvataggio non blocca mai il salvataggio.
create or replace function public.player_from_save() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r integer;
begin
  begin
    r := greatest(0, coalesce((new.profile->>'runs')::numeric, 0)::integer);
    insert into players (user_id, name, runs, wins, best, last_seen)
    values (new.user_id, left(coalesce(nullif(trim(new.profile->>'name'), ''), 'Commander'), 16), r,
      least(r, greatest(0, coalesce((new.profile->>'wins')::numeric, 0)::integer)),
      greatest(0, coalesce((new.profile->>'bestProvinces')::numeric, (new.profile->>'bestTiles')::numeric, 0)::integer), coalesce(new.updated_at, now()))
    on conflict (user_id) do update set name = excluded.name, runs = excluded.runs, wins = excluded.wins, best = excluded.best,
      last_seen = greatest(players.last_seen, excluded.last_seen);
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.player_from_save() from public, anon, authenticated;
drop trigger if exists player_from_save on public.saves;
create trigger player_from_save after insert or update on public.saves for each row execute function public.player_from_save();
-- chi ha già un salvataggio online diventa subito cercabile
update public.saves set updated_at = updated_at;

-- Fronte del Giorno (Nico, 13 dicembre 2026: classifica online): stessa carta per tutti ogni giorno (UTC), conta il miglior
-- risultato di ognuno (province tenute a fine partita). Si scrive solo con l'RPC, da chi ha l'account; la classifica la legge chiunque.
create table if not exists public.daily_scores (
  day date not null,
  user_id uuid not null references auth.users on delete cascade,
  provinces integer not null check (provinces between 0 and 20000),
  won boolean not null default false,
  at timestamptz not null default now(),
  primary key (day, user_id)
);
alter table public.daily_scores enable row level security;

create or replace function public.submit_daily(p_day date, p_provinces integer, p_won boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'no_user'; end if;
  if p_day not between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date then raise exception 'bad_day'; end if;
  insert into daily_scores (day, user_id, provinces, won) values (p_day, auth.uid(), greatest(0, least(p_provinces, 20000)), p_won)
  on conflict (day, user_id) do update set provinces = greatest(daily_scores.provinces, excluded.provinces),
    won = daily_scores.won or excluded.won, at = case when excluded.provinces > daily_scores.provinces then now() else daily_scores.at end;
end $$;

-- prime 20 del giorno, con nome e clan; `me` = la tua posizione (null se non hai giocato o non hai l'account)
create or replace function public.daily_board(p_day date) returns table (pos bigint, name text, clan text, provinces integer, won boolean, me boolean)
language sql security definer set search_path = public stable as $$
  with r as (
    select row_number() over (order by s.provinces desc, s.at asc) as pos, coalesce(p.name, 'Commander') as name, c.tag as clan,
      s.provinces, s.won, s.user_id = auth.uid() as me
    from daily_scores s left join players p on p.user_id = s.user_id left join clans c on c.id = p.clan_id
    where s.day = p_day
  )
  select * from r where pos <= 20 or me order by pos;
$$;

revoke all on function public.submit_daily(date, integer, boolean), public.daily_board(date) from public, anon;
grant execute on function public.submit_daily(date, integer, boolean) to authenticated;
grant execute on function public.daily_board(date) to anon, authenticated;

-- Pannello di Nico (9 dicembre 2026: "un piccolo tool che mi mostra l'attività, su Supabase"): viste nello schema admin, che
-- l'API del gioco non espone (solo public lo è) e senza permessi per anon e authenticated. Si aprono da Supabase → Table
-- Editor → schema "admin" (o nel SQL Editor: select * from admin.overview).
create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;

create or replace view admin.overview as select
  (select count(*) from auth.users) as accounts,
  (select count(*) from auth.users where created_at > now() - interval '1 day') as new_accounts_24h,
  (select count(*) from auth.users where created_at > now() - interval '7 days') as new_accounts_7d,
  (select count(*) from public.saves) as cloud_saves,
  (select count(*) from public.players where last_seen > now() - interval '5 minutes') as online_now,
  (select count(*) from public.players where last_seen > now() - interval '1 day') as active_24h,
  (select count(*) from public.players where last_seen > now() - interval '7 days') as active_7d,
  (select coalesce(sum(runs), 0) from public.players) as matches_played,
  (select count(*) / 2 from public.friend_links l where exists (select 1 from public.friend_links r where r.from_id = l.to_id and r.to_id = l.from_id)) as friendships,
  (select count(*) from public.clans) as clans,
  (select count(*) from public.clan_messages where created_at > now() - interval '1 day') as chat_messages_24h,
  (select count(*) from public.feedback where created_at > now() - interval '7 days') as feedback_7d,
  (select count(*) from public.purchases) as purchases,
  (select coalesce(sum(amount_cents), 0) / 100.0 from public.purchases) as revenue;

create or replace view admin.players as
  select p.name, p.code, c.tag as clan, p.runs as matches, p.wins, p.best, p.score, p.last_seen, u.email, u.created_at as signed_up
  from public.players p join auth.users u on u.id = p.user_id left join public.clans c on c.id = p.clan_id
  order by p.last_seen desc;

create or replace view admin.signups_by_day as
  select (created_at at time zone 'utc')::date as day, count(*) as new_accounts
  from auth.users where created_at > now() - interval '30 days' group by 1 order by 1 desc;

create or replace view admin.feedback_recent as
  select created_at, email, text from public.feedback order by created_at desc limit 200;

revoke all on all tables in schema admin from public, anon, authenticated;

-- Pannello, seconda parte (Nico: "migliora e poi mostra stats"): giorno per giorno e i giocatori migliori.
create or replace view admin.daily as
  with d as (select generate_series((now() at time zone 'utc')::date - 13, (now() at time zone 'utc')::date, interval '1 day')::date as day)
  select d.day,
    (select count(*) from auth.users u where (u.created_at at time zone 'utc')::date = d.day) as new_accounts,
    (select count(*) from public.players p where (p.last_seen at time zone 'utc')::date = d.day) as last_seen_that_day,
    (select count(*) from public.feedback f where (f.created_at at time zone 'utc')::date = d.day) as feedback
  from d order by d.day desc;

create or replace view admin.top_players as
  select p.name, p.code, c.tag as clan, p.runs as matches, p.wins, round(100.0 * p.wins / nullif(p.runs, 0)) as win_pct, p.best, p.score, p.last_seen
  from public.players p left join public.clans c on c.id = p.clan_id
  order by p.score desc limit 50;

revoke all on all tables in schema admin from public, anon, authenticated;
