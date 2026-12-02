// Schermata per chi apre il sito dal telefono (Nico, 2 dicembre 2026: "pensa a cosa fare per chi lo apre da tel", scelta: avviso
// "gioca da PC"): per ora il gioco è fatto per il computer, quindi prima di avviarlo si dice di aprirlo lì, con il link da copiare
// e un tasto per giocare lo stesso (ricordato, così non torna a ogni apertura). Non nell'app.
import { Capacitor } from '@capacitor/core';
import { FONT } from './style';

const KEY = 'archeon-phone-ok';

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

/** Mostra l'avviso se serve; `go` avvia il gioco (subito se non serve). */
export function phoneGate(go: () => void) {
  let ok = false;
  try { ok = localStorage.getItem(KEY) === '1'; } catch { /* niente memoria: si chiede ogni volta */ }
  if (ok || !isPhone()) return go();
  const link = `${location.origin}${location.pathname}`;
  const wrap = document.createElement('div');
  wrap.id = 'phone-gate';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:60;overflow:auto;background:#05090e;color:#f2f5f7;'
    + `font-family:${FONT};display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;touch-action:auto;`;
  const box = document.createElement('div');
  box.style.cssText = 'width:min(420px,100%);';
  const img = document.createElement('img');
  img.src = '/og.jpg';
  img.alt = 'Archeon: The Last Front';
  img.style.cssText = 'display:block;width:100%;height:auto;border:1px solid rgba(159,180,196,0.35);';
  const h = document.createElement('div');
  h.textContent = 'MADE FOR COMPUTER, FOR NOW';
  h.style.cssText = 'font-size:18px;font-weight:700;letter-spacing:2px;margin:22px 0 10px;';
  const p = document.createElement('div');
  p.textContent = 'Archeon is a strategy game for mouse and keyboard. Open this link on your PC or Mac to play.';
  p.style.cssText = 'font-size:15px;line-height:1.45;color:#b9c4cc;';
  const url = document.createElement('div');
  url.textContent = link.replace(/^https?:\/\//, '').replace(/\/$/, '');
  url.style.cssText = 'margin:16px 0;padding:12px;font-size:15px;letter-spacing:0.5px;background:rgba(255,255,255,0.04);'
    + 'border:1px solid rgba(159,180,196,0.35);user-select:all;-webkit-user-select:all;word-break:break-all;';
  const mk = (label: string, main: boolean) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = `display:block;width:100%;min-height:48px;margin-top:10px;font-family:${FONT};font-size:16px;font-weight:700;letter-spacing:2px;cursor:pointer;`
      + (main ? 'background:#f2f5f7;color:#0b1622;border:none;' : 'background:transparent;color:#f2f5f7;border:1px solid rgba(159,180,196,0.6);');
    return b;
  };
  const copy = mk('COPY LINK', true), play = mk('PLAY ANYWAY', false);
  copy.onclick = () => {
    const done = () => { copy.textContent = 'LINK COPIED'; };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(done, () => void navigator.share?.({ url: link }).catch(() => {}));
    else void navigator.share?.({ url: link }).catch(() => {});
  };
  play.onclick = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* si chiederà di nuovo */ }
    wrap.remove();
    go();
  };
  box.append(img, h, p, url, copy, play);
  wrap.append(box);
  document.body.append(wrap);
}
