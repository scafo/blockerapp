// Pacchi di file (Nico, 10 dicembre 2026: Vercel gratis conta le richieste, 1 milione al mese, e ogni visita ne faceva ~236
// perché foto e suoni arrivavano uno per uno). La build unisce foto e suoni in pochi file (`packs` in vite.config.ts): il gioco
// scarica il pacco intero con una richiesta e ne ritaglia ogni file in memoria. Se il pacco non arriva (sviluppo, file:// di
// Steam) restano gli indirizzi dei file singoli.
import type { Pack } from 'virtual:pack/img-first';

const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', mp3: 'audio/mpeg', woff2: 'font/woff2', ttf: 'font/ttf' };

/** Nome del file (senza estensione) → indirizzo in memoria; vuoto se il pacco non c'è o non si scarica. */
export async function openPack(p: Pack | null): Promise<Record<string, string>> {
  if (!p) return {};
  try {
    const r = await fetch(p.url);
    if (!r.ok) return {};
    const b = await r.blob();
    return Object.fromEntries(Object.entries(p.index).map(([k, [o, n, ext]]) => [k, URL.createObjectURL(b.slice(o, o + n, MIME[ext]))]));
  } catch {
    return {};
  }
}
