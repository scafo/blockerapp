// SDK di CrazyGames, solo nella versione per il portale (VITE_PORTAL=crazygames, 15 dicembre 2026): con l'SDK il portale
// accetta giochi fino a 250 MB (senza: 50 MB, il nostro è ~80). Per ora solo i segnali di base: caricamento e partita in corso.
import { isPortal } from '../platform';

type Sdk = {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled' | 'uninitialized';
  game: { loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void };
};

let sdk: Sdk | null = null;
let ready = false;

/** Carica e avvia l'SDK; finché non risponde i segnali si perdono (non bloccano il gioco). */
export function portalInit() {
  if (!isPortal) return;
  const s = document.createElement('script');
  s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
  s.onload = () => {
    const w = window as unknown as { CrazyGames?: { SDK: Sdk } };
    if (!w.CrazyGames) return;
    sdk = w.CrazyGames.SDK;
    sdk.init().then(() => { ready = sdk!.environment === 'crazygames' || sdk!.environment === 'local'; if (loading) call((g) => g.loadingStart()); }).catch(() => undefined);
  };
  document.head.appendChild(s);
}

const call = (f: (g: Sdk['game']) => void) => { if (ready && sdk) try { f(sdk.game); } catch { /* fuori dal portale l'SDK lancia errori */ } };

let loading = true;
/** Caricamento iniziale finito (la home è pronta). */
export function portalLoaded() {
  if (!loading) return;
  loading = false;
  call((g) => g.loadingStop());
}

/** Partita in corso o ferma (inizio e fine di una run). */
export function portalGameplay(on: boolean) {
  call((g) => (on ? g.gameplayStart() : g.gameplayStop()));
}
