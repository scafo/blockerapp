// Immagini del Figma di Nico (schermate di caricamento); le potenze ora sono generate (img/civs).
import Phaser from 'phaser';
import { BALANCE, type CivId } from '../config/balance';
import { techInfo, type TechId } from '../game/tech';
import { TOUCH, isDesktop } from './screen';
import { FIRST, LAZY } from './imageGroups';
import { openPack } from './packs';
import packFirst from 'virtual:pack/img-first';
import packRest from 'virtual:pack/img-rest';
import packLazy from 'virtual:pack/img-lazy';
import nave from '../assets/img/load-nave.jpg';
import croce from '../assets/img/load-croce.jpg';
import festa from '../assets/img/load-festa.jpg';
import ghiaccio from '../assets/img/load-ghiaccio.jpg';
import radar from '../assets/img/load-radar.jpg';
import statua from '../assets/img/load-statua.jpg';
import arpanet from '../assets/img/load-arpanet.jpg';
import bgEstrazione from '../assets/img/bg-estrazione.jpg';

// immagini generate in locale con Draw Things (prompt in ../concept-art/manifest.py, copiate con scripts/import-art.py):
// stanze (rooms), personaggi (people), reparti e abilità (units), eventi (events), ricerche (tech). Chiave = nome del file.
const ROOMS = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/img/*/*.jpg', { eager: true, import: 'default' }))
  .map(([path, url]) => [path.split('/').pop()!.replace('.jpg', ''), url]));

// oggetti delle risorse scontornati (scripts/import-stili.py): texture `rp-<risorsa>`, a colori
const PNGS = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/img/res/*.png', { eager: true, import: 'default' }))
  .map(([path, url]) => [path.split('/').pop()!.replace('.png', ''), url]));

const URLS: Record<string, string> = {
  ...ROOMS,
  ...PNGS,
  'load-nave': nave, 'load-croce': croce, 'load-festa': festa, 'load-ghiaccio': ghiaccio, 'load-radar': radar,
  'load-statua': statua, 'load-arpanet': arpanet,
  'bg-estrazione': bgEstrazione,
};

export const civImage = (id: CivId) => `civ-${id}`;

/** Immagine di una ricerca: il reparto o l'abilità che sblocca, l'unità unica della potenza, altrimenti il suo oggetto. */
export function techImage(scene: Phaser.Scene, id: TechId, civ: CivId): string {
  const t = techInfo(id);
  if (t.unit) return `u-${t.unit}`;
  if (t.boost) return scene.textures.exists(`t-${id}`) ? `t-${id}` : `u-${t.boost.unit}`; // potenziamento: il soldato con l'equipaggiamento migliore
  if (t.ability) return `a-${t.ability}`;
  if (t.unique) return `u-${BALANCE.civs[civ].unit}`;
  return scene.textures.exists(`t-${id}`) ? `t-${id}` : 'room-laboratorio';
}

// foto che servono solo nei menu (Nico, 29 novembre 2026: "perché usiamo così tanta RAM"): durante la partita si tolgono dalla
// memoria (~300 MB di immagini decodificate) e si ricaricano dal preload delle scene dei menu quando si esce
const MENU_ONLY = /^(load|room|intro|home|page|pow|front|base|card|offer|cos|gem|bundle|m|civ|skin)-|^(title-bg|bg-estrazione)$/;

/** Toglie dalla memoria le foto dei soli menu (all'inizio della partita), tranne quelle in `keep`. */
export function freeMenuImages(scene: Phaser.Scene, keep: readonly string[] = []) {
  for (const k of Object.keys(URLS)) if (MENU_ONLY.test(k) && !keep.includes(k) && scene.textures.exists(k)) scene.textures.remove(k);
}

let rest: Promise<void> | null = null;
let restDone = false;

/**
 * Prima di avviare il gioco: le foto della prima schermata arrivano in un pacco solo, poi il resto in sottofondo (un pacco; i
 * telefoni non scaricano quello delle foto pesanti, LAZY_PHONE). Vedi packs.ts.
 */
export async function openImagePacks() {
  Object.assign(URLS, await openPack(packFirst));
  rest = Promise.all([openPack(packRest), LAZY_PHONE ? {} : openPack(packLazy)])
    .then((all) => { for (const m of all) Object.assign(URLS, m); restDone = true; });
}

/** Il pacco del resto delle foto è arrivato (o non c'è). */
export const imagesPacked = () => restDone || !rest;
export const whenImagesPacked = () => rest ?? Promise.resolve();

/**
 * Da chiamare nel preload della prima scena (e delle scene dei menu: ricarica solo quelle mancanti). `first` = solo le foto
 * della prima schermata.
 */
export function preloadImages(scene: Phaser.Scene, first = false) {
  for (const [k, u] of Object.entries(URLS)) if ((!first || FIRST.test(k)) && !(LAZY_PHONE && LAZY.test(k)) && !scene.textures.exists(k)) scene.load.image(k, u);
}

/**
 * Telefoni e tablet: le foto più pesanti (caricamenti, missioni, intro: ~320 MB decodificate) non si caricano tutte insieme ma
 * solo quando servono. Prima Safari su iPhone ricaricava la pagina da solo ogni 10–20 s (664 MB di immagini nella memoria
 * grafica; PostHog, 9 dicembre 2026: il 12% dei giocatori iPhone, "it keeps kicking me out"). load-nave resta: è la riserva.
 */
export const LAZY_PHONE = TOUCH && !isDesktop();
export { LAZY };

/** Carica le foto mancanti di `keys` (solo quelle che esistono); `done` quando sono arrivate. Ritorna false se c'erano già. */
export function ensureImages(scene: Phaser.Scene, keys: string[], done: () => void): boolean {
  const miss = [...new Set(keys)].filter((k) => URLS[k] && !scene.textures.exists(k));
  if (!miss.length) return false;
  for (const k of miss) scene.load.image(k, URLS[k]);
  scene.load.once('complete', done);
  scene.load.start();
  return true;
}

/** Mette in coda una foto sola (nel preload di una scena). */
export function preloadKey(scene: Phaser.Scene, key: string) {
  if (URLS[key] && !scene.textures.exists(key)) scene.load.image(key, URLS[key]);
}

/** Solo le foto dell'intro (si apre dal tasto nel Training). */
export function preloadIntro(scene: Phaser.Scene) {
  for (const [k, u] of Object.entries(URLS)) if (k.startsWith('intro-') && !scene.textures.exists(k)) scene.load.image(k, u);
}

/**
 * Immagine che riempie il riquadro (x, y, w, h) tagliando quello che avanza, come `object-fit: cover`.
 * fy = punto verticale da tenere (0 alto, 0.5 centro, 1 basso).
 */
export function coverImage(scene: Phaser.Scene, key: string, x: number, y: number, w: number, h: number, fy = 0.5): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key).setOrigin(0);
  const iw = img.width, ih = img.height;
  const s = Math.max(w / iw, h / ih);
  const cw = w / s, ch = h / s, cx = (iw - cw) / 2, cy = (ih - ch) * fy;
  return img.setScale(s).setCrop(cx, cy, cw, ch).setPosition(x - cx * s, y - cy * s);
}

/** Velo per leggere il testo sopra un'immagine: sfuma dal trasparente al colore `c` verso il basso (o verso l'alto). */
export function fade(scene: Phaser.Scene, x: number, y: number, w: number, h: number, c: number, from = 0, to = 1, dir: 'v' | 'h' = 'v'): Phaser.GameObjects.Graphics {
  const [tl, tr, bl, br] = dir === 'v' ? [from, from, to, to] : [from, to, from, to]; // verticale: dall'alto in basso; orizzontale: da sinistra
  return scene.add.graphics().fillGradientStyle(c, c, c, c, tl, tr, bl, br).fillRect(x, y, w, h);
}

/**
 * Foto che si muove piano (avvicinamento lentissimo della home, dell'intro e del caricamento) senza tremare (Nico, 1 dicembre
 * 2026: "a volte le immagini tremano"). La camera dell'interfaccia arrotonda le posizioni al pixel (testi nitidi): con la foto
 * che si ingrandisce di frazioni di pixel a ogni fotogramma l'arrotondamento la faceva saltare di un pixel avanti e indietro.
 * Solo per questa immagine l'arrotondamento si spegne mentre si disegna.
 */
export function smoothMotion<T extends Phaser.GameObjects.Image>(img: T): T {
  type Draw = (r: unknown, src: unknown, cam: Phaser.Cameras.Scene2D.Camera, parent: unknown) => void;
  const o = img as unknown as { renderWebGL?: Draw }, draw = o.renderWebGL;
  if (!draw) return img; // disegno su canvas: niente da fare
  o.renderWebGL = function (this: T, r, src, cam, parent) {
    const round = cam.roundPixels;
    cam.roundPixels = false;
    draw.call(this, r, src, cam, parent);
    cam.roundPixels = round;
  };
  return img;
}
