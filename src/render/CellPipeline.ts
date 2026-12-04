// Puntini della carta: un filtro solo per tutta la carta (Nico, 28 novembre 2026: "un filtro uguale per tutto, non livelli
// strani"). Le immagini della base hanno in ogni pixel un numero (quale provincia, che tono di terreno o di mare). Questo
// disegno divide la carta in puntini di passo uPitch (pixel-mondo, sempre lo stesso numero di pixel dello schermo) attaccati
// alla carta, e colora ogni puntino leggendo l'immagine nel suo centro e nei centri dei puntini vicini: terreno, mare,
// territorio, confine, fronte, assedio, righe. L'immagine conta solo per la precisione delle forme, non per la grandezza dei
// puntini: cambiare immagine zoomando non si vede. Ogni immagine ha un margine (MARGIN) per i vicini sul bordo.
import Phaser from 'phaser';

const FRAG = `#define SHADER_NAME MAP_CELLS_FS
precision highp float;
uniform sampler2D uMainSampler;
uniform sampler2D uProv;
uniform sampler2D uPal;
uniform vec2 uSize;
uniform vec3 uOrigin;
uniform float uPitch;
uniform float uPitch2;
uniform float uMix;
float PIT; // passo della griglia che si sta colorando (due durante la dissolvenza)
uniform float uRows;
uniform float uWorldH;
uniform vec4 uFlags;
uniform vec3 uFrontA;
uniform vec3 uFrontB;
uniform vec3 uOwnLine;
uniform vec3 uFort;
uniform vec3 uBaseLine;
// skin Radar Terminal (Nico, 29 novembre 2026, foto di riferimento: carta verde a fosfori su un vecchio monitor): 1 = accesa.
// Mare a righe oblique, coste e confini accesi, territori spenti, griglia di meridiani e paralleli
uniform float uSkin;
uniform vec3 uHatch;
uniform vec3 uCoast;
uniform vec3 uGrid;
uniform float uGridStep;
varying vec2 outTexCoord;
varying float outTintEffect;
varying vec4 outTint;

// puntino (indice nella carta intera) → pixel dell'immagine nel suo centro
vec4 idAt(vec2 cell) { vec2 t = (cell + 0.5) * PIT * uOrigin.z - uOrigin.xy; return texture2D(uMainSampler, (floor(t) + 0.5) / uSize); }
float dec(vec4 t) { return floor(t.r * 255.0 + 0.5) + floor(t.g * 255.0 + 0.5) * 256.0; }
float provOf(vec4 id) { return id.a < 0.5 ? -1.0 : dec(id) - 1.0; }
vec4 provAt(float p, float block) {
  return texture2D(uProv, vec2((mod(p, 256.0) + 0.5) / 256.0, (floor(p / 256.0) + block * uRows + 0.5) / (3.0 * uRows)));
}
vec4 palAt(float c, float row) { return texture2D(uPal, vec2((c + 0.5) / 1024.0, (row + 0.5) / 8.0)); }
float palOf(float p) { return p < 0.0 ? -1.0 : dec(provAt(p, 0.0)) - 1.0; }
float grpCell(vec2 cell) {
  float p = provOf(idAt(cell));
  if (p < 0.0) return -2.0;
  float c = palOf(p);
  return c < 0.0 ? -1.0 : dec(palAt(c, 4.0));
}
float countryOf(float p) { return floor(provAt(p, 0.0).a * 255.0 + 0.5); } // nazione vera (0 = nessuna), per il Radar Terminal
float hlOf(float p) { return floor(provAt(p, 2.0).b * 255.0 + 0.5); }
float hlCell(vec2 cell) { float p = provOf(idAt(cell)); return p < 0.0 ? 0.0 : hlOf(p); }
float flagOf(float g, float bit) { float f = floor(palAt(g, 4.0).b * 255.0 + 0.5); return mod(floor(f / bit), 2.0); }

vec3 shade(vec2 world) {
  vec2 cell = floor(world / PIT); // puntino del frammento, nella carta intera
  vec2 gc = cell;
  vec4 id = idAt(cell);
  float p = provOf(id);
  float sh = id.a < 0.5 ? 9.0 : floor(id.b * 255.0 + 0.5);
  vec3 col = palAt(sh, 5.0).rgb;
  // puntino interno (i quattro vicini nella stessa provincia): niente confini, linee né bordi da cercare. Si salta quasi
  // tutto il lavoro, che è il grosso dei puntini sullo schermo (Nico, 28 novembre 2026: "ottimizzalo")
  bool inner = provOf(idAt(cell + vec2(1.0, 0.0))) == p && provOf(idAt(cell + vec2(-1.0, 0.0))) == p
    && provOf(idAt(cell + vec2(0.0, 1.0))) == p && provOf(idAt(cell + vec2(0.0, -1.0))) == p;
  if (p < 0.0) {
    if (uSkin > 0.5) {
      if (mod(gc.x + gc.y, 3.0) < 1.0) col = uHatch;
      if (inner) return col;
      return mix(col, uCoast, 0.2); // mare sulla costa: appena un alone, la linea resta netta come nella foto
    }
    if (inner) return col;
    // buco di un puntino di mare dentro un territorio (lo stesso ai quattro lati): territorio
    float l = grpCell(cell + vec2(-1.0, 0.0)), r = grpCell(cell + vec2(1.0, 0.0));
    float u = grpCell(cell + vec2(0.0, -1.0)), d = grpCell(cell + vec2(0.0, 1.0));
    if (l >= 0.0 && l == r && l == u && l == d) col = palAt(l, 0.0).rgb;
  } else {
    float c = palOf(p);
    if (c < 0.0) {
      // Radar Terminal: costa accesa anche sulla terra libera
      if (uSkin > 0.5 && !inner && (provOf(idAt(cell + vec2(1.0, 0.0))) < 0.0 || provOf(idAt(cell + vec2(-1.0, 0.0))) < 0.0
        || provOf(idAt(cell + vec2(0.0, 1.0))) < 0.0 || provOf(idAt(cell + vec2(0.0, -1.0))) < 0.0)) return uCoast;
      // Radar Terminal: confini fra nazioni accesi come nella foto (le linee fra province solo da vicino, sotto)
      if (uSkin > 0.5 && !inner) {
        float pr = provOf(idAt(cell + vec2(1.0, 0.0))), pd = provOf(idAt(cell + vec2(0.0, 1.0))), pq = provOf(idAt(cell + vec2(1.0, 1.0))), k = countryOf(p);
        if ((pr >= 0.0 && palOf(pr) < 0.0 && countryOf(pr) != k) || (pd >= 0.0 && palOf(pd) < 0.0 && countryOf(pd) != k) || (pq >= 0.0 && palOf(pq) < 0.0 && countryOf(pq) != k)) return mix(uCoast, col, 0.15);
      }
      // terra libera: da vicino le linee fra le province
      // (anche in diagonale: agli incroci di tre province la linea restava interrotta e sfasata)
      if (uFlags.z > 0.5 && !inner) {
        float pr = provOf(idAt(cell + vec2(1.0, 0.0))), pd = provOf(idAt(cell + vec2(0.0, 1.0))), pq = provOf(idAt(cell + vec2(1.0, 1.0)));
        // solo fra due province libere: contro un territorio il confine lo fa il suo bordo (prima due linee affiancate)
        if ((pr >= 0.0 && pr != p && palOf(pr) < 0.0) || (pd >= 0.0 && pd != p && palOf(pd) < 0.0) || (pq >= 0.0 && pq != p && palOf(pq) < 0.0)) col = mix(col, uBaseLine, uFlags.w);
      }
    } else {
      float t = dec(palAt(c, 4.0)), ownT = flagOf(t, 1.0);
      float fl = floor(provAt(p, 0.0).b * 255.0 + 0.5), fort = mod(fl, 2.0), s = floor(fl / 2.0);
      bool striped = false;
      if (s > 0.5) { float v = s < 1.5 ? gc.x + gc.y : gc.x - gc.y + 65536.0; striped = mod(v, 4.0) >= 2.0; }
      if (!striped) {
        vec4 e = palAt(c, 1.0);
        float edge = 0.0;
        if (e.a > 0.5 && !inner) {
          // 1 confine, 2 confine sul fronte, 3 costa; fra due potenze la linea la fa una sola (la tua, se no la prima)
          bool ed = false, fr = false, land = false;
          float same = 0.0;
          for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
            if (dx == 0 && dy == 0) continue;
            float n = grpCell(cell + vec2(float(dx), float(dy)));
            if (n == t) { same += 1.0; continue; }
            if (n >= 0.0) { float on = flagOf(n, 1.0); if (on > 0.5 ? ownT < 0.5 : (ownT < 0.5 && n < t)) continue; }
            ed = true;
            if (n != -2.0) land = true;
            if (n >= 0.0 && flagOf(n, 2.0) > 0.5) fr = true;
          }
          if (ed && !(!land && same <= 1.0)) edge = fr && ownT > 0.5 ? 2.0 : land ? 1.0 : 3.0;
        }
        vec4 sc = provAt(p, 1.0);
        float cut = dec(provAt(p, 2.0)) / 65535.0 * uWorldH;
        if (edge == 2.0) col = flagOf(c, 4.0) > 0.5 ? uFrontB : uFrontA;
        else if (edge == 1.0) col = uSkin > 0.5 ? mix(e.rgb, vec3(1.0), 0.25) : e.rgb;
        else if (edge == 3.0) { vec4 co = palAt(c, 2.0); col = uSkin > 0.5 ? uCoast : co.a > 0.5 ? co.rgb : e.rgb; }
        else if (sc.a > 0.5 && (gc.y + 0.5) * PIT >= cut) col = sc.rgb; // assedio: dal basso
        else {
          col = palAt(c, 0.0).rgb;
          // territori pieni nel colore della potenza, con righe oblique appena più scure per la grana analogica (Nico, 4 dicembre
          // 2026: "più leggibile, devi distinguere i territori"; prima due puntini su tre erano il fondo e i colori si perdevano)
          if (uSkin > 0.5 && mod(gc.x - gc.y, 3.0) < 1.0) col = mix(col, palAt(sh, 5.0).rgb, 0.35);
          // muro: seconda fila bianca dietro il confine
          if (fort > 0.5 && e.a > 0.5) {
            if (grpCell(cell + vec2(2.0, 0.0)) != t || grpCell(cell + vec2(-2.0, 0.0)) != t || grpCell(cell + vec2(0.0, 2.0)) != t ||
                grpCell(cell + vec2(0.0, -2.0)) != t || grpCell(cell + vec2(2.0, 2.0)) != t || grpCell(cell + vec2(-2.0, -2.0)) != t ||
                grpCell(cell + vec2(2.0, -2.0)) != t || grpCell(cell + vec2(-2.0, 2.0)) != t) col = uFort;
          }
          if (!inner && (uFlags.x > 0.5 || uFlags.y > 0.5)) {
            float pr = provOf(idAt(cell + vec2(1.0, 0.0))), pd = provOf(idAt(cell + vec2(0.0, 1.0))), pq = provOf(idAt(cell + vec2(1.0, 1.0)));
            bool split = (pr != p && pr >= 0.0 && grpCell(cell + vec2(1.0, 0.0)) == t) || (pd != p && pd >= 0.0 && grpCell(cell + vec2(0.0, 1.0)) == t)
              || (pq != p && pq >= 0.0 && grpCell(cell + vec2(1.0, 1.0)) == t);
            if (uFlags.x > 0.5 && ownT > 0.5 && split) col = uOwnLine;
            else if (uFlags.y > 0.5 && split) col = mix(col, palAt(c, 3.0).rgb, uFlags.w);
          }
        }
      }
    }
  }
  // evidenziazioni (selezione, mete, regioni, lampi): nei puntini della provincia stessa, così combaciano coi suoi pixel
  // (Nico, 28 novembre 2026: "l'over azzurro di conquista non si sovrappone bene con i pixel"); bordo dove finisce
  if (p >= 0.0) {
    float hc = hlOf(p);
    if (hc > 0.5) {
      vec4 hcol = palAt(hc, 6.0);
      // bordo dove l'evidenziazione finisce (vicino non evidenziato, anche in diagonale: prima negli angoli la linea si
      // interrompeva, e fra due province evidenziate in modo diverso compariva una linea in mezzo)
      bool rim = false;
      if (palAt(hc, 7.0).r > 0.5) {
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          if ((dx != 0 || dy != 0) && hlCell(cell + vec2(float(dx), float(dy))) < 0.5) rim = true;
        }
      }
      col = rim ? mix(hcol.rgb, vec3(1.0), 0.3) : mix(col, hcol.rgb, hcol.a); // bordo più chiaro, si vede su ogni colore
    }
  }
  return col;
}

// Radar Terminal: meridiani e paralleli, una fila di puntini ogni uGridStep pixel-mondo, con un punto acceso a ogni incrocio
// come nella foto
vec3 grid(vec2 world, vec3 col) {
  vec2 c = (floor(world / PIT) + 0.5) * PIT;
  vec2 a = floor(c / uGridStep), b = floor((c - PIT) / uGridStep);
  vec2 dd = abs(c - floor(c / uGridStep + 0.5) * uGridStep) / PIT;
  if (dd.x <= 1.0 && dd.y <= 1.0) return uCoast;
  return (a.x != b.x || a.y != b.y) ? mix(col, uGrid, 0.6) : col;
}

void main() {
  vec2 world = (uOrigin.xy + outTexCoord * uSize) / uOrigin.z;
  PIT = uPitch;
  vec3 col = shade(world);
  if (uSkin > 0.5) col = grid(world, col);
  // dissolvenza verso la griglia nuova (a zoom fermo, WorldMap)
  if (uMix > 0.001) { PIT = uPitch2; vec3 c2 = shade(world); if (uSkin > 0.5) c2 = grid(world, c2); col = mix(col, c2, uMix); }
  gl_FragColor = vec4(col, 1.0) * outTint.a;
}`;

/** Dati comuni a tutte le immagini (li scrive WorldMap a ogni fotogramma). */
export interface CellParams {
  rows: number; worldH: number; pitch: number; pitch2: number; mix: number;
  flags: [number, number, number, number]; // linee fra le tue province, fra province dei territori, sulla terra libera; quanto si vedono le ultime due (0–1)
  frontA: number[]; frontB: number[]; ownLine: number[]; fort: number[]; baseLine: number[];
  skin: { hatch: number[]; coast: number[]; grid: number[]; step: number } | null; // Radar Terminal, null = spenta
  prov: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null;
  pal: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null;
}

/** Dati della singola immagine: lato in pixel (margine compreso) e primo pixel nella carta intera. */
export interface CellImage { w: number; h: number; ox: number; oy: number; d: number }

export class CellPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  params: CellParams | null = null;
  private saved: [WebGLTexture | null, WebGLTexture | null] | null = null;

  constructor(game: Phaser.Game) {
    super({ game, name: 'MapCells', fragShader: FRAG });
  }

  onBind(gameObject?: Phaser.GameObjects.GameObject) {
    const P = this.params, im = gameObject?.getData?.('cell') as CellImage | undefined;
    if (!P || !P.prov || !P.pal || !im) return;
    this.flush(); // uniformi diverse per ogni immagine: prima si disegna quello che c'è
    const gl = this.gl;
    if (!this.saved) {
      // texture di Phaser sulle unità 1 e 2: si rimettono quando il disegno passa ad altro
      gl.activeTexture(gl.TEXTURE1);
      const a = gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.activeTexture(gl.TEXTURE2);
      this.saved = [a, gl.getParameter(gl.TEXTURE_BINDING_2D)];
    }
    this.bindTexture(P.prov, 1);
    this.bindTexture(P.pal, 2);
    gl.activeTexture(gl.TEXTURE0);
    this.set1i('uProv', 1); this.set1i('uPal', 2);
    this.set2f('uSize', im.w, im.h);
    this.set3f('uOrigin', im.ox, im.oy, im.d);
    this.set1f('uPitch', P.pitch); this.set1f('uPitch2', P.pitch2); this.set1f('uMix', P.mix);
    this.set1f('uRows', P.rows); this.set1f('uWorldH', P.worldH);
    this.set4f('uFlags', P.flags[0], P.flags[1], P.flags[2], P.flags[3]);
    this.set3f('uFrontA', P.frontA[0], P.frontA[1], P.frontA[2]);
    this.set3f('uFrontB', P.frontB[0], P.frontB[1], P.frontB[2]);
    this.set3f('uOwnLine', P.ownLine[0], P.ownLine[1], P.ownLine[2]);
    this.set3f('uFort', P.fort[0], P.fort[1], P.fort[2]);
    this.set3f('uBaseLine', P.baseLine[0], P.baseLine[1], P.baseLine[2]);
    const k = P.skin;
    this.set1f('uSkin', k ? 1 : 0);
    if (k) {
      this.set3f('uHatch', k.hatch[0], k.hatch[1], k.hatch[2]);
      this.set3f('uCoast', k.coast[0], k.coast[1], k.coast[2]);
      this.set3f('uGrid', k.grid[0], k.grid[1], k.grid[2]);
      this.set1f('uGridStep', k.step);
    }
  }

  unbind() {
    if (this.saved) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.saved[0]);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.saved[1]);
      gl.activeTexture(gl.TEXTURE0);
      this.saved = null;
    }
    super.unbind();
  }
}
