// Salvataggio online (feedback dei giocatori, 8 dicembre 2026: "it doesn't show me my progression from my computer on my phone";
// Nico, 9 dicembre 2026: automatico). Chi è entrato con l'account salva il profilo anche su Supabase (tabella saves, una riga
// per account, ognuno legge e scrive solo la sua: supabase/schema.sql). All'avvio e dopo l'accesso si confrontano i due
// salvataggi e vince quello più avanti (più partite, poi più esperienza); prima di quel confronto non si carica niente, così un
// dispositivo nuovo non copre i progressi.
import { loadProfile, onProfileSaved, replaceProfile, type Profile } from '../save/storage';
import { supabase } from './premium';

let synced = false; // confronto fatto per l'account in uso
let userId: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: Profile | null = null;

const ahead = (a: Profile, b: Profile) => a.runs !== b.runs ? a.runs > b.runs : (a.xp ?? 0) !== (b.xp ?? 0) ? (a.xp ?? 0) > (b.xp ?? 0) : (a.lastSeen ?? 0) > (b.lastSeen ?? 0);

async function upload(p: Profile) {
  const sb = supabase();
  if (!sb || !userId) return;
  await sb.from('saves').upsert({ user_id: userId, profile: p, runs: p.runs, updated_at: new Date().toISOString() });
}

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const p = pending;
  pending = null;
  if (p) void upload(p).catch(() => { /* rete: riprova al prossimo salvataggio */ });
}

/**
 * Confronta il salvataggio di questo dispositivo con quello online. Ritorna true se quello online era più avanti ed è stato
 * messo al posto del locale (la scena va ricaricata per vederlo).
 */
export async function cloudSync(): Promise<boolean> {
  const sb = supabase();
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  const uid = data.session?.user.id ?? null;
  if (uid !== userId) { userId = uid; synced = false; }
  if (!uid || synced) return false;
  const { data: row, error } = await sb.from('saves').select('profile').eq('user_id', uid).maybeSingle();
  if (error) return false;
  synced = true;
  const local = loadProfile(), remote = row?.profile as Profile | undefined;
  if (remote && ahead(remote, local)) { replaceProfile(remote); return true; }
  await upload(local).catch(() => undefined);
  return false;
}

/** Dopo l'uscita dall'account: niente più caricamenti finché non si rientra. */
export function cloudSignedOut() {
  userId = null;
  synced = false;
}

// ogni salvataggio va online al massimo ogni 15 s (e subito quando la pagina si nasconde o si chiude)
onProfileSaved((p) => {
  if (!synced || !userId) return;
  pending = p;
  timer ??= setTimeout(flush, 15_000);
});
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
