// Fronte del Giorno (Nico, 13 dicembre 2026: classifica online): ogni giorno (UTC) la stessa carta e le stesse regole per tutti;
// conta il miglior risultato di ognuno in province tenute. Classifica su Supabase (supabase/schema.sql: daily_scores,
// submit_daily, daily_board); entra in classifica solo chi ha l'account. Il record del giorno resta anche in locale.
import type { SandboxConfig } from '../game/camp';
import { supabase } from './premium';

export const dailyDay = () => new Date().toISOString().slice(0, 10); // YYYY-MM-DD in UTC
export const dailySeed = (day = dailyDay()) => `daily-${day}`;

/** Regole del Fronte del Giorno: mondo, 20 minuti, difficoltà media, reparti base. */
export const dailySandbox = (day = dailyDay()): SandboxConfig => ({
  troops: 500, resources: 200, front: 1, minutes: 20, civ: 'republica', units: ['fanteria', 'ricognitori', 'artiglieria'],
  level: 0, speed: 1, doctrine: 'none', map: 'world', daily: day,
});

const KEY = 'aa-daily';
/** Il tuo record di oggi (locale), o 0. */
export function dailyBest(): number {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; best: number } | null; return d?.day === dailyDay() ? d.best : 0; } catch { return 0; }
}

export interface DailyRow { pos: number; name: string; clan: string | null; provinces: number; won: boolean; me: boolean }

/** Fine di una partita del Fronte del Giorno: record locale e, con l'account, classifica online. */
export async function submitDaily(day: string, provinces: number, won: boolean): Promise<void> {
  try { if (day === dailyDay() && provinces > dailyBest()) localStorage.setItem(KEY, JSON.stringify({ day, best: provinces })); } catch { /* niente */ }
  const sb = supabase();
  if (!sb || !(await sb.auth.getSession()).data.session) return;
  await sb.rpc('submit_daily', { p_day: day, p_provinces: provinces, p_won: won });
}

/** Prime 20 del giorno più la tua posizione; null se offline. */
export async function loadDailyBoard(day = dailyDay()): Promise<DailyRow[] | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('daily_board', { p_day: day });
  return error ? null : (data as DailyRow[]);
}
