// Riquadro per mandare un feedback dalla home: campo di testo vero (HTML) sopra il gioco, come quello del nome. Usa lo stesso
// id ('name-ask') così i tasti del gioco restano fermi mentre si scrive.
import { PALETTE, hex } from '../config/palette';
import { sendFeedback } from '../online/premium';
import { FONT, FONT_TITLE } from './style';
import { shieldDom } from './screen';

export const FEEDBACK_MAX = 2000;

export function askFeedback() {
  document.getElementById('name-ask')?.remove();
  const wrap = document.createElement('div');
  wrap.id = 'name-ask';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;'
    + 'background:rgba(5,9,15,0.72);padding:16px;box-sizing:border-box;';
  const box = document.createElement('div');
  box.style.cssText = `width:min(480px,100%);background:${hex(PALETTE.inchiostro)};border:1px solid ${hex(PALETTE.linea)};`
    + `border-top:2px solid ${hex(PALETTE.ocra)};padding:18px;box-sizing:border-box;font-family:${FONT};color:${hex(PALETTE.carta)};`;
  const h = document.createElement('div');
  h.textContent = 'SEND FEEDBACK';
  h.style.cssText = `font-family:${FONT_TITLE};font-size:20px;letter-spacing:1px;margin-bottom:6px;color:${hex(PALETTE.carta)};`;
  const sub = document.createElement('div');
  sub.textContent = 'Tell us what you think: bugs, ideas, what you like or not.';
  sub.style.cssText = `font-size:14px;margin-bottom:12px;color:${hex(PALETTE.tenue)};`;
  const input = document.createElement('textarea');
  input.maxLength = FEEDBACK_MAX;
  input.rows = 6;
  input.placeholder = 'Your feedback';
  input.style.cssText = `width:100%;box-sizing:border-box;font-family:${FONT};font-size:16px;padding:10px 12px;resize:vertical;`
    + `background:${hex(PALETTE.pannello)};color:${hex(PALETTE.carta)};border:1px solid ${hex(PALETTE.ocra)};outline:none;`;
  const note = document.createElement('div');
  note.style.cssText = `font-size:14px;margin-top:10px;min-height:18px;color:${hex(PALETTE.tenue)};`;
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:10px;margin-top:10px;justify-content:flex-end;';
  const mk = (label: string, main: boolean) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = `font-family:${FONT_TITLE};font-size:16px;letter-spacing:1px;padding:10px 18px;cursor:pointer;`
      + (main ? `background:${hex(PALETTE.ocra)};color:${hex(PALETTE.inchiostro)};border:none;`
        : `background:transparent;color:${hex(PALETTE.tenue)};border:1px solid ${hex(PALETTE.linea)};`);
    return b;
  };
  const cancel = mk('CANCEL', false), ok = mk('SEND', true);
  row.append(cancel, ok);
  box.append(h, sub, input, note, row);
  wrap.append(box);
  shieldDom(wrap); // i clic non passano al gioco sotto
  document.body.append(wrap);
  let busy = false;
  const close = () => wrap.remove();
  const send = async () => {
    if (busy || !input.value.trim()) return;
    busy = true;
    ok.disabled = true;
    note.textContent = 'Sending...';
    const err = await sendFeedback(input.value);
    if (!err) {
      note.textContent = 'Thank you, we read every message.';
      setTimeout(close, 1400);
      return;
    }
    busy = false;
    ok.disabled = false;
    note.textContent = err === 'limit' ? 'Too many messages for now, try again in an hour.' : 'Could not send it. Check your connection and try again.';
  };
  ok.onclick = () => void send();
  cancel.onclick = close;
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  // i tasti restano nel campo: il gioco non li vede; Invio va a capo, Ctrl/Cmd+Invio manda
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send();
    if (e.key === 'Escape') close();
  });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  setTimeout(() => input.focus(), 30);
}
