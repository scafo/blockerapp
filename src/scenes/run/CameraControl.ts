// Telecamera della campagna: inquadratura iniziale e zoom centrato sul dito/rotella. Nessun cambio di comportamento:
// stesso codice di prima, solo spostato fuori da RunScene.ts (preparazione per C0/C1, che useranno l'API pubblica).
import Phaser from 'phaser';
import { BALANCE } from '../../config/balance';
import { UI, TOUCH } from '../../ui/screen';
import { WORLD_W, WORLD_H, center } from '../../map/hexGrid';
import type { RunScene } from '../RunScene';

const CAM = BALANCE.camera;

/** Inquadra la capitale di partenza e fissa i limiti della mappa (chiamata una volta, in create). */
export function setupCamera(scene: RunScene): void {
  const cam = scene.cameras.main;
  const m = 400;
  cam.setBounds(0, 0, WORLD_W, WORLD_H); // niente fuori carta
  void m;
  cam.setZoom(CAM.startZoom * (TOUCH ? 1.3 : 1) * UI()); // lo zoom della camera conta i pixel reali dello schermo; col dito più vicino (7 dicembre 2026)
  const { x, y } = center(scene.map.starts[0]);
  cam.centerOn(x, y);
}

/** Zoom centrato su un punto schermo (pollici/rotella), entro i limiti min/maxZoom. */
/** Zoom entro i limiti: da lontano si arriva a vedere tutta la carta (Nico, 30 novembre 2026: "nel Sud America lo zoom out
 *  massimo è piccolo rispetto alla mappa"; prima il minimo fisso minZoom ne mostrava metà in altezza), mai più lontano. */
export function clampZoom(scene: RunScene, z: number): number {
  const cam = scene.cameras.main, fit = Math.min(cam.width / WORLD_W, cam.height / WORLD_H);
  return Phaser.Math.Clamp(z, Math.min(CAM.minZoom * UI(), fit), CAM.maxZoom * UI());
}

/** Limiti della camera: se la carta è più piccola dello schermo (zoom tutto fuori) i limiti si allargano attorno a lei, così
 *  resta al centro invece che attaccata al bordo sinistro o in alto. */
export function fitBounds(scene: RunScene): void {
  const cam = scene.cameras.main, dw = cam.width / cam.zoom, dh = cam.height / cam.zoom;
  const bx = Math.min(0, (WORLD_W - dw) / 2), by = Math.min(0, (WORLD_H - dh) / 2);
  cam.setBounds(bx, by, Math.max(WORLD_W, dw), Math.max(WORLD_H, dh));
}

export function zoomAt(scene: RunScene, sx: number, sy: number, z: number): void {
  const cam = scene.cameras.main;
  const nz = clampZoom(scene, z);
  const w = cam.width / 2, h = cam.height / 2;
  const wx = cam.scrollX + w + (sx - w) / cam.zoom;
  const wy = cam.scrollY + h + (sy - h) / cam.zoom;
  cam.setZoom(nz);
  fitBounds(scene);
  cam.scrollX = wx - w - (sx - w) / nz;
  cam.scrollY = wy - h - (sy - h) / nz;
  scene.resetLabelTimer();
}
