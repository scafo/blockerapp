// Interfaccia della campagna (Nico, novembre 2026: "più pulita, più gerarchica"): stesso linguaggio del resto del gioco
// (src/ui/ops.ts) sopra la carta da terminale, che resta com'è: riquadri di vetro scuro con filo sottile, Helvetica, etichette
// grigie piccole, valori bianchi, numeri importanti grandi. I nomi termStyle/termBox restano per non toccare ogni schermata.
import Phaser from 'phaser';
import { PALETTE, hex } from '../config/palette';
import { FONT, FONT_PIXEL } from './style';
import { UI } from './screen';

// Sistema dei colori dell'interfaccia (Nico: troppi colori a caso). Ogni colore ha un solo significato:
// bianco = valori · grigio = etichette e testo secondario · verde = va bene / guadagno · azzurro = avviso, timer, in corso ·
// rosso = problema, manca qualcosa. Più i colori delle fazioni. Nient'altro.
export const TCOL = {
  bg: 0x0b1622, // fondo dei riquadri: vetro blu notte (stile Halo, 29 novembre 2026)
  hover: 0x1d2d3c,
  edge: 0xdfe8ef, // filo dei riquadri: bianco freddo sottile
  label: 0x8a949a, // etichette
  text: 0xe9ebe6, // valori
  accent: 0x9fd0f5, // avvisi, timer, cose in corso: azzurro freddo (niente arancio, Nico)
  alert: 0xe0473a, // problemi
  ok: 0x7fd18b, // va bene, guadagni
  dim: 0x5d646b, // spento / non disponibile
};

const TCOL_BASE = { ...TCOL };
let TFONT = FONT;

/** Skin Radar Terminal (Nico, 29 novembre 2026: "cambia anche la UI per mappa leggermente e rendila più caratteristica"):
 *  l'HUD della campagna prende i fosfori della foto di riferimento, riquadri petrolio con filo ciano e scritte monospazio.
 *  La accende HudScene a inizio campagna e la spegne quando si chiude, così il resto del gioco resta com'è. */
export function hudSkin(on: boolean) {
  Object.assign(TCOL, on ? { bg: 0x03201d, hover: 0x0a3a35, edge: 0x5ff5dc, label: 0x3fb8a8, text: 0xa8fff4, accent: 0x5ff5dc, dim: 0x2a6d64 } : TCOL_BASE);
  TFONT = on ? FONT_PIXEL : FONT;
}
export const hudTerm = () => TFONT !== FONT;
/** Il font dei testi dell'HUD (anche i tasti, per coerenza). */
export const hudFont = () => TFONT;

/** Corpi del testo: solo quattro (piccolo 11, testo 13, titolo 16, numero grande 28). */
export const TSIZE = { small: 11, body: 13, title: 16, hero: 28 } as const;
const snapSize = (size: number) => (size >= 24 ? TSIZE.hero : size >= 15 ? TSIZE.title : size >= 12 ? TSIZE.body : TSIZE.small);

/** Converte i colori della pianta (casa) nei colori del terminale, così i testi esistenti cambiano tono da soli. */
export function tc(color: number): number {
  switch (color) {
    case PALETTE.carta: return TCOL.text;
    case PALETTE.ocra: return TCOL.label; // gli "accenti" verde acqua della pianta qui sono etichette grigie
    case PALETTE.tenue: return TCOL.dim;
    case PALETTE.ko: return TCOL.alert;
    case PALETTE.allerta: return TCOL.accent;
    case PALETTE.radioattivo: return TCOL.ok;
    default: return color;
  }
}

/** Testo dell'interfaccia: un solo font, corpo agganciato ai quattro della scala; titoli e numeri grandi in medio. */
export const termStyle = (size: number, color: number = TCOL.text, _bold = true): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: TFONT, fontSize: `${snapSize(size)}px`, fontStyle: snapSize(size) >= TSIZE.title ? (TFONT === FONT ? '500' : 'bold') : 'normal', color: hex(tc(color)), resolution: UI(),
});

/** Etichetta (al posto del corsivo della pianta): blu del mare. */
export const termLabel = (size: number, color: number = TCOL.label) => termStyle(size, color);

/** Etichetta incastrata nel bordo superiore di un riquadro (prima lettera maiuscola), con il fondo del riquadro che interrompe il filo. */
export function termNotch(scene: Phaser.Scene, x: number, y: number, label: string, color: number = TCOL.label) {
  // maiuscolo spaziato, come le intestazioni di Halo (29 novembre 2026)
  return scene.add.text(x + 8, y, ` ${label.toUpperCase()} `, { ...termStyle(11, color), fontStyle: '600' }).setLetterSpacing(1.6).setOrigin(0, 0.5).setBackgroundColor(hex(TCOL.bg));
}

/** Riquadro del terminale. */
export function termBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, alpha = 0.92) {
  const t = hudTerm(); // Radar Terminal: fondo più pieno e filo ciano più acceso
  // stesso filo di tasti e riquadri dell'HUD: 1 punto, 0,6 (Nico, 4 dicembre 2026: "le linee sono tutte di colore diverso")
  return g.fillStyle(TCOL.bg, alpha * (t ? 0.95 : 0.82)).fillRect(x, y, w, h).lineStyle(1, TCOL.edge, 0.6).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** Bigliettino di comunicazione in stile terminale (allarme rosso, avviso giallo, comunicazione blu). */
export function termNote(scene: Phaser.Scene, x: number, y: number, w: number, msg: string, color: number, ox = 0.5, ic = '') {
  // avviso: prima riga come titolo (bianco, o del colore del messaggio se è una buona notizia), il resto come spiegazione grigia;
  // icona del tipo di avviso (guerra, pace, capitale…) accanto al titolo, barretta colorata a sinistra
  const alarm = color === PALETTE.ko, warn = color === PALETTE.allerta;
  const label = alarm ? 'allarme' : warn ? 'avviso' : 'comunicazione';
  const lc = alarm ? TCOL.alert : warn ? TCOL.accent : TCOL.label;
  const [first, ...rest] = msg.split('\n');
  const tx = ic ? 36 : 12;
  const head = scene.add.text(tx, 14, first, termStyle(14, alarm || warn ? TCOL.text : color)).setWordWrapWidth(w - tx - 12).setLineSpacing(2);
  const more = rest.length ? scene.add.text(tx, head.y + head.height + 3, rest.join('\n'), termStyle(12, TCOL.label)).setWordWrapWidth(w - tx - 12).setLineSpacing(2) : null;
  const h = (more ? more.y + more.height : head.y + head.height) + 12;
  const g = scene.add.graphics();
  termBox(g, 0, 0, w, h, 0.95);
  g.fillStyle(lc, 1).fillRect(0, 0, 3, h);
  const parts: Phaser.GameObjects.GameObject[] = [g, head, ...(more ? [more] : []), termNotch(scene, 0, 0, label, lc)];
  if (ic && scene.textures.exists(`ic-${ic}`)) parts.push(scene.add.image(20, head.y + 9, `ic-${ic}`).setDisplaySize(16, 16).setTint(alarm ? TCOL.alert : warn ? TCOL.accent : color));
  const c = scene.add.container(x - w * ox, y, parts);
  c.setSize(w, h);
  return c;
}
