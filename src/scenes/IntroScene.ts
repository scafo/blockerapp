// Intro all'apertura del gioco. Dal 29 novembre 2026 alla Call of Duty: Ghosts (terzo riferimento di Nico, "per la intro e
// la pagina home"): poche foto della lore a tutto schermo, una dopo l'altra, che si avvicinano piano nel buio, ognuna con una
// riga d'archivio in basso a sinistra (barretta e corsivo, come la home); poi il marchio grande che si stringe e "premi un
// tasto". Va da sola alla home dopo un momento, o subito al primo tocco/tasto. Una volta per apertura della pagina.
// Prima: finestre con le dodici foto che si accendevano a scatti.
import Phaser from 'phaser';
import { UI, uiCamera, view } from '../ui/screen';
import { caps, keyCap } from '../ui/ops';
import { coverImage, fade } from '../ui/images';

// foto e riga di lore (concept-art/stili/intro.py)
const SLIDES: [string, string][] = [
  ['intro-concordia', 'First there was the Concord: a century of peace.'],
  ['intro-alati', 'Then, in Year Zero, the Winged came down from the sky.'],
  ['intro-corruzione', 'Where they fell, the land froze and changed.'],
  ['intro-lume', 'What remains are the Fragments, and their cold light: the Lumen.'],
  ['intro-avvento', 'The powers fight over it. The Signal is counting down.'],
];
const SLIDE_MS = 1900; // ogni foto
const FADE_MS = 600;

let shown = false;

export class IntroScene extends Phaser.Scene {
  private next: { key: string; data: unknown } = { key: 'Title', data: {} };
  private leaving = false;

  constructor() {
    super('Intro');
  }

  /** Se l'intro è già passata in questa apertura, si va dritti alla scena dopo. */
  static seen() {
    return shown;
  }

  create(data: { key: string; data: unknown }) {
    shown = true;
    this.next = data;
    this.leaving = false;
    uiCamera(this);
    const { width: W, height: H } = view(this);
    const s = Phaser.Math.Clamp(Math.min(W / 1280, H / 720), 0.8, 1.6);
    this.add.rectangle(0, 0, W, H, 0x030409).setOrigin(0);
    const slides = SLIDES.filter(([k]) => this.textures.exists(k));
    slides.forEach(([key, line], i) => {
      const at = i * SLIDE_MS;
      const img = coverImage(this, key, 0, 0, W, H, 0.45).setAlpha(0).setTint(0xb8c2cc);
      // avvicinamento lento attorno al centro, per tutta la durata della foto
      const x0 = img.x, y0 = img.y, s0 = img.scale, z = { k: 1 };
      this.tweens.add({ targets: z, k: i === slides.length - 1 ? 1.16 : 1.08, delay: at, duration: i === slides.length - 1 ? SLIDE_MS + 6000 : SLIDE_MS + FADE_MS, ease: 'Sine.easeOut',
        onUpdate: () => img.setScale(s0 * z.k).setPosition(W / 2 + (x0 - W / 2) * z.k, H / 2 + (y0 - H / 2) * z.k) });
      this.tweens.add({ targets: img, alpha: 1, delay: at, duration: FADE_MS, ease: 'Quad.easeOut' });
      // l'ultima resta in fondo, velata, dietro al marchio (Ghosts: il logo sopra la foto)
      const last = i === slides.length - 1;
      this.tweens.add({ targets: img, alpha: last ? 0.28 : 0, delay: at + SLIDE_MS, duration: last ? 1200 : FADE_MS, ease: 'Quad.easeIn' });
      // riga d'archivio in basso a sinistra
      const bar = this.add.rectangle(64 * s, H - 90 * s, 3 * s, 20 * s, 0xdfe8ef, 0.9).setOrigin(0, 0.5).setAlpha(0).setDepth(3);
      const t = this.add.text(78 * s, H - 90 * s, line, { fontFamily: '"Chakra Petch"', fontSize: `${Math.round(20 * s)}px`, fontStyle: 'italic', color: '#e3e8ec', resolution: UI() })
        .setOrigin(0, 0.5).setAlpha(0).setDepth(3).setShadow(0, 1, '#000000', 8, true, true);
      this.tweens.add({ targets: [bar, t], alpha: 1, delay: at + 250, duration: 400 });
      this.tweens.add({ targets: [bar, t], alpha: 0, delay: at + SLIDE_MS - 100, duration: 350 });
    });
    // veli fissi: buio in basso (la riga) e ai lati
    fade(this, 0, H * 0.6, W, H * 0.4, 0x030409, 0, 0.85).setDepth(2);
    fade(this, 0, 0, W * 0.3, H, 0x030409, 0.6, 0, 'h').setDepth(2);
    const t0 = slides.length * SLIDE_MS + 200;
    // marchio grande che si stringe, sottotitolo spaziato, "premi un tasto" (Ghosts: Press START)
    const size = Math.round(Math.min(W, H) * 0.13);
    const word = this.add.text(W / 2, H * 0.44, 'ARCHEON', { fontFamily: '"Chakra Petch"', fontSize: `${size}px`, fontStyle: '700', color: '#f2f5f7', resolution: UI() })
      .setOrigin(0.5).setAlpha(0).setDepth(4).setShadow(0, 0, 'rgba(255,255,255,0.35)', 30, false, true);
    const sp = { v: size * 0.6 };
    word.setLetterSpacing(sp.v);
    const sub = caps(this, W / 2, word.y + size * 0.62, 'The world after the fall', 18 * s, 0xaeb8c0, '600').setOrigin(0.5).setAlpha(0).setDepth(4);
    sub.setLetterSpacing(10 * s);
    this.tweens.add({ targets: [word, sub], alpha: 1, delay: t0, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: sp, v: size * 0.14, delay: t0, duration: 1600, ease: 'Expo.easeOut', onUpdate: () => word.setLetterSpacing(sp.v) });
    const hint: Phaser.GameObjects.GameObject[] = [];
    const hy = H * 0.78, label = caps(this, 0, hy, 'Press any key', 14 * s, 0xe3e8ec, '600').setOrigin(0, 0.5);
    const kw = keyCap(this, 0, hy, 'Enter', 22 * s, hint);
    const hx = W / 2 - (kw + 10 * s + label.width) / 2;
    (hint[0] as Phaser.GameObjects.Rectangle).setX(hx);
    (hint[1] as Phaser.GameObjects.Text).setX(hx + kw / 2);
    label.setX(hx + kw + 10 * s);
    hint.push(label);
    for (const o of hint) (o as unknown as Phaser.GameObjects.Components.Alpha & Phaser.GameObjects.Components.Depth).setAlpha(0).setDepth(4);
    this.tweens.add({ targets: hint, alpha: { from: 0.35, to: 1 }, delay: t0 + 1200, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // fine: da sola dopo un momento sul marchio, o subito al primo tocco/tasto
    this.time.delayedCall(t0 + 4200, () => this.leave());
    this.input.once('pointerdown', () => this.leave());
    this.input.keyboard?.once('keydown', () => this.leave());
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(600, 3, 4, 9);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(this.next.key, this.next.data as object));
  }
}
