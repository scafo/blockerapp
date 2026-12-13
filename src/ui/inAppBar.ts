// Avviso nei browser delle app (ricerca 13 dicembre 2026: Instagram porta 876 visitatori a settimana, ma lì dentro l'accesso con
// Google è bloccato e il salvataggio si perde quando si chiude l'app): una barra in alto spiega come aprire il gioco nel browser.
// Su Android un tasto apre direttamente Chrome. Si chiude con la X e non torna fino alla prossima visita.
import { Capacitor } from '@capacitor/core';
import { inAppBrowser } from './phoneGate';

export function installInAppBar() {
  if (Capacitor.isNativePlatform() || !inAppBrowser()) return;
  try { if (sessionStorage.getItem('aa-inapp-bar')) return; } catch { /* niente storage: si mostra */ }
  const android = /Android/i.test(navigator.userAgent);
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:40;display:flex;align-items:center;gap:10px;padding:8px 10px;'
    + 'background:rgba(10,13,16,0.94);border-bottom:1px solid #3a4652;color:#e6e9ee;font:500 13px/1.35 "Chakra Petch",Helvetica,Arial,sans-serif;';
  const txt = document.createElement('div');
  txt.style.cssText = 'flex:1;';
  txt.textContent = android ? 'Play in Chrome to keep your progress and sign in.' : 'To keep your progress, tap ••• and choose Open in browser.';
  bar.append(txt);
  if (android) {
    const open = document.createElement('a');
    open.textContent = 'OPEN';
    open.href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
    open.style.cssText = 'padding:6px 12px;background:#f2f5f7;color:#0a0d10;text-decoration:none;font-weight:700;letter-spacing:1px;';
    bar.append(open);
  }
  const x = document.createElement('button');
  x.textContent = '✕';
  x.setAttribute('aria-label', 'Close');
  x.style.cssText = 'background:none;border:none;color:#aeb8c0;font-size:16px;padding:4px 6px;cursor:pointer;';
  x.onclick = () => { bar.remove(); try { sessionStorage.setItem('aa-inapp-bar', '1'); } catch { /* niente */ } };
  bar.append(x);
  document.body.append(bar);
}
