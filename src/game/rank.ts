// Grado del Comandante (ricerca 13 dicembre 2026, scelta di Nico: "solo prestigio"): ogni partita finita dà merito
// (profile.xp), anche persa; il grado è solo un nome e una barra, nessun vantaggio in partita. Numeri in BALANCE.merit.
import { BALANCE } from '../config/balance';
import type { RunSummary } from './RunState';

export const RANK_NAMES = ['Private', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'General'];

/** Merito di una partita: un tanto per esserci, le province tenute, la vittoria. */
export function matchXp(sum: RunSummary): number {
  const M = BALANCE.merit;
  return M.perRun + Math.min(M.perProvinceMax, sum.maxProvinces * M.perProvince) + (sum.outcome === 'victory' ? M.perWin : 0);
}

/** Grado di chi ha `xp` punti: indice, nome, punti dentro il grado e punti che servono per il prossimo (null all'ultimo). */
export function rankOf(xp: number): { i: number; name: string; next: string | null; into: number; need: number | null } {
  const T = BALANCE.merit.tiers;
  let i = 0;
  while (i + 1 < T.length && xp >= T[i + 1]) i++;
  const last = i + 1 >= T.length;
  return { i, name: RANK_NAMES[i], next: last ? null : RANK_NAMES[i + 1], into: xp - T[i], need: last ? null : T[i + 1] - T[i] };
}
