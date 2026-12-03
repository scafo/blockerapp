// Telefono e tablet: chi apre il sito col dito. Prima (2 dicembre 2026) un avviso "gioca da PC"; dal 3 dicembre il gioco
// si adatta e in verticale chiede solo di girare il telefono. Non nell'app.
import { Capacitor } from '@capacitor/core';
import { FONT } from './style';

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
 * Telefono (Nico, 3 dicembre 2026: "adattalo", al posto dell'avviso "gioca da PC"): il gioco parte sempre; in verticale
 * un velo chiede di girare il telefono, perché la carta e l'interfaccia sono pensate in orizzontale.
 */
export function phoneGate(go: () => void) {
  go();
  if (!isPhone()) return;
  const style = document.createElement('style');
  style.textContent = '#rotate{display:none}@media (orientation:portrait){#rotate{display:flex}}';
  const wrap = document.createElement('div');
  wrap.id = 'rotate';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:60;background:#05090e;color:#f2f5f7;'
    + `font-family:${FONT};flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;text-align:center;`;
  const h = document.createElement('div');
  h.textContent = 'TURN YOUR PHONE';
  h.style.cssText = 'font-size:18px;font-weight:700;letter-spacing:2px;margin-bottom:10px;';
  const p = document.createElement('div');
  p.textContent = 'Archeon plays sideways. Rotate your phone to continue.';
  p.style.cssText = 'font-size:15px;line-height:1.45;color:#b9c4cc;max-width:320px;';
  wrap.append(h, p);
  document.head.append(style);
  document.body.append(wrap);
}
