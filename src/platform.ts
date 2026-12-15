// Dove gira il gioco: sito, app iOS (Capacitor) o versione Steam per PC (Electron, desktop/).
import { Capacitor } from '@capacitor/core';

/** Versione Steam: il preload di Electron (desktop/preload.cjs) espone `window.archeonDesktop`. */
export const isDesktopApp = typeof window !== 'undefined' && !!(window as unknown as { archeonDesktop?: unknown }).archeonDesktop;

/** App di un negozio (App Store, Steam): niente acquisti col sito, quei negozi vogliono il loro sistema di pagamento.
 *  Su Steam il gioco si compra una volta sola (Nico, 9 dicembre 2026). */
/** Versione per i portali di giochi web (CrazyGames, 15 dicembre 2026): `VITE_PORTAL=crazygames npm run build`. Lì niente acquisti,
 *  account esterni, link ad altri siti né feedback al nostro server (le regole del portale e il dominio diverso). */
export const isPortal = import.meta.env.VITE_PORTAL === 'crazygames';

export const isStoreApp = Capacitor.isNativePlatform() || isDesktopApp || isPortal;

/** Server del sito per le funzioni (feedback, errori): nell'app per PC le pagine non arrivano dal sito, l'indirizzo è intero. */
export const API_BASE = isDesktopApp ? 'https://archeonwar.com' : '';
