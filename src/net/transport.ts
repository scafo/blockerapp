// Canale di una stanza multiplayer: messaggi a tutti gli altri e chi c'è (presenza).
// Due modi (Nico, 28 novembre 2026: "Supabase Realtime, codice stanza"):
//  - Supabase Realtime (broadcast + presence) quando ci sono le chiavi VITE_SUPABASE_*: partite vere fra computer diversi;
//  - BroadcastChannel del browser senza chiavi: due schede dello stesso browser, per provare in locale.
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

export interface Member { id: string; name: string }
export type NetMsg = { t: string; from: string; [k: string]: unknown };

export interface Transport {
  readonly id: string; // questo computer
  readonly online: boolean; // true = Supabase, false = solo schede di questo browser
  send(msg: Omit<NetMsg, 'from'>): void;
  onMessage(fn: (m: NetMsg) => void): void;
  onMembers(fn: (m: Member[]) => void): void;
  close(): void;
}

const URL_ = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined;
let sb: SupabaseClient | null = null;

export const netOnline = (): boolean => !!(URL_ && KEY);

const newId = () => Math.random().toString(36).slice(2, 10);

/** Apre il canale della stanza `code` con il nome del comandante. */
export function openRoom(code: string, name: string): Transport {
  return netOnline() ? supabaseRoom(code, name) : localRoom(code, name);
}

function supabaseRoom(code: string, name: string): Transport {
  const id = newId();
  sb ??= createClient(URL_!, KEY!);
  const ch: RealtimeChannel = sb.channel(`archeon:${code}`, { config: { broadcast: { self: false, ack: false }, presence: { key: id } } });
  const msgFns: ((m: NetMsg) => void)[] = [], memFns: ((m: Member[]) => void)[] = [];
  const members = () => Object.entries(ch.presenceState()).map(([k, v]) => ({ id: k, name: String((v as { name?: string }[])[0]?.name ?? '?') }));
  ch.on('broadcast', { event: 'm' }, ({ payload }) => { for (const f of msgFns) f(payload as NetMsg); });
  ch.on('presence', { event: 'sync' }, () => { const m = members(); for (const f of memFns) f(m); });
  ch.subscribe((status) => { if (status === 'SUBSCRIBED') void ch.track({ name }); });
  return {
    id, online: true,
    send: (msg) => { void ch.send({ type: 'broadcast', event: 'm', payload: { ...msg, from: id } }); },
    onMessage: (f) => { msgFns.push(f); },
    onMembers: (f) => { memFns.push(f); },
    close: () => { void ch.unsubscribe(); },
  };
}

/** Stessa stanza fra schede dello stesso browser. La presenza si fa a mano: ognuno si annuncia ogni secondo, chi tace da 4 s è uscito. */
function localRoom(code: string, name: string): Transport {
  const id = newId();
  const bc = new BroadcastChannel(`archeon:${code}`);
  const msgFns: ((m: NetMsg) => void)[] = [], memFns: ((m: Member[]) => void)[] = [];
  const seen = new Map<string, { name: string; at: number }>([[id, { name, at: Infinity }]]);
  let lastKey = '';
  const emit = () => {
    const now = Date.now();
    for (const [k, v] of seen) if (now - v.at > 4000) seen.delete(k);
    const list = [...seen].map(([k, v]) => ({ id: k, name: v.name })).sort((a, b) => a.id.localeCompare(b.id));
    const key = list.map((m) => m.id + m.name).join();
    if (key !== lastKey) { lastKey = key; for (const f of memFns) f(list); }
  };
  bc.onmessage = (e) => {
    const m = e.data as NetMsg;
    if (m.t === '_here') { seen.set(m.from, { name: String(m.name), at: Date.now() }); emit(); return; }
    if (m.t === '_bye') { seen.delete(m.from); emit(); return; }
    for (const f of msgFns) f(m);
  };
  const beat = () => bc.postMessage({ t: '_here', from: id, name });
  beat();
  const timer = window.setInterval(() => { beat(); emit(); }, 1000);
  return {
    id, online: false,
    send: (msg) => bc.postMessage({ ...msg, from: id }),
    onMessage: (f) => { msgFns.push(f); },
    onMembers: (f) => { memFns.push(f); window.setTimeout(emit, 0); },
    close: () => { window.clearInterval(timer); bc.postMessage({ t: '_bye', from: id }); bc.close(); },
  };
}
