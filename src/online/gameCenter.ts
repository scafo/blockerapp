// Game Center nell'app iOS (Nico, 13 dicembre 2026: regola 4.2 dell'App Store). Plugin Swift dell'app:
// ios/App/App/GameCenterPlugin.swift. Classifica e trofei vanno creati in App Store Connect con questi id.
import { Capacitor, registerPlugin } from '@capacitor/core';

interface GameCenterPlugin {
  signIn(): Promise<{ signedIn: boolean }>;
  submitScore(o: { leaderboard: string; value: number }): Promise<void>;
  unlock(o: { id: string }): Promise<void>;
}

export const GC_IDS = {
  provinces: 'archeon.best_provinces', // classifica: più province tenute in una partita
  firstVictory: 'archeon.first_victory',
  provinces100: 'archeon.provinces_100',
} as const;

const on = Capacitor.getPlatform() === 'ios';
const GC = on ? registerPlugin<GameCenterPlugin>('GameCenter') : null;

/** Accesso silenzioso a Game Center all'avvio (se il giocatore non è collegato, iOS mostra il suo riquadro una volta). */
export function gameCenterSignIn() {
  void GC?.signIn().catch(() => undefined);
}

/** Fine partita: punteggio in classifica e trofei raggiunti. */
export function gameCenterMatch(provinces: number, victory: boolean) {
  if (!GC) return;
  void GC.submitScore({ leaderboard: GC_IDS.provinces, value: Math.round(provinces) }).catch(() => undefined);
  if (victory) void GC.unlock({ id: GC_IDS.firstVictory }).catch(() => undefined);
  if (provinces >= 100) void GC.unlock({ id: GC_IDS.provinces100 }).catch(() => undefined);
}
