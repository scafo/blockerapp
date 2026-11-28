// Video dei reparti (Nico, 28 novembre 2026: "un video che spiega ogni truppa"): registrati dal gioco, uno scontro del reparto
// contro chi batte. In loop e muti: nella scheda dell'Arsenale e nella scheda NUOVO REPARTO delle missioni.
import Phaser from 'phaser';
import type { UnitType } from '../config/balance';
import intro from '../data/unit-intro.json';

const VIDEOS = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/video/*.webm', { eager: true, import: 'default' }))
  .map(([k, v]) => [k.split('/').pop()!.replace('.webm', ''), v]));

/** Indirizzo del video del reparto, se c'è. */
export const unitVideoUrl = (t: UnitType): string | undefined => VIDEOS[`u-${t}`];

/** Tre frasi che spiegano il reparto: cos'è, chi batte, chi lo batte. */
export const unitLines = (t: UnitType): string[] => (intro as Record<string, { lines: string[] }>)[t]?.lines ?? [];

/** Video del reparto in loop, muto, grande w × h. */
export function unitVideo(scene: Phaser.Scene, url: string, x: number, y: number, w: number, h: number): Phaser.GameObjects.Video {
  const v = scene.add.video(x, y).setOrigin(0);
  v.on('created', () => v.setDisplaySize(w, h));
  v.loadURL(url, true);
  v.play(true);
  return v;
}
