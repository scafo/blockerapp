// Carta a puntini (Nico, 28 novembre 2026: "i puntini devono avere la stessa proporzione a ogni zoom e stare fermi sulla
// mappa"). Le forme vere delle province sono disegnate una volta in immagini: ogni pixel è un puntino e non è un colore ma un
// numero (quale provincia, che tono di terreno o di mare). CellPipeline colora ogni puntino sulla scheda grafica: terreno,
// mare, territorio, confini, fronte, assedi. Poi (Nico, 28 novembre 2026: "la risoluzione deve essere la stessa da vicino e da
// lontano, alta risoluzione sotto e un filtro uguale per tutti"): le immagini sono a più densità, ognuna il doppio della
// prima, e a ogni zoom si vede quella con pixel di circa BALANCE.camera.dotPx punti; fra due vicine una dissolvenza. I territori sono due tabelline (provincia → colore, colore → confine e regole): cambiare padrone
// a una provincia costa un pixel, non un riquadro da ridipingere.
//
// Base: terra libera nei toni del rilievo, mare in tre colori dai fondali veri (Natural Earth: piattaforma < 200 m, scarpata,
// oceano > 3000 m), sfumati da lontano.
import Phaser from 'phaser';
import type { MapShapes } from '../map/provinceShapes';
import { WORLD_H, WORLD_W } from '../map/hexGrid';
import { bathyOf } from '../map/worldAsset';
import { TERM_FONT, type TermFrame } from './TerminalMap';
import { UI, TOUCH } from '../ui/screen';
import { MAP_LIGHT, mapSkin, type MapSkin } from './mapTheme';
import { BALANCE } from '../config/balance';
import { CellPipeline, type CellImage } from './CellPipeline';
import { ELEV, MARGIN, TILE, buildTileBuf, raster, type TileCtx } from './tileRaster';
import TileWorker from './tileWorker?worker&inline';

// densità delle immagini (pixel per pixel-mondo), ognuna il doppio della prima: a ogni zoom si usa quella che dà pixel di
// circa BALANCE.camera.dotPx punti sullo schermo, e fra due vicine una dissolvenza. Le più fitte si preparano a riquadri,
// solo dove si guarda
// (Nico, 28 novembre 2026: "fai che i livelli si renderizzino più veloci, magari più livelli"): un livello ogni √2 invece che
// ogni 2, così passando dall'uno all'altro le forme cambiano pochissimo; i riquadri li preparano dei thread a parte
const LEVELS = [0.375, 0.53, 0.75, 1.06, 1.5, 2.12, 3, 4.24, 6, 8.5, 12, 17, 24, 34, 48].map((d) => ({ d }));
const KEEP = 3; // livelli meno fitti che non si buttano mai (pochi riquadri)
const SPARSE_MAX = 24; // riquadri tenuti in memoria in ogni livello (i più lontani si buttano)

export { ELEV };
// carta chiara (Nico, 28 novembre 2026: "acqua blu e mappa beige"): terra beige che scurisce salendo, mare blu che scurisce al
// largo. Quella scura resta dal pannello debug (mapTheme)
// (Nico, 28 novembre 2026: "il marrone scuro delle montagne non gasa", "i colori di terra e mare devono cambiare", poi
// "migliora la palette beige"): carta pergamena calda e pulita, salti di tono regolari; pianura crema, colline sabbia e
// cachi, montagne verso un grigio pietra caldo (niente verdino né marrone fangoso)
// (Nico, 28 novembre 2026: "il beige di base spacca, quello delle montagne e delle colline un po' meno: una gradazione più
// leggera e più piacevole") la pianura resta, colline e montagne salgono piano verso un grigio sabbia chiaro
let LAND_SHADES = MAP_LIGHT ? ['#f3ecd8', '#efe7d1', '#eae1c9', '#e4dbc2', '#ded5bc', '#d8d0b7', '#d1cab3']
  : ['#1b2331', '#1f283a', '#253046', '#2c3953', '#354463', '#405176', '#4d6089'];
// mare (Nico: "tre colori, contrasto decente, profondità reale, sfumato come il terreno")
// mare chiaro: azzurro acciaio, meno saturo, più scuro al largo
let SEA_SHADES = MAP_LIGHT ? ['#a9cbdc', '#8cb3cb', '#7099b7'] : ['#d0d8e1', '#b5c0cc', '#9aa7b7'];
/** Colore #rrggbb più scuro (linee tra province dentro un territorio). */
function darken(c: string, k = 0.6): string {
  if (c.length !== 7) return c;
  const ch = (i: number) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0');
  return `#${ch(1)}${ch(3)}${ch(5)}`;
}
let PROV_LINE = MAP_LIGHT ? '#a99a7c' : '#3a4352'; // linee tenui tra province della terra libera (solo da vicino)
const FORT = '#f2f2f2';
// fessure neutre (Nico, 28 novembre 2026: "la griglia sembra rossa, avvicinandoti il gioco diventa più rosso"): prima marroni
// a metà opacità tingevano tutta la carta; ora un velo nero leggero che scurisce senza cambiare il colore
let GAP = MAP_LIGHT ? 0x000000 : 0x05070a; // tra un puntino e l'altro
let GAP_A = MAP_LIGHT ? 0.2 : 0.86;
let VECTOR: NonNullable<MapSkin['vector']> | null = null;
const BASE = { land: LAND_SHADES, sea: SEA_SHADES, provLine: PROV_LINE, gap: GAP, gapA: GAP_A };
/** Skin della mappa scelta nel Mercato (mapTheme): a ogni partita nuova, prima di disegnare la carta. */
function applySkin() {
  const k = mapSkin() ?? BASE;
  LAND_SHADES = k.land; SEA_SHADES = k.sea; PROV_LINE = k.provLine; GAP = k.gap; GAP_A = k.gapA;
  VECTOR = (k as MapSkin).vector ?? null;
}

interface Level {
  d: number; W: number; H: number; tx: number; ty: number; // densità (pixel per pixel-mondo), misure, riquadri
  built: Set<number>;
  ready: boolean; // tutta pronta (solo la prima, da lontano)
  base: Phaser.GameObjects.Image[];
}

/** Pixel della base: provincia + 1 nei primi due byte (0 = mare), tono nel terzo. */

const rgb = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgb01 = (c: string) => rgb(c).map((v) => v / 255);

export class WorldMap {
  private levels: Level[] = [];
  private cur = -1;
  private tileQueue: [number, number][] = []; // livello, riquadro
  private terrain: ArrayLike<number> = [];
  private pipe: CellPipeline | null = null;
  private gaps: Phaser.GameObjects.TileSprite;
  private gaps2: Phaser.GameObjects.TileSprite;
  private railGfx: Phaser.GameObjects.Graphics;
  private railKey = '';
  // tabelline per i puntini: provincia (3 blocchi: colore e regole, assedio, linea dell'assedio) e tavolozza
  private provData = new Uint8Array(0);
  private provTex: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null = null;
  private provRows = 1;
  private palData = new Uint8Array(1024 * 8 * 4);
  private palTex: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null = null;
  private provDirty = true;
  private palDirty = true;
  // stato dei territori (dall'ultimo frame)
  private pal: string[] = [];
  private palIdx = new Map<string, number>();
  private provCol = new Int16Array(0); // indice nella tavolozza (−1 = terra libera)
  private sieging = new Set<number>();
  private cfgKey = '';
  private frontA = [0, 0, 0];
  private frontB = rgb01('#f2f2f2');
  private ownLines = false;
  private provLines = false;
  private rails: { pts: ArrayLike<number>; color: string; dash?: boolean }[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private labelKey = '';
  private labelZoom = -1;
  private labelData: TermFrame['labels'] = [];
  private labelCache = new Map<string, Phaser.GameObjects.Text>();

  constructor(private scene: Phaser.Scene, private shapes: MapShapes, private depth: number) {
    applySkin();
    const tm = scene.textures;
    // trama dei puntini: 3 × 3 texel, puntino 2 × 2 in alto a sinistra, il resto fessura (un po' trasparente)
    if (tm.exists('wm-gap')) tm.remove('wm-gap');
    {
      const c = tm.createCanvas('wm-gap', 3, 3)!, ctx = c.getContext();
      ctx.fillStyle = `rgba(${(GAP >> 16) & 255},${(GAP >> 8) & 255},${GAP & 255},${GAP_A})`;
      ctx.fillRect(0, 0, 3, 3);
      ctx.clearRect(0, 0, 2, 2);
      c.refresh();
      c.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    const r = scene.renderer;
    if (r instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!r.pipelines.has('MapCells')) r.pipelines.add('MapCells', new CellPipeline(scene.game));
      this.pipe = r.pipelines.get('MapCells') as CellPipeline;
    }
    // fessure fra i puntini: una trama fissa alla carta, un motivo per puntino
    this.gaps = scene.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'wm-gap').setOrigin(0).setDepth(depth + 0.02);
    this.gaps2 = scene.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'wm-gap').setOrigin(0).setDepth(depth + 0.0201).setVisible(false);
    this.railGfx = scene.add.graphics().setDepth(depth + 0.016);
    // tavolozza, riga 5: toni della base
    [...LAND_SHADES, '#000000', ...SEA_SHADES].forEach((c, i) => this.palSet(i, 5, rgb(c), 255));
  }

  /** Puntini per pixel-mondo dell'immagine in vista: chi disegna sulla carta accende queste celle (GridPen). */
  get dotDensity(): number {
    return 1 / this.pitch;
  }

  /** Profondità per i segni nella griglia: sopra i territori, sotto la trama delle fessure (così sembrano puntini della carta). */
  get gridDepth(): number {
    return this.depth + 0.018;
  }

  private palSet(i: number, row: number, c: number[], a: number) {
    const o = (row * 1024 + i) * 4;
    this.palData[o] = c[0]; this.palData[o + 1] = c[1]; this.palData[o + 2] = c[2]; this.palData[o + 3] = a;
    this.palDirty = true;
  }

  /** Nazione vera di ogni provincia (−1 nessuna): il Radar Terminal ne accende i confini. Nel quarto byte della prima riga. */
  setCountries(c: ArrayLike<number>) {
    for (let p = 0; p < c.length && p * 4 + 3 < this.provData.length; p++) this.provData[p * 4 + 3] = c[p] < 0 ? 0 : (c[p] % 254) + 1;
    this.provDirty = true;
  }

  /** Terreno di ogni provincia (0 pianura, 1 colline, 2 montagne, 3 deserto). Prepara la carta da lontano subito. */
  setTerrain(t: ArrayLike<number>) {
    this.terrain = t;
    const n = this.shapes.provinces.length;
    this.provCol = new Int16Array(n).fill(-1);
    this.provRows = Math.max(1, Math.ceil(n / 256));
    this.provData = new Uint8Array(256 * this.provRows * 3 * 4);
    for (let p = 0; p < n; p++) this.provData[p * 4 + 3] = 255;
    this.provDirty = true;
    this.sieging.clear();
    for (const L of this.levels) this.destroyLevel(L);
    this.levels = LEVELS.map((s) => this.makeLevel(s.d));
    this.gen++;
    this.inflight.clear();
    this.ctx = this.makeCtx();
    // i thread che preparano i riquadri: ricevono una volta forme, terreno, rilievo e fondali
    if (!this.workers.length && typeof Worker !== 'undefined') {
      // più thread (Nico, 7 dicembre 2026: "la velocità con cui si genera la mappa"): fino a 5, uno resta al gioco
      const k = Math.max(1, Math.min(5, (navigator.hardwareConcurrency || 4) - 1));
      for (let i = 0; i < k; i++) {
        const w = new TileWorker();
        w.onmessage = (e: MessageEvent) => this.onTile(e.data as { id: number; gen: number; buf: Uint32Array; w: number; h: number });
        this.workers.push(w);
      }
    }
    for (const w of this.workers) w.postMessage({ t: 'init', ctx: this.ctx });
    // la carta da lontano subito (piccola), qui
    const L0 = this.levels[0];
    for (let ty = 0; ty < L0.ty; ty++) for (let tx = 0; tx < L0.tx; tx++) this.addTile(L0, ty * L0.tx + tx, buildTileBuf(this.ctx, L0.d, tx, ty, true));
    L0.ready = true;
  }

  /**
   * Forme, terreno, rilievo sfumato e fondali sfumati, per preparare i riquadri (anche nei thread). Il rilievo si sfuma una
   * volta sola alla densità più bassa e si legge con l'interpolazione: uguale a ogni densità.
   */
  private makeCtx(): TileCtx {
    const P = this.shapes.provinces, n = P.length;
    const rings = P.map((sh) => (sh?.parts ?? []).map((p) => Float32Array.from(p.outer)));
    const box = new Float32Array(n * 4);
    P.forEach((sh, i) => box.set(sh?.parts.length ? [sh.x0, sh.y0, sh.x1, sh.y1] : [1e9, 1e9, -1e9, -1e9], i * 4));
    const terrain = Uint8Array.from(this.terrain);
    // rilievo: province alla densità più bassa, il terreno di ognuna, sfumato (~4 pixel-mondo)
    const d = LEVELS[0].d, W = Math.ceil(WORLD_W * d), H = Math.ceil(WORLD_H * d);
    const land = new Float32Array(W * H), wt = new Float32Array(W * H), tmp = new Float32Array(W * H);
    for (let id = 0; id < n; id++) {
      const e = ELEV[Math.min(3, Math.max(0, terrain[id] ?? 0))];
      raster(rings[id], box[id * 4 + 1], box[id * 4 + 3], d, W, H, (Y, xa, xb) => { land.fill(e, Y * W + xa, Y * W + xb + 1); wt.fill(1, Y * W + xa, Y * W + xb + 1); });
    }
    // carte regionali (Europa, America): più spazio per provincia, il rilievo si sparge di più (Nico: "è tagliato, sembra
    // ripreso da quella mondiale"); la carta del mondo resta com'era
    const regional = BALANCE.map.lonMax - BALANCE.map.lonMin < 300;
    const rad = Math.max(1, Math.round((regional ? 11 : 4) * d));
    for (const a of [land, wt]) { blurNow(a, tmp, W, H, rad, true); blurNow(tmp, a, W, H, rad, false); }
    for (let k = 0; k < land.length; k++) land[k] = wt[k] > 0 ? land[k] / wt[k] : 0;
    // fondali: sfumati una volta (~6 pixel-mondo)
    const { w: sw, h: sh, cls } = bathyOf();
    const sea = Float32Array.from(cls), one = new Float32Array(sw * sh).fill(1), t2 = new Float32Array(sw * sh);
    const sr = Math.max(1, Math.round(6 / (WORLD_W / sw)));
    for (const a of [sea, one]) { blurNow(a, t2, sw, sh, sr, true); blurNow(t2, a, sw, sh, sr, false); }
    for (let i = 0; i < sea.length; i++) sea[i] /= one[i];
    return { rings, box, terrain, NL: LAND_SHADES.length - 1, worldW: WORLD_W, worldH: WORLD_H, land, landW: W, landH: H, landD: d, sea, seaW: sw, seaH: sh };
  }

  private makeLevel(d: number): Level {
    const W = Math.ceil(WORLD_W * d), H = Math.ceil(WORLD_H * d);
    return { d, W, H, tx: Math.ceil(W / TILE), ty: Math.ceil(H / TILE), built: new Set(), ready: false, base: [] };
  }

  private destroyLevel(L: Level) {
    for (const o of L.base) { if (!o) continue; const k = o.texture.key; o.destroy(); if (this.scene.textures.exists(k)) this.scene.textures.remove(k); }
    L.base = []; L.built.clear();
  }

  /**
   * A ogni fotogramma: manda ai thread i riquadri che servono (al più 2 in corso per thread). Senza thread (prove fuori dal
   * browser) li prepara qui, uno per volta.
   */
  work(_budgetMs: number) {
    const cap = this.workers.length * 3; // tre riquadri in coda per thread: nessuno resta fermo ad aspettare il prossimo
    while (this.tileQueue.length && this.inflight.size < Math.max(1, cap)) {
      const [li, ti] = this.tileQueue.shift()!, L = this.levels[li], key = li * 1e6 + ti;
      if (!L || L.built.has(ti) || this.inflight.has(key)) continue;
      const tx = ti % L.tx, ty = Math.floor(ti / L.tx), relief = L.d < 6;
      if (!this.workers.length) { this.addTile(L, ti, buildTileBuf(this.ctx!, L.d, tx, ty, relief)); return; }
      this.inflight.set(key, { li, ti });
      this.workers[this.nextWorker++ % this.workers.length].postMessage({ t: 'job', id: key, gen: this.gen, d: L.d, tx, ty, relief });
    }
  }
  private workers: Worker[] = [];
  private nextWorker = 0;
  private inflight = new Map<number, { li: number; ti: number }>();
  private gen = 0;
  private ctx: TileCtx | null = null;
  private want = -1; // immagine fitta in vista
  private covered = false; // l'immagine fitta copre tutta la vista: le altre spente
  /** Zoom a cui la camera sta andando (rotella), null se ferma: RunScene. */
  aheadZoom: number | null = null;
  /** Punto del mondo che resta fermo durante lo zoom (sotto il mouse): la vista d'arrivo gli sta attorno. */
  aheadAt: { x: number; y: number } | null = null;
  private coveredWant = -1;

  private onTile(m: { id: number; gen: number; buf: Uint32Array; w: number; h: number }) {
    const job = this.inflight.get(m.id);
    this.inflight.delete(m.id);
    if (!job || m.gen !== this.gen) return; // carta cambiata intanto
    if (!this.scene.cameras?.main) return; // partita già chiusa: il riquadro arriva tardi dal worker (Sentry, 7 dicembre 2026)
    const L = this.levels[job.li];
    if (!L || L.built.has(job.ti)) return;
    this.addTile(L, job.ti, m);
  }

  private addTile(L: Level, ti: number, t: { buf: Uint32Array; w: number; h: number }) {
    const li = this.levels.indexOf(L), tx = ti % L.tx, ty = Math.floor(ti / L.tx);
    L.base[ti] = this.baseImage(L, tx, ty, t.w, t.h, t.buf, li * 0.001, li === this.want || li === this.cur || li === 0);
    L.built.add(ti);
    if (li > 0) this.evict(L);
  }

  /**
   * Immagine della base da un buffer di numeri (provincia e tono) di (w + 2·MARGIN) × (h + 2·MARGIN): si vede solo il riquadro,
   * il margine serve ai puntini del bordo per guardare i vicini.
   */
  private baseImage(L: Level, tx: number, ty: number, w: number, h: number, buf: Uint32Array, depth: number, vis: boolean) {
    const tm = this.scene.textures, key = `wm-b${L.d}-${tx}-${ty}`, m = MARGIN, W2 = w + 2 * m, H2 = h + 2 * m;
    if (tm.exists(key)) tm.remove(key);
    const r = this.scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer, gl = r.gl;
    const gt = r.createTexture2D(0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, new Uint8Array(buf.buffer) as unknown as ImageData, W2, H2, false, false, false);
    tm.addGLTexture(key, gt);
    (gt as unknown as { pixels: unknown }).pixels = null; // Phaser teneva una copia del buffer (1 MB a riquadro) per ricaricarlo
    const x0 = tx * TILE - m, y0 = ty * TILE - m;
    const img = this.scene.add.image(x0 / L.d, y0 / L.d, key).setOrigin(0).setScale(1 / L.d).setCrop(m, m, w, h).setDepth(this.depth + depth).setVisible(vis);
    img.setData('cell', { w: W2, h: H2, ox: x0, oy: y0, d: L.d } satisfies CellImage);
    if (this.pipe) img.setPipeline(this.pipe);
    return img;
  }

  /** Livello fitto: troppi riquadri in memoria → via i più lontani dalla vista. */
  private evict(L: Level) {
    if (L.built.size <= SPARSE_MAX) return;
    const cam = this.scene.cameras.main, cx = cam.midPoint.x * L.d / TILE, cy = cam.midPoint.y * L.d / TILE;
    const far = [...L.built].sort((a, b) => Math.hypot((b % L.tx) - cx, Math.floor(b / L.tx) - cy) - Math.hypot((a % L.tx) - cx, Math.floor(a / L.tx) - cy));
    for (const ti of far.slice(0, L.built.size - SPARSE_MAX)) {
      const o = L.base[ti], k = o.texture.key;
      o.destroy();
      if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
      delete L.base[ti];
      L.built.delete(ti);
    }
  }

  /**
   * Territori dal frame (tutte le province: colore o null, muro, righe della vista terreno, confini e fronte). Scrive solo
   * le tabelline: provincia → colore e colore → confine, costa, linee, gruppo, regole.
   */
  render(frame: TermFrame): boolean {
    const F = frame.front;
    const cfg = JSON.stringify([frame.edges ?? null, frame.coasts ?? null, F ?? null, frame.same ?? null, frame.ownLines ?? false, frame.provLines ?? false, frame.provLineK ?? 0, frame.borders.map((b) => [b.color, b.dash, Array.from(b.pts)])]);
    let added = false;
    for (const pr of frame.provinces) if (pr.color && !this.palIdx.has(pr.color) && this.pal.length < 1024) { this.palIdx.set(pr.color, this.pal.length); this.pal.push(pr.color); added = true; }
    if (cfg !== this.cfgKey || added) {
      this.cfgKey = cfg;
      const one = frame.same?.length ? this.pal.findIndex((c) => frame.same!.includes(c)) : -1;
      const near = (c: string) => { if (!F || c.length !== 7) return false; const a = rgb(c), b = rgb(F.color); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 80; };
      this.pal.forEach((c, i) => {
        const e = frame.edges?.[c], co = frame.coasts?.[c];
        this.palSet(i, 0, rgb(c), 255);
        this.palSet(i, 1, e ? rgb(e) : [0, 0, 0], e ? 255 : 0);
        this.palSet(i, 2, co ? rgb(co) : [0, 0, 0], co ? 255 : 0);
        this.palSet(i, 3, rgb(darken(c, frame.provLineK ?? 0.6)), 255);
        const g = one >= 0 && frame.same!.includes(c) ? one : i;
        const flags = (F?.own.includes(c) ? 1 : 0) | (F?.war.includes(c) ? 2 : 0) | (near(c) ? 4 : 0);
        this.palSet(i, 4, [g & 255, g >> 8, flags], 255);
      });
      this.frontA = F ? rgb01(F.color) : [0, 0, 0];
      this.ownLines = !!frame.ownLines;
      this.provLines = !!frame.provLines;
      this.rails = frame.borders; // tutte le linee del frame (catena dei depositi, confini in COSTRUISCI)
      this.railKey = '';
    }
    // province cambiate: colore e regole (muro, righe) nel primo blocco
    for (const pr of frame.provinces) {
      const c = pr.color ? this.palIdx.get(pr.color) ?? -1 : -1, p = pr.id, o = p * 4;
      const flags = (pr.fort ? 1 : 0) | ((pr.stripe ?? 0) << 1);
      if (this.provCol[p] === c && this.provData[o + 2] === flags) continue;
      this.provCol[p] = c;
      this.provData[o] = (c + 1) & 255; this.provData[o + 1] = (c + 1) >> 8; this.provData[o + 2] = flags;
      this.provDirty = true;
    }
    this.labelData = frame.labels;
    return true;
  }

  /** Assedi in corso: provincia, colore di chi attacca (0xrrggbb), avanzamento 0–1. Quelli non elencati finiscono. */
  setSieges(list: { p: number; color: number; t: number }[]) {
    const now = new Set<number>(), B1 = 256 * this.provRows * 4, B2 = 2 * B1;
    for (const { p, color, t } of list) {
      const sh = this.shapes.provinces[p];
      if (!sh || p >= this.provCol.length) continue;
      now.add(p);
      // assedio: dal basso, fino alla quota `cut` del mondo
      const cut = sh.y1 - (sh.y1 - sh.y0) * Math.min(1, Math.max(0, t)), v = Math.round(Math.max(0, Math.min(1, cut / WORLD_H)) * 65535);
      const o = p * 4, D = this.provData;
      if (D[B1 + o + 3] !== 255 || D[B1 + o] !== (color >> 16) || D[B1 + o + 1] !== ((color >> 8) & 255) || D[B1 + o + 2] !== (color & 255) || D[B2 + o] !== (v & 255) || D[B2 + o + 1] !== (v >> 8)) {
        D[B1 + o] = color >> 16; D[B1 + o + 1] = (color >> 8) & 255; D[B1 + o + 2] = color & 255; D[B1 + o + 3] = 255;
        D[B2 + o] = v & 255; D[B2 + o + 1] = v >> 8; D[B2 + o + 3] = 255;
        this.provDirty = true;
      }
    }
    for (const p of this.sieging) if (!now.has(p)) { this.provData[B1 + p * 4 + 3] = 0; this.provDirty = true; }
    this.sieging = now;
  }

  /**
   * Evidenziazioni del fotogramma (selezione, mete, regioni, lampi): le colora il disegno dei puntini dentro la provincia
   * stessa, con un bordo dove finiscono (`rim`). Si raccolgono durante il fotogramma e si scrivono in align.
   */
  highlight(p: number, color: number, alpha: number, rim = true) {
    if (p < 0 || p >= this.provCol.length) return;
    this.hlNext.set(p, `${color}|${Math.round(Math.max(0, Math.min(1, alpha)) * 255)}|${rim ? 1 : 0}`);
  }
  private hlNext = new Map<number, string>();
  private hlNow = new Map<number, number>(); // provincia → codice scritto nella tabellina
  private hlKey = '';

  private flushHighlights() {
    const codes = new Map<string, number>(), B2 = 2 * 256 * this.provRows * 4;
    for (const k of this.hlNext.values()) if (!codes.has(k) && codes.size < 255) codes.set(k, codes.size + 1);
    const key = [...codes.keys()].join();
    if (key !== this.hlKey) {
      this.hlKey = key;
      for (const [k, c] of codes) { const [col, a, rim] = k.split('|').map(Number); this.palSet(c, 6, [(col >> 16) & 255, (col >> 8) & 255, col & 255], a); this.palSet(c, 7, [rim ? 255 : 0, 0, 0], 255); }
    }
    for (const [p, c] of this.hlNow) if (!this.hlNext.has(p)) { this.provData[B2 + p * 4 + 2] = 0; this.hlNow.delete(p); this.provDirty = true; void c; }
    for (const [p, k] of this.hlNext) {
      const c = codes.get(k) ?? 0;
      if (this.hlNow.get(p) !== c) { this.provData[B2 + p * 4 + 2] = c; this.hlNow.set(p, c); this.provDirty = true; }
    }
    this.hlNext.clear();
  }

  /** Carica sulla scheda grafica le tabelline cambiate (poche migliaia di pixel). */
  private upload() {
    const r = this.scene.renderer;
    if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
    const gl = r.gl;
    const put = (tex: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null, data: Uint8Array, w: number, h: number) => {
      if (!tex) return r.createTexture2D(0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, data as unknown as ImageData, w, h, false, false, false);
      gl.activeTexture(gl.TEXTURE0);
      const cur = gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.bindTexture(gl.TEXTURE_2D, tex.webGLTexture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.bindTexture(gl.TEXTURE_2D, cur);
      return tex;
    };
    if (this.provDirty || !this.provTex || this.provTex.height !== this.provRows * 3) {
      if (this.provTex && this.provTex.height !== this.provRows * 3) { r.deleteTexture(this.provTex); this.provTex = null; }
      this.provTex = put(this.provTex, this.provData, 256, this.provRows * 3);
      this.provDirty = false;
    }
    if (this.palDirty || !this.palTex) { this.palTex = put(this.palTex, this.palData, 1024, 8); this.palDirty = false; }
  }

  /** Linee del frame (catena dei depositi, confini in COSTRUISCI): un puntino di spessore, piene o tratteggiate. */
  private drawRails() {
    const g = 1 / this.dotDensity, key = `${g}`;
    if (key === this.railKey) return;
    this.railKey = key;
    const gfx = this.railGfx.clear();
    for (const r of this.rails) {
      const c = Phaser.Display.Color.HexStringToColor(r.color).color, pts = r.pts;
      gfx.lineStyle(g, c, 1);
      for (let j = 2; j < pts.length; j += 2) {
        const ax = pts[j - 2], ay = pts[j - 1], bx = pts[j], by = pts[j + 1], len = Math.hypot(bx - ax, by - ay);
        if (!r.dash) { gfx.lineBetween(ax, ay, bx, by); continue; }
        // tratteggio: 3 puntini sì, 3 no
        for (let s = 0; s < len; s += 6 * g) {
          const e = Math.min(len, s + 3 * g);
          gfx.lineBetween(ax + ((bx - ax) * s) / len, ay + ((by - ay) * s) / len, ax + ((bx - ax) * e) / len, ay + ((by - ay) * e) / len);
        }
      }
    }
  }

  /**
   * A ogni fotogramma: passo dei puntini, immagine abbastanza fitta, trama delle fessure, tabelline, nomi. Un filtro solo
   * (Nico, 28 novembre 2026): i puntini sono sempre P pixel dello schermo (dotPx punti arrotondati a pixel interi) e attaccati
   * alla carta; zoomando cambia solo quanti pixel-mondo copre un puntino. L'immagine sotto si sceglie per la precisione delle
   * forme (almeno 2 pixel per puntino): cambiarla non cambia i puntini.
   */
  align() {
    const cam = this.scene.cameras.main, v = cam.worldView, z = cam.zoom;
    // passo della griglia (Nico, 28 novembre 2026: "trema tutto lo schermo a ingrandire, cambia continuamente la posizione
    // ai pixel"): mentre si zooma i puntini restano attaccati alla carta e crescono o calano con lei (niente tremolio); se
    // diventano il doppio o la metà, si uniscono o si dividono a quattro a quattro (griglie annidate, nessuno scorre). A zoom
    // fermo tornano alla grandezza giusta (P pixel) con una dissolvenza breve
    // da lontanissimo pixel un po' più piccoli (Nico, 28 novembre 2026: "il livello più lontano un po' più pixelato, con più
    // risoluzione"): 0,8 volte sotto zoom 3, pieni da zoom 6
    const zc = z / UI(), far = zc <= 3 ? 0.8 : zc >= 6 ? 1 : 0.8 + 0.2 * (zc - 3) / 3;
    // col dito puntini più fini (Nico, 7 dicembre 2026: sul telefono "sembra tutto più vecchio, i pixel")
    // più pixelata e pulita su ogni schermo (Nico, 7 dicembre 2026: "su schermo grande l'effetto è solo un po' sporco"): puntini
    // più grandi, sempre della stessa misura (niente puntini più piccoli da lontano), anche sul telefono
    void far; void TOUCH;
    const P = Math.max(3, Math.round(BALANCE.camera.dotPx * 1.34 * UI())), target = P / z;
    const moving = Math.abs(z - this.lastZ) > 1e-9;
    if (moving) this.lastZ = z;
    // (Nico, 10 dicembre 2026: "zoomo e ci mette comunque abbastanza a cambiare la grafica"; misurato: i riquadri arrivavano in
    // meno di 100 ms, ma i puntini cambiavano passo solo 50 ms dopo lo zoom più 60 ms di attesa, e durante lo zoom crescevano
    // fino al doppio prima di scattare): mentre si zooma il passo segue a scatti piccoli (al più ±25%), a zoom fermo diventa
    // subito quello giusto
    if (!(this.pitchA > 0) || !moving || this.pitchA * z > 1.25 * P || this.pitchA * z < P / 1.25) this.pitchA = target;
    this.pitchB = 0; this.mixAB = 0;
    const pitch = this.pitchA;
    this.pitch = pitch;
    // immagine giusta per lo zoom di arrivo, non per la griglia di prima: i riquadri si preparano mentre si zooma (prima solo a
    // zoom fermo e a dissolvenza finita, e per un attimo si vedeva la carta meno fitta)
    let want = LEVELS.findIndex((l) => l.d >= 2 / Math.min(this.pitchA, this.pitchB || this.pitchA, target) - 1e-6);
    if (want < 0) want = LEVELS.length - 1;
    // in vista: la carta da lontano (sempre pronta, sotto tutto), e le due immagini prima di quella giusta: dove i riquadri
    // giusti non sono ancora pronti si vede la più precisa già fatta (come le carte a riquadri dei giochi e delle mappe web:
    // il livello vecchio resta finché il nuovo non c'è)
    if (want !== this.want) {
      this.want = want; this.cur = want;
      // memoria (28 novembre 2026: spostandosi per la carta cresceva di centinaia di MB): si tengono solo le immagini
      // vicine a quella in vista, le altre si rifanno se si torna lì (i thread sono veloci)
      // le immagini meno fitte (fino a KEEP) restano sempre: costano poco e zoomando indietro la carta non torna sgranata mentre
      // si rifanno (Nico, 10 dicembre 2026: "zoom out e in, grafica sgranata")
      this.levels.forEach((L, i) => { if (i > KEEP && (i < want - 2 || i > want + 2) && L.built.size) this.destroyLevel(L); });
      this.levels.forEach((L, i) => { const on = i === 0 || (i <= want && i >= want - 2); for (const o of L.base) if (o && o.visible !== on) o.setVisible(on); });
    }
    // riquadri da preparare, dal centro: prima quelli giusti, poi i più fitti (se si zooma dentro sono già pronti), poi un
    // anello attorno alla vista, poi i meno fitti
    const need: [number, number][] = [];
    const add = (li: number, ring: number, r: { x: number; y: number; right: number; bottom: number; width: number; height: number; centerX: number; centerY: number } = v) => {
      const W = this.levels[li];
      if (!W || li === 0) return;
      const d = W.d, mx = (r.width * ring) / 2, my = (r.height * ring) / 2;
      const tx0 = Math.max(0, Math.floor(((r.x - mx) * d) / TILE)), ty0 = Math.max(0, Math.floor(((r.y - my) * d) / TILE));
      const tx1 = Math.min(W.tx - 1, Math.floor(((r.right + mx) * d) / TILE)), ty1 = Math.min(W.ty - 1, Math.floor(((r.bottom + my) * d) / TILE));
      const cx = (r.centerX * d) / TILE, cy = (r.centerY * d) / TILE, part: number[] = [];
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (!W.built.has(ty * W.tx + tx)) part.push(ty * W.tx + tx);
      part.sort((a, b) => Math.hypot((a % W.tx) + 0.5 - cx, Math.floor(a / W.tx) + 0.5 - cy) - Math.hypot((b % W.tx) + 0.5 - cx, Math.floor(b / W.tx) + 0.5 - cy));
      // mai più riquadri di quanti il livello ne tiene: se no si buttano e si rifanno di continuo (lag, Nico 10 dicembre 2026)
      for (const ti of part.slice(0, SPARSE_MAX)) need.push([li, ti]);
    };
    // zoom con la rotella in corso: i riquadri dello zoom d'arrivo si preparano subito dopo quelli in vista, così arrivando sono
    // già pronti (Nico, 10 dicembre 2026: "quando zoomi non devi aspettare un secondo")
    let ahead = -1;
    if (this.aheadZoom && Math.abs(this.aheadZoom - z) / z > 0.02) {
      ahead = LEVELS.findIndex((l) => l.d >= 2 / (P / this.aheadZoom!) - 1e-6);
      if (ahead < 0) ahead = LEVELS.length - 1;
    }
    add(want, 0);
    if (ahead >= 0 && ahead !== want) {
      // la vista d'arrivo, attorno al punto fermo dello zoom: prima i riquadri si preparavano su tutta la vista di partenza
      // (zoomando avanti, tanti e spesso nel posto sbagliato)
      const k = z / this.aheadZoom!, a = this.aheadAt ?? { x: v.centerX, y: v.centerY };
      const x = a.x - (a.x - v.x) * k, y = a.y - (a.y - v.y) * k, w = v.width * k, h = v.height * k;
      add(ahead, 0, { x, y, right: x + w, bottom: y + h, width: w, height: h, centerX: x + w / 2, centerY: y + h / 2 });
    }
    // poi i livelli vicini: uno più fitto sulla vista, quelli meno fitti anche attorno (zoomando indietro la vista si allarga)
    add(want + 1, 0); add(want, 0.5); add(want - 1, 0.5);
    this.tileQueue = need;
    // immagine giusta pronta su tutta la vista: quelle sotto non si disegnano (audit del 10 dicembre 2026: fino a 4 strati
    // interi uno sopra l'altro, ognuno col filtro dei puntini, sui PC e telefoni deboli era il costo più grosso della scheda video)
    const Wn = this.levels[want];
    let covered = want > 0 && !!Wn;
    if (covered) {
      const d = Wn.d;
      const tx0 = Math.max(0, Math.floor((v.x * d) / TILE)), ty0 = Math.max(0, Math.floor((v.y * d) / TILE));
      const tx1 = Math.min(Wn.tx - 1, Math.floor((v.right * d) / TILE)), ty1 = Math.min(Wn.ty - 1, Math.floor((v.bottom * d) / TILE));
      for (let ty = ty0; ty <= ty1 && covered; ty++) for (let tx = tx0; tx <= tx1; tx++) if (!Wn.built.has(ty * Wn.tx + tx)) { covered = false; break; }
    }
    if (covered !== this.covered || want !== this.coveredWant) {
      this.covered = covered; this.coveredWant = want;
      this.levels.forEach((L, i) => {
        const on = i === want || (!covered && (i === 0 || (i < want && i >= want - 2)));
        for (const o of L.base) if (o && o.visible !== on) o.setVisible(on);
      });
    }
    // fessure: una trama di P × P pixel (un texel = un pixel dello schermo), fessura di circa un terzo
    if (P !== this.gapP) {
      this.gapP = P;
      const tm = this.scene.textures, key = 'wm-gap';
      this.gaps2.setTexture('__DEFAULT');
      if (tm.exists(key)) tm.remove(key);
      const c = tm.createCanvas(key, P, P)!, ctx = c.getContext(), gw = Math.max(1, Math.round(P / 7)); // fessura sottile: pixel netti, niente trama sporca (7 dicembre 2026; era un terzo)
      ctx.fillStyle = `rgba(${(GAP >> 16) & 255},${(GAP >> 8) & 255},${GAP & 255},${GAP_A})`;
      ctx.fillRect(P - gw, 0, gw, P);
      ctx.fillRect(0, P - gw, P - gw, gw);
      c.refresh();
      c.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.gaps.setTexture(key);
      this.gaps2.setTexture(key);
    }
    // una trama per griglia: un texel = P-esimo del passo (a zoom fermo un pixel dello schermo)
    this.gaps.setTileScale(this.pitchA / P, this.pitchA / P).setAlpha(this.pitchB ? 1 - this.mixAB : 1);
    this.gaps2.setVisible(this.pitchB > 0);
    if (this.pitchB) this.gaps2.setTileScale(this.pitchB / P, this.pitchB / P).setAlpha(this.mixAB);
    this.flushHighlights();
    this.upload();
    this.drawRails();
    if (this.pipe) this.pipe.params = {
      rows: this.provRows, worldH: WORLD_H, pitch: this.pitchA, pitch2: this.pitchB || this.pitchA, mix: this.pitchB ? this.mixAB : 0,
      // linee fra le province (dei territori e della terra libera) solo da vicino, sfumando fra zoom 6 e 9
      flags: [this.ownLines ? 1 : 0, this.provLines && z / UI() >= 6 ? 1 : 0, z / UI() >= 6 ? 1 : 0, Math.max(0, Math.min(1, (z / UI() - 6) / 3))],
      frontA: this.frontA, frontB: this.frontB, ownLine: rgb01('#1d5a66'), fort: rgb01(FORT), baseLine: rgb01(PROV_LINE),
      skin: VECTOR ? { hatch: rgb01(VECTOR.hatch), coast: rgb01(VECTOR.coast), grid: rgb01(VECTOR.grid), step: WORLD_W / 24 } : null,
      prov: this.provTex, pal: this.palTex,
    };
    this.placeLabels(cam);
  }
  private pitch = 1;
  private gapP = 0;
  private pitchA = 0; // griglia in vista
  private pitchB = 0; // griglia verso cui si sfuma (0 = nessuna)
  private mixAB = 0;
  private lastZ = 0;

  /** Nomi (nazioni, città, mari) a misura costante sullo schermo, su fondo nero; quelli che si sovrappongono restano fuori. */
  private placeLabels(cam: Phaser.Cameras.Scene2D.Camera) {
    const data = this.labelData;
    const key = data.map((l) => l.text).join('|');
    const z = cam.zoom, u = UI();
    if (key !== this.labelKey) {
      // nomi riusati (crearli costa): si creano solo quelli nuovi, gli altri si nascondono
      this.labelKey = key;
      const used = new Set<string>();
      this.labels = [...data].sort((a, b) => a.priority - b.priority).map((l) => {
        const k = `${l.text}|${l.color}|${l.small ? 1 : 0}`;
        used.add(k);
        let t = this.labelCache.get(k);
        if (!t) {
          // Radar Terminal: nomi ciano su fondo petrolio, come la foto di riferimento
          // maiuscolo come la foto: nazioni a lettere larghe, mari senza fondino
          const tx = VECTOR ? l.text.toUpperCase() : l.text;
          t = this.scene.add.text(l.x, l.y, tx, { fontFamily: TERM_FONT, fontSize: `${l.small ? 9 : 11}px`, fontStyle: VECTOR && !l.small ? 'bold' : 'normal', color: VECTOR ? VECTOR.coast : l.color, backgroundColor: VECTOR ? (l.priority === 2 ? undefined : '#041110') : '#000000', padding: { x: 2, y: 0 }, resolution: u })
            .setOrigin(0.5).setDepth(this.depth + 0.03);
          if (VECTOR && l.priority === 0) t.setLetterSpacing(4);
          if (VECTOR && l.priority === 2) t.setAlpha(0.7);
          if (VECTOR && l.small) t.setOrigin(0.5, -0.35); // città: nome sotto il quadratino, che resta libero come nella foto
          this.labelCache.set(k, t);
        }
        return t.setPosition(l.x, l.y);
      });
      for (const [k, t] of this.labelCache) if (!used.has(k)) t.setVisible(false);
      this.labelZoom = -1;
    }
    for (const t of this.labels) t.setScale(u / z);
    if (Math.abs(z - this.labelZoom) < 1e-6) return;
    this.labelZoom = z;
    // niente sovrapposizioni (in punti sullo schermo), prima i più importanti
    const placed: [number, number, number, number][] = [];
    for (const t of this.labels) {
      const w = t.width, h = t.height, x = (t.x * z) / u, y = (t.y * z) / u;
      const box: [number, number, number, number] = [x - w / 2 - 4, y - h / 2 - 2, x + w / 2 + 4, y + h / 2 + 2];
      const free = !placed.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]);
      t.setVisible(free);
      if (free) placed.push(box);
    }
  }

  destroy() {
    for (const L of this.levels) this.destroyLevel(L);
    for (const t of this.labelCache.values()) t.destroy();
    const r = this.scene.renderer;
    if (r instanceof Phaser.Renderer.WebGL.WebGLRenderer) { if (this.provTex) r.deleteTexture(this.provTex); if (this.palTex) r.deleteTexture(this.palTex); }
    this.provTex = this.palTex = null;
    this.gaps.destroy(); this.gaps2.destroy(); this.railGfx.destroy();
    this.levels = [];
    for (const w of this.workers) w.terminate();
    this.workers = [];
  }
}

/** Media mobile separabile (a righe intere anche in verticale: memoria letta in ordine). */
/** Media mobile subito (senza pause). */
function blurNow(src: Float32Array, dst: Float32Array, w: number, h: number, rad: number, horiz: boolean) {
  const g = blur(src, dst, w, h, rad, horiz);
  while (!g.next().done) { /* subito */ }
}

function* blur(src: Float32Array, dst: Float32Array, w: number, h: number, rad: number, horiz: boolean): Generator<void, void> {
  if (horiz) {
    for (let l = 0; l < h; l++) {
      if (l % 300 === 299) yield;
      const b0 = l * w;
      let acc = 0;
      for (let i = 0; i <= rad && i < w; i++) acc += src[b0 + i];
      for (let i = 0; i < w; i++) {
        dst[b0 + i] = acc;
        const out = i - rad, inn = i + rad + 1;
        if (out >= 0) acc -= src[b0 + out];
        if (inn < w) acc += src[b0 + inn];
      }
    }
    return;
  }
  const acc = new Float32Array(w);
  for (let i = 0; i <= rad && i < h; i++) { const b0 = i * w; for (let x = 0; x < w; x++) acc[x] += src[b0 + x]; }
  for (let y = 0; y < h; y++) {
    if (y % 300 === 299) yield;
    const d0 = y * w;
    for (let x = 0; x < w; x++) dst[d0 + x] = acc[x];
    const out = y - rad, inn = y + rad + 1;
    if (out >= 0) { const o = out * w; for (let x = 0; x < w; x++) acc[x] -= src[o + x]; }
    if (inn < h) { const o = inn * w; for (let x = 0; x < w; x++) acc[x] += src[o + x]; }
  }
}
