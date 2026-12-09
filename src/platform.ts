// Dove gira il gioco: sito, app iOS (Capacitor) o versione Steam per PC (Electron, desktop/).
import { Capacitor } from '@capacitor/core';

/** Versione Steam: il preload di Electron (desktop/preload.cjs) espone `window.archeonDesktop`. */
export const isDesktopApp = typeof window !== 'undefined' && !!(window as unknown as { archeonDesktop?: unknown }).archeonDesktop;

/** App di un negozio (App Store, Steam): niente acquisti col sito, quei negozi vogliono il loro sistema di pagamento.
 *  Su Steam il gioco si compra una volta sola (Nico, 9 dicembre 2026). */
export const isStoreApp = Capacitor.isNativePlatform() || isDesktopApp;

/** Server del sito per le funzioni (feedback, errori): nell'app per PC le pagine non arrivano dal sito, l'indirizzo è intero. */
export const API_BASE = isDesktopApp ? 'https://archeonwar.com' : '';
