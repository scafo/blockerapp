// Lume dal lato del gioco: accesso con email (codice di 6 cifre), saldo, acquisto dei pacchetti con Stripe, spese.
// Il gioco non decide mai quanto Lume ha né cosa riceve: chiede ad api/ e applica solo le consegne che il server gli dà.
// Spento se mancano le chiavi pubbliche di Supabase o se gira nell'app (Google Play vuole il suo sistema di pagamento).
import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { API_BASE, isPortal, isStoreApp } from '../platform';
import type { Grant, PackId, RushKind } from '../config/premium';
import { RESOURCES } from '../game/resources';
import type { Profile } from '../save/storage';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Acquisti disponibili: solo sul web e con Supabase configurato. */
export const premiumOn = !!URL_ && !!KEY && !isStoreApp; // app iOS e Steam: niente acquisti col sito
/** Gemme in vista (Nico, 9 dicembre 2026: "accantonerei le gemme", prima versione per capire i giocatori): spente, resta solo
 *  la Cassa del Comandante come sostegno (risorse e badge Supporter). */
export const gemsOn = false;

let sb: SupabaseClient | null = null;
const client = () => (sb ??= createClient(URL_!, KEY!));
// ritorno dal link dell'email (Nico, 1 dicembre 2026: "confirm mail address" portava a un sito irraggiungibile): il link riporta
// al gioco con l'accesso nell'indirizzo; il client si crea subito così lo legge prima che la pagina cambi
if (premiumOn && /access_token|error_description/.test(location.hash)) client();

export interface Wallet {
  lume: number;
  grants: (Grant & { id: string })[];
  owned: string[];
}

/** Email dell'accesso in corso, o null. */
export async function signedEmail(): Promise<string | null> {
  if (!premiumOn) return null;
  const { data } = await client().auth.getSession();
  return data.session?.user.email ?? null;
}

/** Manda il codice di accesso all'email (crea l'account se non c'è). */
/** Servizi di accesso accesi su Supabase (Google, Discord): i tasti si mostrano solo per quelli (Nico, 2 dicembre 2026). */
export async function oauthProviders(): Promise<('google' | 'discord')[]> {
  if (!premiumOn) return [];
  try {
    const r = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY! } });
    const ext = ((await r.json()) as { external?: Record<string, boolean> }).external ?? {};
    return (['google', 'discord'] as const).filter((k) => ext[k]);
  } catch {
    return [];
  }
}

/** Accesso con Google o Discord: la pagina va al servizio e torna al gioco già dentro. */
export async function signInWith(provider: 'google' | 'discord'): Promise<void> {
  await client().auth.signInWithOAuth({ provider, options: { redirectTo: location.origin } });
}

/** Manda il codice; null se partito, altrimenti la frase da mostrare sotto il campo. */
export async function sendCode(email: string): Promise<string | null> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'This is not a valid email address.';
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin } });
  if (!error) return null;
  const code = (error as { code?: string }).code ?? '';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'This email address is not accepted. Use a real one.';
  if (code.includes('rate_limit') || error.status === 429) return 'Too many codes requested. Wait a few minutes and try again.';
  if (code === 'email_address_not_authorized') return 'Sign-in by email is not open yet for this address.';
  return 'Could not send the code. Check your connection and try again.';
}

/** Controlla il codice; null se giusto, altrimenti la frase da mostrare. */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (!/^\d{6}$/.test(code)) return 'The code is 6 digits.';
  const { error } = await client().auth.verifyOtp({ email, token: code, type: 'email' });
  if (!error) return null;
  return error.status === 429 ? 'Too many tries. Wait a few minutes.' : 'Wrong or expired code. Check the latest email.';
}

/** Supabase del gioco per gli altri moduli online (salvataggio online), o null se spento. */
export const supabase = (): SupabaseClient | null => (premiumOn ? client() : null);

export async function signOut() {
  await client().auth.signOut();
}

async function call<T>(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const { data } = await client().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: 'login' };
  try {
    const r = await fetch(`/api/${path}`, {
      method: init.method,
      headers: { authorization: `Bearer ${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: j as T } : { ok: false, error: (j as { error?: string }).error ?? 'rete' };
  } catch {
    return { ok: false, error: 'rete' };
  }
}

export const fetchWallet = () => call<Wallet>('wallet', { method: 'GET' });

/** Apre la pagina di pagamento di Stripe (si torna al gioco con ?lume=ok o ?lume=annullato). */
export async function buyPack(pack: PackId): Promise<string | null> {
  const r = await call<{ url: string }>('checkout', { method: 'POST', body: { pack } });
  if (!r.ok) return r.error;
  location.href = r.data.url;
  return null;
}

export type SpendReq = { item: 'rush'; what: RushKind; minutes: number } | { item: 'resources' } | { item: 'cosmetic'; id: string } | { item: 'offer'; id: string };
export const spend = (req: SpendReq) => call<{ grant: Grant & { id: string }; lume: number }>('spend', { method: 'POST', body: req });

/** Applica una consegna al profilo (una volta sola per id). Ritorna false se era già applicata. */
export function applyGrant(p: Profile, g: Grant & { id: string }, now: number): boolean {
  const done = p.premiumClaimed ?? [];
  if (done.includes(g.id)) return false;
  if (g.kind === 'rush') {
    const job = g.what === 'expedition' ? p.expedition : p[g.what];
    // solo i minuti pagati (audit 1 dicembre 2026: chi mandava 1 minuto chiudeva un timer di 24 ore)
    if (job && job.until > now) job.until = g.minutes ? Math.max(now, job.until - g.minutes * 60_000) : now;
  } else if (g.kind === 'resources') {
    for (const r of RESOURCES) p.stash[r] += g.amount; // comprate: possono superare la capienza del Deposito (Nico)
  } else if (g.kind === 'bag') {
    for (const r of RESOURCES) p.stash[r] += g.bag[r] ?? 0;
  } else if (!(p.cosmetics ?? []).includes(g.item)) {
    p.cosmetics = [...(p.cosmetics ?? []), g.item];
  }
  p.premiumClaimed = [...done, g.id].slice(-200);
  return true;
}

/** Dopo aver salvato il profilo con le consegne applicate, le segna come ritirate sul server. */
export const confirmClaimed = (ids: string[]) => (ids.length ? call('wallet', { method: 'POST', body: { claim: ids } }) : Promise.resolve(null));

/** Feedback dal web (nell'app non c'è il server). */
export const feedbackOn = !Capacitor.isNativePlatform() && !isPortal;

/** Manda un feedback al server; con l'accesso fatto porta anche chi lo manda. Ritorna null se è andato, altrimenti l'errore. */
export async function sendFeedback(text: string): Promise<string | null> {
  const token = premiumOn ? (await client().auth.getSession()).data.session?.access_token : undefined;
  try {
    const r = await fetch(`${API_BASE}/api/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ text }),
    });
    return r.ok ? null : r.status === 429 ? 'limit' : 'server';
  } catch {
    return 'rete';
  }
}
