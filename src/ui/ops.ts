// Linguaggio visivo delle schermate fuori dalla mappa, derivato dall'intro e dalle Squadre di Estrazione del Figma di Nico:
// foto drammatica fredda a tutto schermo, titolo grande bianco in alto a sinistra, Back in alto a destra, righe di vetro ardesia
// con testo spaziato (nome a sinistra, valore tenue a destra), azione principale ruggine in basso a destra.
// Un solo colore per significato (verde = guadagno, rosso = perdita, ruggine = azione principale).
// Gerarchia del testo (Nico: "font con poche gerarchie"): titolo dello schermo (value 28–56) → intestazione (heading 15, bianca)
// → testo (body 13) → didascalia (label 9–10, grigia). Le icone (texture `ic-*` generate con Draw Things) stanno accanto ai numeri
// e ai nomi, mai da sole senza senso; niente puntini, tacche o crocini decorativi.
import Phaser from 'phaser';
import { hex } from '../config/palette';
import { FONT, FONT_TECH, FONT_TITLE, textSize } from './style';
import { TOUCH, UI } from './screen';
import { RESOURCE_INFO } from '../game/resources';
import type { Resource } from '../config/balance';
import { TCOL, hudTerm } from './terminal';

// Stile Halo Infinite (Nico, 29 novembre 2026, primo riferimento: "per i tasti, il tipo di font"): vetro blu notte
// trasparente, filo bianco sottile e netto, maiuscolo spaziato; la voce scelta è piena bianca con la scritta scura.
export const OPS = {
  panel: 0x0b1622, // fondo dei pannelli: blu notte
  edge: 0xdfe8ef, // filo dei pannelli e delle righe: bianco freddo
  row: 0x1b2a38, // vetro delle righe
  cta: 0xe6e9ea, // azione principale: bianco pieno, etichetta scura (prima ruggine; Nico, 23 novembre 2026)
  label: 0x8a949a, // didascalie
  text: 0xe9ebe6, // valori e testo principale
  body: 0xb9c0c2, // testo di lettura
  gain: 0x6fd08a, // guadagni, stati positivi
  loss: 0xe0523f, // perdite, stati negativi
  accent: 0xc8d0d6, // testi e collegamenti da evidenziare: grigio chiaro (prima ruggine chiara, tolta)
};

/** Etichetta: testo spaziato con la prima lettera maiuscola, grigio, nel carattere tecnico. */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, color: number = OPS.label, size = 10) {
  return scene.add.text(x, y, text.charAt(0).toUpperCase() + text.slice(1), {
    fontFamily: FONT_TECH, fontSize: `${textSize(size)}px`, color: hex(color), resolution: UI(),
  }).setLetterSpacing(0.6);
}

/** Valore grande (titoli, numeri). */
export function value(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color: number = OPS.text) {
  return scene.add.text(x, y, text, { fontFamily: FONT_TITLE, fontSize: `${Math.round(size)}px`, fontStyle: '500', color: hex(color), resolution: UI() });
}

/** Scritta tecnica grande (menu, sezioni della barra, numeri delle scorte): Chakra Petch. */
export function tech(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color: number = OPS.text) {
  return scene.add.text(x, y, text, { fontFamily: FONT_TECH, fontSize: `${Math.round(size)}px`, fontStyle: '600', color: hex(color), resolution: UI() });
}

/** Intestazione di sezione o nome di una voce: bianca, media, senza spaziatura. */
export function heading(scene: Phaser.Scene, x: number, y: number, text: string, size = 15, color: number = OPS.text) {
  return value(scene, x, y, text, size, color);
}

/** Icona generata (texture `ic-<nome>`), centrata in (x, y), lato `size`, tinta `color`. */
export function icon(scene: Phaser.Scene, name: string, x: number, y: number, size: number, color = 0xffffff) {
  return scene.add.image(x, y, `ic-${name}`).setDisplaySize(size, size).setTint(color);
}

/** Icone stilizzate delle risorse (Nico: "piccole e semplici; le foto per le schermate grandi"): spiga, ingranaggio, pompa. */
export const RES_LINE: Partial<Record<Resource, string>> = { cibo: 'li-wheat', metallo: 'li-cog', benzina: 'li-fuel' };

/** Icona piccola della risorsa: il segno a linea nel colore della risorsa (le truppe restano la loro icona). */
export const resIcon = (scene: Phaser.Scene, r: Resource, x: number, y: number, size: number) => {
  const k = RES_LINE[r], c = hudTerm() ? TCOL.text : RESOURCE_INFO[r].color; // Radar Terminal: icone ciano come tutto lo schermo
  return k && scene.textures.exists(k) ? scene.add.image(x, y, k).setDisplaySize(size, size).setTint(c)
    : icon(scene, `res-${r}`, x, y, size, c);
};

/** Foto della risorsa scontornata (sacco, ingranaggio, fusto): per premi e schermate grandi. */
export const resPhoto = (scene: Phaser.Scene, r: Resource, x: number, y: number, size: number) =>
  scene.textures.exists(`rp-${r}`) ? scene.add.image(x, y, `rp-${r}`).setDisplaySize(size, size) : resIcon(scene, r, x, y, size);

/** Testo di lettura. */
export function body(scene: Phaser.Scene, x: number, y: number, text: string, size = 13, color: number = OPS.body, wrap = 0) {
  const t = scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${textSize(size)}px`, color: hex(color), resolution: UI(), lineSpacing: 3 });
  if (wrap) t.setWordWrapWidth(wrap);
  return t;
}

/** Pannello di vetro blu notte con filo bianco sottile (riquadri di Halo Infinite). */
export function panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, alpha = 0.74) {
  g.fillStyle(OPS.panel, alpha * 0.85).fillRect(x, y, w, h);
  g.lineStyle(1.5, OPS.edge, 0.6).strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
}

/** Riga di vetro: fondo blu traslucido e filo bianco; scelta = filo pieno e più spesso. */
export function glass(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, on = false) {
  g.fillStyle(OPS.row, on ? 0.9 : 0.55).fillRect(x, y, w, h);
  if (on) g.lineStyle(2, 0xffffff, 1).strokeRect(x + 1, y + 1, w - 2, h - 2);
  else g.lineStyle(1.5, OPS.edge, 0.5).strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
}

/** Tasto della tastiera in un quadratino bianco pieno (Q, E, Esc…), come i suggerimenti dei comandi di Halo. Ritorna la larghezza. */
export function keyCap(scene: Phaser.Scene, x: number, y: number, key: string, size = 16, into?: Phaser.GameObjects.GameObject[], dark = false): number {
  if (TOUCH) return 0; // col dito niente tasti della tastiera (telefono, 3 dicembre 2026)
  // dark: sopra un fondo chiaro (il tasto principale bianco) il quadratino è scuro con la lettera bianca
  const r = scene.add.rectangle(x, y, size, size, dark ? 0x0b1622 : 0xffffff, 0.92).setOrigin(0, 0.5);
  const t = scene.add.text(0, 0, key, { fontFamily: FONT_TECH, fontSize: `${Math.round(size * 0.62)}px`, fontStyle: '700', color: dark ? '#ffffff' : '#0b1622', resolution: UI() }).setOrigin(0.5);
  const w = Math.max(size, t.width + size * 0.5);
  r.setSize(w, size);
  t.setPosition(x + w / 2, y);
  into?.push(r, t);
  return w;
}

/** Scritta in maiuscolo spaziato (tasti, schede, intestazioni dei riquadri): il segno di Halo. */
export function caps(scene: Phaser.Scene, x: number, y: number, text: string, size = 13, color: number = OPS.text, weight = '500') {
  return scene.add.text(x, y, text.toUpperCase(), { fontFamily: FONT_TECH, fontSize: `${Math.round(size)}px`, fontStyle: weight, color: hex(color), resolution: UI() })
    .setLetterSpacing(Math.max(1, size * 0.16));
}

/** Tasto Back in alto a destra (Esc + BACK, come i suggerimenti di Halo); x è il suo bordo destro. */
export function backBox(scene: Phaser.Scene, x: number, y: number, onClick: () => void, w = 104, h = 36): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics();
  glass(g, x - w, y, w, h);
  const out: Phaser.GameObjects.GameObject[] = [g];
  const t = caps(scene, 0, y + h / 2, 'Back', 12).setOrigin(0, 0.5);
  const kw = keyCap(scene, 0, y + h / 2, 'Esc', 16, out);
  const x0 = x - w / 2 - (kw + 8 + t.width) / 2;
  if (out.length > 1) { // col dito keyCap non crea il tasto
    (out[1] as Phaser.GameObjects.Rectangle).setX(x0);
    (out[2] as Phaser.GameObjects.Text).setX(x0 + kw / 2);
  }
  t.setX(x0 + kw + 8);
  const hit = scene.add.rectangle(x - w, y, w, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
    .on('pointerover', () => { g.clear(); glass(g, x - w, y, w, h, true); })
    .on('pointerout', () => { g.clear(); glass(g, x - w, y, w, h); })
    .on('pointerup', onClick);
  out.push(t, hit);
  return out;
}

/** Riga divisoria interna. */
export function rule(g: Phaser.GameObjects.Graphics, x0: number, x1: number, y: number, alpha = 0.35) {
  g.lineStyle(1, OPS.edge, alpha).lineBetween(x0, Math.round(y) + 0.5, x1, Math.round(y) + 0.5);
}

/** Crocini agli angoli della cornice e trattini a metà dei lati (mirino da sala operativa). */
export function frameMarks(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, len = 16, alpha = 0.5) {
  g.lineStyle(1, OPS.text, alpha);
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    g.lineBetween(cx - sx * len * 0.6, cy, cx + sx * len, cy);
    g.lineBetween(cx, cy - sy * len * 0.6, cx, cy + sy * len);
  }
  g.lineBetween(x + w / 2 - 6, y, x + w / 2 + 6, y).lineBetween(x + w / 2 - 6, y + h, x + w / 2 + 6, y + h);
}

/** Puntino di stato (es. ● RITIRATA). */
export function dot(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, r = 3) {
  g.fillStyle(color, 1).fillRect(x - r, y - r, r * 2, r * 2);
}

/** Etichetta in un riquadro sottile (chip: potenza, fronte, durata). */
export function chip(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, x: number, y: number, text: string): number {
  const t = label(scene, x + 8, y + 5, text, OPS.text, 9);
  const w = t.width + 16, h = t.height + 10;
  g.lineStyle(1, OPS.edge, 0.7).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  return w;
}

/**
 * Barra a tacche (Nico, 29 novembre 2026, sulla scheda del reparto in Arsenale: "usa questo per grafica"): `n` celle, le piene
 * nel colore, le vuote a puntini grigi. Con un valore sopra zero almeno una cella è piena.
 */
export function pips(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, frac: number, color: number, n = Math.max(3, Math.round(w / 10))) {
  const f = Phaser.Math.Clamp(frac, 0, 1), on = f > 0 ? Math.max(1, Math.round(f * n)) : 0;
  for (let k = 0; k < n; k++) {
    const a = Math.round(x + (k * w) / n), b = Math.round(x + ((k + 1) * w) / n);
    pipCell(g, a, Math.round(y), b - a, Math.round(h), k < on ? color : -1);
  }
}

/** Una cella della barra a tacche: piena del colore, o vuota a puntini (colore negativo). */
export function pipCell(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number) {
  if (color >= 0) { g.fillStyle(color, 1).fillRect(x, y, w - 1, h); return; }
  const c = Math.max(1, Math.floor((w + 1) / 3)), r = Math.max(1, Math.floor((h + 1) / 4));
  const ox = Math.round((w - 2 - (c - 1) * 3) / 2), oy = Math.round((h - 1 - (r - 1) * 4) / 2);
  g.fillStyle(OPS.label, 0.5);
  for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) g.fillRect(x + ox + i * 3, y + oy + j * 4, 1, 1);
}

/** Nome della riga dati con i puntini di guida, come la scheda del reparto: "HEALTH ......". */
export const leader = (name: string, len = 12) => `${name.toUpperCase()} ${'.'.repeat(Math.max(2, len - name.length))}`;
