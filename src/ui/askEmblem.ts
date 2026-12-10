// Scelta dello stemma del clan (Nico, 10 dicembre 2026: "simboli che si può scegliere per il clan", stemma + colore): riquadro
// HTML sopra il gioco con lo stesso aspetto di askField: anteprima grande, griglia degli stemmi, fila dei colori.
import { PALETTE, hex } from '../config/palette';
import { FONT, FONT_TITLE } from './style';
import { shieldDom } from './screen';
import { EMBLEM_COLORS, EMBLEM_CREDIT, EMBLEM_IDS, drawEmblem } from './clanEmblem';

export interface EmblemOpts {
  title: string;
  emblem: string;
  color: number;
  ok: string; // scritta del tasto (SAVE, CREATE)
  // prima di chiudere: errore da scrivere sotto o null (il riquadro resta aperto mentre aspetta)
  check: (emblem: string, color: number) => Promise<string | null>;
}

/** Mostra il riquadro; `done(true)` se salvato, `done(false)` se annullato. */
export function askEmblem(o: EmblemOpts, done: (saved: boolean) => void) {
  document.getElementById('emblem-ask')?.remove();
  let emblem = EMBLEM_IDS.includes(o.emblem) ? o.emblem : EMBLEM_IDS[0], color = o.color in EMBLEM_COLORS ? o.color : 0, busy = false;
  const wrap = document.createElement('div');
  wrap.id = 'emblem-ask';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;'
    + 'background:rgba(5,9,15,0.72);padding:16px;box-sizing:border-box;';
  const box = document.createElement('div');
  box.style.cssText = `width:min(560px,100%);max-height:100%;overflow-y:auto;background:${hex(PALETTE.inchiostro)};border:1px solid ${hex(PALETTE.linea)};`
    + `border-top:2px solid ${hex(PALETTE.ocra)};padding:18px;box-sizing:border-box;font-family:${FONT};color:${hex(PALETTE.carta)};`;
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;gap:14px;margin-bottom:14px;';
  const big = document.createElement('div');
  big.style.cssText = 'width:72px;height:72px;flex:none;';
  const h = document.createElement('div');
  h.textContent = o.title;
  h.style.cssText = `font-family:${FONT_TITLE};font-size:20px;letter-spacing:1px;color:${hex(PALETTE.carta)};`;
  head.append(big, h);
  // stemmi: 6 per riga (5 sul telefono), quello scelto col filo bianco
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px;margin-bottom:14px;';
  const colors = document.createElement('div');
  colors.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;';
  const credit = document.createElement('div');
  credit.textContent = EMBLEM_CREDIT;
  credit.style.cssText = `font-size:11px;color:${hex(PALETTE.tenue)};`;
  const err = document.createElement('div');
  err.style.cssText = `font-size:14px;line-height:1.35;margin-top:8px;min-height:19px;color:${hex(PALETTE.ko)};`;
  const cell = (c: HTMLCanvasElement, on: boolean) => {
    c.style.cssText = `width:100%;aspect-ratio:1;display:block;cursor:pointer;box-sizing:border-box;border-radius:9px;`
      + `outline:${on ? '2px solid #ffffff' : '1px solid transparent'};outline-offset:2px;`;
    return c;
  };
  const draw = () => {
    big.replaceChildren(cell(drawEmblem(emblem, color, 144), false));
    (big.firstChild as HTMLCanvasElement).style.cursor = 'default';
    grid.replaceChildren(...EMBLEM_IDS.map((id) => {
      const c = cell(drawEmblem(id, color, 128), id === emblem);
      c.title = id.replace(/-(emblem|head|symbol)$/, '').replace(/-/g, ' ');
      c.onclick = () => { emblem = id; draw(); };
      return c;
    }));
    colors.replaceChildren(...EMBLEM_COLORS.map((col, k) => {
      const b = document.createElement('button');
      b.style.cssText = `width:34px;height:34px;border-radius:7px;cursor:pointer;background:${hex(col)};border:none;`
        + `outline:${k === color ? '2px solid #ffffff' : '1px solid ' + hex(PALETTE.linea)};outline-offset:2px;`;
      b.onclick = () => { color = k; draw(); };
      return b;
    }));
  };
  draw();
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
  const cancel = mk('CANCEL', false), ok = mk(o.ok, true);
  row.append(cancel, ok);
  box.append(head, grid, colors, credit, err, row);
  wrap.append(box);
  shieldDom(wrap); // i clic non passano al gioco sotto
  document.body.append(wrap);
  const close = (saved: boolean) => { if (busy) return; wrap.remove(); window.removeEventListener('keydown', key, true); done(saved); };
  const key = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape') close(false); };
  window.addEventListener('keydown', key, true);
  ok.onclick = async () => {
    if (busy) return;
    busy = true;
    err.textContent = '';
    ok.textContent = 'WAIT';
    const e = await o.check(emblem, color);
    busy = false;
    ok.textContent = o.ok;
    if (e) { err.textContent = e; return; }
    close(true);
  };
  cancel.onclick = () => close(false);
  wrap.onclick = (e) => { if (e.target === wrap) close(false); };
}
