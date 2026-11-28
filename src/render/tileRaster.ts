// Riquadri della base della carta, senza Phaser: girano anche in un thread a parte (tileWorker), così prepararli non ferma
// il gioco (Nico, 28 novembre 2026: "c'è ancora un lag leggero, fai che i livelli si renderizzino più veloci"). Ogni pixel
// è un numero: provincia + 1 nei primi due byte (0 = mare), tono di terreno o di mare nel terzo (WorldMap, CellPipeline).

export const TILE = 512;
export const MARGIN = 12; // pixel in più per lato in ogni immagine: i vicini dei puntini sul bordo (fino a 2 puntini e mezzo)
export const SEA0 = 8; // nel numero del pixel: toni 0–6 terra, 8–10 mare
export const ELEV = [0, 1.15, 2.4, 0.55]; // pianura, colline, montagne, deserto

/** Tutto quello che serve per preparare un riquadro (si manda una volta al thread). */
export interface TileCtx {
  rings: Float32Array[][]; // per provincia: gli anelli esterni delle sue parti (punti piatti, pixel-mondo)
  box: Float32Array; // per provincia: x0, y0, x1, y1
  terrain: Uint8Array;
  NL: number; // toni della terra − 1
  worldW: number; worldH: number;
  land: Float32Array; landW: number; landH: number; landD: number; // rilievo sfumato (densità landD)
  sea: Float32Array; seaW: number; seaH: number; // fondali sfumati (sulla carta intera)
}

export const enc = (p: number, shade: number) => ((255 << 24) | (shade << 16) | (((p + 1) >> 8) << 8) | ((p + 1) & 255)) >>> 0;

/** Grana a puntini fissa al mondo (non sfarfalla), la stessa a ogni densità per lo stesso punto del mondo. */
export function grain(wx: number, wy: number): number {
  let hh = (Math.floor(wx * 6) * 374761393 + Math.floor(wy * 6) * 668265263) | 0;
  hh = Math.imul(hh ^ (hh >>> 13), 1274126177);
  return (((hh ^ (hh >>> 16)) & 1023) / 1023 - 0.5) * 0.6;
}

const bilinear = (f: Float32Array, W: number, H: number, fx: number, fy: number) => {
  fx = Math.max(0, Math.min(W - 1.001, fx)); fy = Math.max(0, Math.min(H - 1.001, fy));
  const ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy, k = iy * W + ix;
  return (f[k] * (1 - ax) + f[k + 1] * ax) * (1 - ay) + (f[k + W] * (1 - ax) + f[k + W + 1] * ax) * ay;
};

/** Tono della terra nel punto del mondo dal rilievo sfumato (con la grana). */
export function landAt(c: TileCtx, wx: number, wy: number, noise: number): number {
  const v = bilinear(c.land, c.landW, c.landH, wx * c.landD - 0.5, wy * c.landD - 0.5);
  return Math.max(0, Math.min(c.NL, Math.round(v / 2.4 * c.NL + noise)));
}

/** Tono pieno della provincia (da vicino): quello del suo terreno. */
export function landShade(c: TileCtx, p: number): number {
  return Math.max(0, Math.min(c.NL, Math.round(ELEV[Math.min(3, Math.max(0, c.terrain[p] ?? 0))] / 2.4 * c.NL)));
}

/** Tono del mare (0 basso, 1 scarpata, 2 largo) nel punto del mondo, con la grana. */
export function seaAt(c: TileCtx, wx: number, wy: number, noise: number): number {
  const v = bilinear(c.sea, c.seaW, c.seaH, (wx / c.worldW) * c.seaW - 0.5, (wy / c.worldH) * c.seaH - 0.5);
  return Math.max(0, Math.min(2, Math.round(v + noise * 1.4)));
}

/** Riempie a righe la sagoma della provincia (regola del centro del pixel), in pixel della densità d. */
export function raster(rings: Float32Array[], y0w: number, y1w: number, d: number, W: number, H: number, span: (Y: number, xa: number, xb: number) => void, yMin = 0, yMax = H - 1) {
  if (!rings.length) return;
  const ya = Math.max(yMin, Math.ceil(y0w * d - 0.5)), yb = Math.min(yMax, Math.floor(y1w * d - 0.5));
  if (yb < ya) return;
  const rows: number[][] = [];
  for (let Y = ya; Y <= yb; Y++) rows.push([]);
  for (const r of rings) {
    const n = r.length;
    for (let j = 0; j < n; j += 2) {
      const k = j + 2 < n ? j + 2 : 0, y1 = r[j + 1], y2 = r[k + 1];
      if (y1 === y2) continue;
      const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
      const Y0 = Math.max(ya, Math.ceil(lo * d - 0.5)), Y1 = Math.min(yb, Math.ceil(hi * d - 0.5) - 1);
      if (Y1 < Y0) continue;
      const x1 = r[j], dxdy = (r[k] - x1) / (y2 - y1);
      for (let Y = Y0; Y <= Y1; Y++) rows[Y - ya].push(x1 + ((Y + 0.5) / d - y1) * dxdy);
    }
  }
  for (let Y = ya; Y <= yb; Y++) {
    const xs = rows[Y - ya];
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.max(0, Math.ceil(xs[i] * d - 0.5)), xb = Math.min(W - 1, Math.ceil(xs[i + 1] * d - 0.5) - 1);
      if (xb >= xa) span(Y, xa, xb);
    }
  }
}

/**
 * Riquadro (tx, ty) della densità d, margine compreso: (w + 2·MARGIN) × (h + 2·MARGIN) numeri. `relief`: rilievo sfumato
 * con la grana (da lontano e a media distanza), altrimenti ogni provincia di un colore solo; il mare sempre con la grana.
 */
export function buildTileBuf(c: TileCtx, d: number, tx: number, ty: number, relief: boolean): { buf: Uint32Array; w: number; h: number } {
  const W = Math.ceil(c.worldW * d), H = Math.ceil(c.worldH * d), m = MARGIN;
  const x0 = tx * TILE, y0 = ty * TILE, w = Math.min(TILE, W - x0), h = Math.min(TILE, H - y0);
  const rx0 = x0 - m, ry0 = y0 - m, rw = w + 2 * m, rh = h + 2 * m;
  const prov = new Int16Array(rw * rh).fill(-1);
  const wx0 = rx0 / d, wy0 = ry0 / d, wx1 = (rx0 + rw) / d, wy1 = (ry0 + rh) / d, B = c.box;
  for (let id = 0; id < c.rings.length; id++) {
    if (B[id * 4 + 2] < wx0 || B[id * 4] > wx1 || B[id * 4 + 3] < wy0 || B[id * 4 + 1] > wy1) continue;
    raster(c.rings[id], B[id * 4 + 1], B[id * 4 + 3], d, W, H, (Y, xa, xb) => {
      const a = Math.max(xa, rx0), b = Math.min(xb, rx0 + rw - 1), row = (Y - ry0) * rw - rx0;
      if (b >= a) prov.fill(id, row + a, row + b + 1);
    }, Math.max(0, ry0), Math.min(H - 1, ry0 + rh - 1));
  }
  // buchi di un pixel tra due province (gli incroci dei lati condivisi non coincidono al centesimo)
  for (let y = 0; y < rh; y++) for (let x = 1; x < rw - 1; x++) {
    const k = y * rw + x;
    if (prov[k] >= 0) continue;
    if (prov[k - 1] >= 0 && prov[k + 1] >= 0) prov[k] = prov[k - 1];
    else if (y > 0 && y < rh - 1 && prov[k - rw] >= 0 && prov[k + rw] >= 0) prov[k] = prov[k - rw];
  }
  const buf = new Uint32Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const k = y * rw + x, p = prov[k], wx = (rx0 + x + 0.5) / d, wy = (ry0 + y + 0.5) / d, g = grain(wx, wy);
    buf[k] = p < 0 ? enc(-1, SEA0 + seaAt(c, wx, wy, g)) : enc(p, relief ? landAt(c, wx, wy, g) : landShade(c, p));
  }
  return { buf, w, h };
}
