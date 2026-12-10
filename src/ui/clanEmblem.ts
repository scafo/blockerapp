// Stemma di un clan disegnato su un canvas: riquadro smussato nel colore scelto, stemma bianco (scuro sui fondi chiari).
// Si carica a parte (import dinamico dalla Sala Radar): i tracciati pesano ~55 kB e servono solo ai clan.
import type Phaser from 'phaser';
import { EMBLEMS, EMBLEM_COLORS } from '../data/clanEmblems';

export { EMBLEMS, EMBLEM_IDS, EMBLEM_COLORS, EMBLEM_CREDIT } from '../data/clanEmblems';

const paths = new Map<string, Path2D>();

/** Fondo chiaro: lo stemma va scuro, se no bianco su bianco. */
const light = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 150;

/** Stemma su un canvas di `s` pixel; `color` = indice in EMBLEM_COLORS. Stemma sconosciuto: l'aquila. */
export function drawEmblem(emblem: string, color: number, s: number): HTMLCanvasElement {
  const id = EMBLEMS[emblem] ? emblem : 'eagle-emblem', bg = EMBLEM_COLORS[color] ?? EMBLEM_COLORS[0];
  let p = paths.get(id);
  if (!p) paths.set(id, (p = new Path2D(EMBLEMS[id])));
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const q = c.getContext('2d')!, r = s * 0.16;
  q.fillStyle = `#${bg.toString(16).padStart(6, '0')}`;
  q.beginPath();
  q.roundRect(0, 0, s, s, r);
  q.fill();
  q.save();
  const k = (s * 0.74) / 512;
  q.translate(s * 0.13, s * 0.13);
  q.scale(k, k);
  q.fillStyle = light(bg) ? '#10151b' : '#ffffff';
  q.fill(p);
  q.restore();
  return c;
}

/** Texture Phaser dello stemma (una per stemma, colore e misura; si rifà solo se manca). */
export function emblemKey(scene: Phaser.Scene, emblem: string, color: number, s: number): string {
  const key = `clan-em-${emblem}-${color}-${s}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawEmblem(emblem, color, s));
  return key;
}
