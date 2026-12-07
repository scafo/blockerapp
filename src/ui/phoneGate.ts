// Telefono e tablet: chi apre il sito col dito. Prima (2 dicembre 2026) un avviso "gioca da PC"; dal 3 dicembre il gioco
// si adatta e in verticale chiede solo di girare il telefono. Non nell'app.
import { Capacitor } from '@capacitor/core';

/**
 * Solo dito, niente mouse: telefoni e tablet (Nico, 2 dicembre 2026: anche iPad e tablet, il gioco chiede mouse e tastiera).
 * Un tablet con mouse o trackpad collegato e i portatili col touch hanno anche un puntatore fine e passano.
 */
export function isPhone(): boolean {
  if (Capacitor.isNativePlatform()) return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const fine = window.matchMedia?.('(any-pointer: fine)').matches ?? false;
  return coarse && !fine;
}

/**
 * Browser dentro un'app (TikTok, Instagram, Facebook, WhatsApp, Snapchat, LINE): Google vi blocca l'accesso
 * (`disallowed_useragent`), quindi lì si entra solo col codice via email (2 dicembre 2026).
 */
export function inAppBrowser(): boolean {
  return /musical_ly|TikTok|BytedanceWebview|Bytedance|Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Snapchat|\bLine\//i.test(navigator.userAgent);
}

/**
 * Telefono: il gioco parte sempre, anche in verticale (Nico, 7 dicembre 2026: da TikTok molti hanno la rotazione bloccata e
 * restavano fermi sul cartello "gira il telefono"; prima, dal 3 dicembre, in verticale un velo chiedeva di girarlo).
 */
export function phoneGate(go: () => void) {
  go();
}
