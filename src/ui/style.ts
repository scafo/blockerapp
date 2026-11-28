import { PALETTE, hex } from '../config/palette';
import { UI } from './screen';

// Un solo carattere in tutta l'interfaccia (Nico, 29 novembre 2026, riferimento Halo Infinite: "il tipo di font, come voglio
// che sia"): Chakra Petch, squadrato e tecnico, maiuscolo spaziato per menu e tasti. Prima Helvetica + Chakra Petch.
export const FONT = '"Chakra Petch", "Helvetica Neue", Arial, sans-serif';
/** Leggibilità: nessun testo sotto 12 punti e tutto un po' più grande dei valori scritti nel codice. */
export const textSize = (size: number) => Math.round(Math.max(12, size * 1.2));
export const FONT_TITLE = FONT;
/** Tecnico e moderno, per controbilanciare l'Helvetica (Nico, 23 novembre 2026): menu, sezioni, didascalie, numeri delle scorte. */
export const FONT_TECH = '"Chakra Petch", "Helvetica Neue", Arial, sans-serif';
/** Font da terminale (archivio e flussi di dati nei caricamenti, come le scritte sull'immagine della nave). */
export const FONT_MONO = FONT; // prima Share Tech Mono (archivio nei caricamenti): ora lo stesso carattere di tutto
/** Carta (STYLE.md): serif classico per i nomi dell'atlante, mono tecnico per numeri e sigle sulla mappa. */
export const FONT_SERIF = '"Cormorant Garamond", Georgia, serif';
export const FONT_DATA = '"IBM Plex Mono", "Courier New", monospace';
/** Font a pixel da terminale per le scritte della mappa (carta retro). */
export const FONT_PIXEL = '"DejaVu Sans Mono", Menlo, monospace'; // il font del terminale dell'immagine di riferimento

export const textStyle = (size: number, color: number = PALETTE.carta, bold = true): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: bold && size >= 15 ? FONT_TITLE : FONT,
  fontSize: `${textSize(size)}px`,
  fontStyle: bold ? '500' : 'normal',
  color: hex(color),
  resolution: UI(), // testi nitidi sugli schermi ad alta densità e ingranditi
});

/** Numero in formato italiano (punto delle migliaia, virgola decimale): 12345 → "12.345", 3.5 → "3,5". */
export const fmtNum = (n: number, decimals = 0): string =>
  n.toLocaleString('it-IT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** Tasso con segno, come "+0,2/min" o "-1,5/s" (stessa convenzione già usata in giro nel codice). */
export const fmtRate = (perTime: number, unit: string, decimals = 1): string =>
  `${perTime >= 0 ? '+' : ''}${fmtNum(perTime, decimals)}/${unit}`;

/** Singolare/plurale italiano semplice: plural(1,'provincia','province') → "provincia". */
export const plural = (n: number, singular: string, pluralForm: string): string => (n === 1 ? singular : pluralForm);
