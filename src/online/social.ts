// Amici e clan (Nico, 9 dicembre 2026: "amici e clan sì, il multiplayer competitivo no"; nella Sala Radar, con l'account).
// Tabelle in supabase/schema.sql: players (riga pubblica del comandante), friend_links, invites, clans, clan_messages.
// Il gioco scrive solo la sua riga e le sue richieste; clan creati, presi e lasciati dalle funzioni del database.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { loadProfile } from '../save/storage';
import { supabase } from './premium';

/** Online = visto nei 5 minuti prima (il gioco aperto si fa vivo ogni 2 minuti; anche ogni salvataggio online lo segna). */
const ONLINE_MS = 5 * 60_000;
/** Inviti più vecchi di così non si mostrano più. */
const INVITE_MS = 30 * 60_000;

export interface PlayerRow {
  user_id: string;
  name: string;
  code: string;
  runs: number;
  wins: number;
  best: number;
  score: number;
  clan_id: string | null;
  last_seen: string;
  clans: { tag: string } | null;
}
export interface ClanRow { id: string; name: string; tag: string; owner: string; members: number; score: number; emblem: string; color: number }
export interface Invite { id: string; from: PlayerRow; room: string; at: number }
export interface Message { id: number; user_id: string; text: string; created_at: string }
export interface Friends { me: PlayerRow | null; friends: PlayerRow[]; incoming: PlayerRow[]; outgoing: PlayerRow[]; invites: Invite[] }

const COLS = 'user_id,name,code,runs,wins,best,score,clan_id,last_seen,clans(tag)';

export const isOnline = (p: PlayerRow) => Date.now() - Date.parse(p.last_seen) < ONLINE_MS;
/** Nome col tag del clan davanti, se ce l'ha. */
export const tagged = (p: PlayerRow) => (p.clans?.tag ? `[${p.clans.tag}] ${p.name}` : p.name);

async function uid(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  return (await sb.auth.getSession()).data.session?.user.id ?? null;
}

/** Scrive la riga pubblica del comandante (nome, partite, vittorie, record) e "visto ora". */
export async function syncMe(): Promise<void> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return;
  const p = loadProfile();
  const runs = Math.max(0, p.runs | 0);
  await sb.from('players').upsert({
    user_id: id, name: (p.name?.trim() || 'Commander').slice(0, 16), runs, wins: Math.min(runs, Math.max(0, p.wins | 0)),
    best: Math.max(0, (p.bestProvinces ?? p.bestTiles ?? 0) | 0), last_seen: new Date().toISOString(),
  });
}

let beat: ReturnType<typeof setInterval> | null = null;
/** Si fa vivo ogni 2 minuti finché la pagina è aperta e in vista (serve al pallino "online" degli amici): solo l'ora, senza
 *  rimandare nome e numeri (meno richieste al server; quelli li aggiorna il database a ogni salvataggio online). */
export function startSocial() {
  if (beat || !supabase()) return;
  void syncMe().catch(() => undefined);
  beat = setInterval(() => { if (!document.hidden) void seen().catch(() => undefined); }, 120_000);
}

async function seen() {
  const sb = supabase(), id = await uid();
  if (sb && id) await sb.from('players').update({ last_seen: new Date().toISOString() }).eq('user_id', id);
}

/** Amici (le due righe), richieste ricevute e mandate, inviti alle partite. Null se non sei entrato. */
export async function loadFriends(): Promise<Friends | null> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return null;
  await syncMe().catch(() => undefined);
  const [{ data: links }, { data: inv }] = await Promise.all([
    sb.from('friend_links').select('from_id,to_id'),
    sb.from('invites').select('id,from_id,room,created_at').eq('to_id', id).gte('created_at', new Date(Date.now() - INVITE_MS).toISOString()),
  ]);
  const out = new Set<string>(), inc = new Set<string>();
  for (const l of links ?? []) { if (l.from_id === id) out.add(l.to_id); else inc.add(l.from_id); }
  const ids = [...new Set([id, ...out, ...inc, ...(inv ?? []).map((i) => i.from_id)])];
  const { data: rows } = await sb.from('players').select(COLS).in('user_id', ids);
  const by = new Map((rows as unknown as PlayerRow[] ?? []).map((r) => [r.user_id, r]));
  const pick = (s: string[]) => s.map((k) => by.get(k)).filter((r): r is PlayerRow => !!r);
  return {
    me: by.get(id) ?? null,
    friends: pick([...out].filter((k) => inc.has(k))).sort((a, b) => b.score - a.score),
    incoming: pick([...inc].filter((k) => !out.has(k))),
    outgoing: pick([...out].filter((k) => !inc.has(k))),
    invites: (inv ?? []).flatMap((i) => { const f = by.get(i.from_id); return f ? [{ id: i.id, from: f, room: i.room, at: Date.parse(i.created_at) }] : []; })
      .sort((a, b) => b.at - a.at),
  };
}

/** Cerca comandanti col codice amico (6 caratteri) o con un pezzo del nome (Nico, 9 dicembre 2026: "se scrivo il nome non lo
 *  trova"); al massimo 8, te escluso, chi gioca di più per primo. */
export async function searchPlayers(q: string): Promise<PlayerRow[] | string> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return 'Sign in first.';
  const s = q.trim();
  if (s.length < 2) return 'Write at least 2 letters.';
  if (/^[0-9a-f]{6}$/i.test(s)) {
    const { data } = await sb.from('players').select(COLS).eq('code', s.toUpperCase()).neq('user_id', id).limit(1);
    if (data?.length) return data as unknown as PlayerRow[];
  }
  const { data, error } = await sb.from('players').select(COLS).ilike('name', `%${s.replace(/[%_\\]/g, '\\$&')}%`).neq('user_id', id)
    .order('runs', { ascending: false }).limit(8);
  if (error) return 'Search failed. Check your connection.';
  return (data as unknown as PlayerRow[]) ?? [];
}

/** Manda la richiesta d'amicizia (o la accetta, se l'altro l'aveva già mandata). */
export async function requestFriend(other: string): Promise<boolean> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return false;
  const { error } = await sb.from('friend_links').insert({ from_id: id, to_id: other });
  return !error || error.code === '23505';
}

/** Accetta una richiesta (scrive la riga di ritorno). */
export async function acceptFriend(other: string): Promise<boolean> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return false;
  const { error } = await sb.from('friend_links').insert({ from_id: id, to_id: other });
  return !error || error.code === '23505';
}

/** Rifiuta una richiesta o toglie un amico: via le righe in tutte e due le direzioni. */
export async function removeFriend(other: string): Promise<boolean> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return false;
  const { error } = await sb.from('friend_links').delete().or(`and(from_id.eq.${id},to_id.eq.${other}),and(from_id.eq.${other},to_id.eq.${id})`);
  return !error;
}

export async function sendInvite(to: string, room: string): Promise<boolean> {
  const sb = supabase(), id = await uid();
  if (!sb || !id) return false;
  const { error } = await sb.from('invites').insert({ from_id: id, to_id: to, room });
  return !error;
}

export async function dropInvite(inviteId: string): Promise<void> {
  await supabase()?.from('invites').delete().eq('id', inviteId);
}

let inviteCh: RealtimeChannel | null = null;
/** Avvisa quando arriva un invito (una sola iscrizione; la funzione si sostituisce a ogni chiamata). */
let onInviteFn: ((from: string) => void) | null = null;
export async function watchInvites(fn: (fromName: string) => void) {
  onInviteFn = fn;
  const sb = supabase(), id = await uid();
  if (!sb || !id || inviteCh) return;
  inviteCh = sb.channel(`invites:${id}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'invites', filter: `to_id=eq.${id}` }, async ({ new: row }) => {
      const { data } = await sb.from('players').select('name').eq('user_id', (row as { from_id: string }).from_id).maybeSingle();
      onInviteFn?.(data?.name ?? 'A friend');
    })
    .subscribe();
}

/** Classifica dei clan (i primi 50 per punti). */
export async function loadClans(): Promise<ClanRow[]> {
  const { data } = (await supabase()?.from('clan_board').select('*').order('score', { ascending: false }).limit(50)) ?? {};
  return (data as ClanRow[] | null) ?? [];
}

export async function loadMembers(clan: string): Promise<PlayerRow[]> {
  const { data } = (await supabase()?.from('players').select(COLS).eq('clan_id', clan).order('score', { ascending: false })) ?? {};
  return (data as unknown as PlayerRow[] | null) ?? [];
}

const CLAN_ERR: Record<string, string> = {
  no_player: 'Open the Radar Room once more and try again.', in_clan: 'Leave your clan first.', name_taken: 'This clan name is taken.',
  tag_taken: 'This tag is taken.', not_owner: 'Only the leader can change the emblem.', no_clan: 'This clan does not exist any more.', full: 'This clan is full (30 members).',
};
const clanErr = (m?: string) => Object.entries(CLAN_ERR).find(([k]) => m?.includes(k))?.[1] ?? 'Something went wrong. Try again.';

/** Crea un clan; null se fatto, altrimenti la frase da mostrare. */
export async function createClan(name: string, tag: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return 'Sign in first.';
  const n = name.replace(/\s+/g, ' ').trim(), t = tag.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (n.length < 3 || n.length > 24) return 'The name is 3 to 24 characters.';
  if (t.length < 2 || t.length > 4) return 'The tag is 2 to 4 letters or digits.';
  await syncMe().catch(() => undefined);
  const { error } = await sb.rpc('create_clan', { p_name: n, p_tag: t });
  return error ? clanErr(error.message) : null;
}

/** Stemma e colore del clan (solo il capo); null se fatto, altrimenti la frase da mostrare. */
export async function setClanEmblem(emblem: string, color: number): Promise<string | null> {
  const sb = supabase();
  if (!sb) return 'Sign in first.';
  const { error } = await sb.rpc('set_clan_emblem', { p_emblem: emblem, p_color: color });
  return error ? clanErr(error.message) : null;
}

export async function joinClan(clan: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return 'Sign in first.';
  await syncMe().catch(() => undefined);
  const { error } = await sb.rpc('join_clan', { p_clan: clan });
  return error ? clanErr(error.message) : null;
}

export async function leaveClan(): Promise<boolean> {
  const { error } = (await supabase()?.rpc('leave_clan')) ?? { error: true };
  return !error;
}

/** Ultimi 40 messaggi del clan, dal più vecchio. */
export async function loadChat(clan: string): Promise<Message[]> {
  const { data } = (await supabase()?.from('clan_messages').select('id,user_id,text,created_at').eq('clan_id', clan).order('id', { ascending: false }).limit(40)) ?? {};
  return ((data as Message[] | null) ?? []).reverse();
}

export async function sendChat(clan: string, text: string): Promise<boolean> {
  const sb = supabase(), id = await uid();
  const t = text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
  if (!sb || !id || !t) return false;
  const { error } = await sb.from('clan_messages').insert({ clan_id: clan, user_id: id, text: t });
  return !error;
}

let chatCh: RealtimeChannel | null = null;
/** Messaggi nuovi del clan in arrivo; null per smettere. */
export function watchChat(clan: string | null, fn: (m: Message) => void) {
  const sb = supabase();
  if (chatCh) { void chatCh.unsubscribe(); chatCh = null; }
  if (!sb || !clan) return;
  chatCh = sb.channel(`chat:${clan}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'clan_messages', filter: `clan_id=eq.${clan}` }, ({ new: row }) => fn(row as Message))
    .subscribe();
}
