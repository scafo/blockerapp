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
