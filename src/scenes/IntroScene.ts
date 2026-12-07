// Intro all'apertura del gioco. Dal 29 novembre 2026 alla Call of Duty: Ghosts (terzo riferimento di Nico, "per la intro e
// la pagina home"): poche foto della lore a tutto schermo, una dopo l'altra, nel buio; poi il marchio grande che si stringe e
// "premi un tasto". Va da sola alla home dopo un momento, o subito al primo tocco/tasto. Una volta per apertura della pagina.
// Dal 30 novembre 2026 (Nico: "migliora la intro: testi, animazione e ritmo, layout e formato") è un piccolo film: bande nere
// da cinema, otto foto che si sciolgono l'una nell'altra muovendosi ognuna in un verso diverso, sotto ogni foto il nome
// del momento e una riga che si scopre da sinistra; alla fine le bande si aprono e arriva il marchio.
import Phaser from 'phaser';
import { analytics } from '../analytics/analytics';
import { UI, uiCamera, view } from '../ui/screen';
import { caps, keyCap } from '../ui/ops';
import { preloadImages, smoothMotion } from '../ui/images';

// foto, nome del momento, riga di lore (la storia di loading.json, in breve); fy = punto della foto (0 alto, 1 basso) verso cui
// la foto si avvicina. Tutte si muovono allo stesso modo (Nico, 4 dicembre 2026: "a volte vanno a destra e poi di colpo vanno
// su"): prima ognuna derivava in un verso diverso e il cambio di direzione tra due foto sembrava uno scatto
const SLIDES: { key: string; title: string; line: string; fy: number }[] = [
  { key: 'intro-concordia', title: 'The Concord', line: 'For a hundred years the world forgot the word «enemy».', fy: 0.3 },
  { key: 'intro-alati', title: 'Year Zero', line: 'Then, on the coldest night of the century, the Winged came down.', fy: 0.5 },
  { key: 'intro-corruzione', title: 'The Corruption', line: 'Where they fell, the earth did not burn. It froze, and then it changed.', fy: 0.55 },
  { key: 'intro-frammento', title: 'The Fragments', line: 'In the frozen craters they left something behind.', fy: 0.6 },
  { key: 'intro-lume', title: 'The Lumen', line: 'A cold light that never goes out. Whoever holds it holds the night.', fy: 0.5 },
  { key: 'intro-colonna', title: 'The Powers', line: 'Four powers marched for it. The Concord ended in one winter.', fy: 0.5 },
  { key: 'intro-generale', title: 'The War', line: 'Every general has the same orders now: the Fragments, first.', fy: 0.2 },
  { key: 'intro-avvento', title: 'The Signal', line: 'And the sky is transmitting again. It is counting down.', fy: 0.45 },
];
const SLIDE_MS = 3600; // ogni foto, dissolvenza compresa
const MIX_MS = 1100; // dissolvenza tra due foto
const BG = 0x030409;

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

  preload() {
    preloadImages(this, true); // solo le sue foto e quelle del titolo: il resto lo scarica il titolo
  }

  create(data: { key: string; data: unknown }) {
    shown = true;
    this.next = data;
    this.leaving = false;
    uiCamera(this);
    const { width: W, height: H } = view(this);
    const s = Phaser.Math.Clamp(Math.min(W / 1280, H / 720), 0.5, 1.6); // fino a 0,5: telefono in orizzontale (3 dicembre 2026)
    this.add.rectangle(0, 0, W, H, BG).setOrigin(0);
    // niente bande nere (Nico, 4 dicembre 2026: "le scritte sopra le immagini"): foto a tutto schermo, testo in basso sopra la foto
    const band = 64 * s; // altezza della fascia del testo in basso
    const slides = SLIDES.filter((d) => this.textures.exists(d.key));
    slides.forEach((d, i) => {
      const at = i * SLIDE_MS, last = i === slides.length - 1, dur = last ? SLIDE_MS + 7000 : SLIDE_MS + MIX_MS;
      // foto a tutto schermo che si avvicina piano e a velocità costante verso il suo punto fy, senza mai mostrare i bordi
      const img = smoothMotion(this.add.image(W / 2, H / 2, d.key).setAlpha(0).setTint(0xc4ccd4).setDepth(i));
      const iw = img.width, ih = img.height;
      const base = Math.max(W / iw, H / ih) * 1.01;
      const p = { t: 0 };
      const place = () => {
        const k = base * (1 + 0.06 * p.t), oy = (ih * k - H) / 2;
        const py = Phaser.Math.Clamp((0.5 - d.fy) * ih * k, -oy, oy) * p.t; // dal centro verso il soggetto, insieme allo zoom
        img.setScale(k).setPosition(W / 2, H / 2 + py);
      };
      place();
      this.tweens.add({ targets: p, t: 1, delay: at, duration: dur, ease: 'Linear', onUpdate: place });
      // si scioglie sopra la foto di prima (niente passaggio dal nero), l'ultima resta velata dietro al marchio
      this.tweens.add({ targets: img, alpha: 1, delay: at, duration: i ? MIX_MS : 1400, ease: 'Sine.easeInOut' });
      if (last) this.tweens.add({ targets: img, alpha: 0.3, delay: at + SLIDE_MS, duration: 1600, ease: 'Quad.easeIn' });
      else this.time.delayedCall(at + SLIDE_MS + MIX_MS, () => img.setVisible(false)); // coperta dalla foto dopo: via
      // nome del momento (maiuscole spaziate) e riga che si scopre da sinistra, centrati in basso sopra la foto (Nico, 6 dicembre
      // 2026: "centra meglio il testo"; ombra per leggerla)
      const x = W / 2, y = H - band / 2 - 24 * s;
      const title = caps(this, x, y - 13 * s, d.title, 12 * s, 0x8fa0ae, '600').setOrigin(0.5).setAlpha(0).setDepth(30);
      title.setLetterSpacing(6 * s).setShadow(0, 1, 'rgba(0,0,0,0.85)', 8, false, true);
      const line = this.add.text(x, y + 11 * s, d.line, { fontFamily: '"Chakra Petch"', fontSize: `${Math.round(19 * s)}px`, fontStyle: 'italic', color: '#e3e8ec', resolution: UI() })
        .setOrigin(0.5).setDepth(30).setShadow(0, 1, 'rgba(0,0,0,0.85)', 8, false, true);
      const lx = x - line.width / 2;
      const mask = this.make.graphics({}, false).fillRect(0, 0, line.width + 8, line.height + 8);
      mask.setPosition(lx - line.width - 8, line.y - line.height / 2 - 4);
      line.setMask(mask.createGeometryMask());
      this.tweens.add({ targets: title, alpha: 1, delay: at + 350, duration: 450 });
      this.tweens.add({ targets: mask, x: lx - 4, delay: at + 550, duration: 1500, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: [title, line], alpha: 0, delay: at + SLIDE_MS - 250, duration: 400 });
    });
    const t0 = slides.length * SLIDE_MS + 200;
    // fine del film: arriva il marchio grande che si stringe e "premi un tasto" (Ghosts: Press START)
    const size = Math.round(Math.min(W, H) * 0.13);
    const word = this.add.text(W / 2, H * 0.44, 'ARCHEON', { fontFamily: '"Chakra Petch"', fontSize: `${size}px`, fontStyle: '700', color: '#f2f5f7', resolution: UI() })
      .setOrigin(0.5).setAlpha(0).setDepth(40).setShadow(0, 0, 'rgba(255,255,255,0.35)', 30, false, true);
    const sp = { v: size * 0.6 };
    word.setLetterSpacing(sp.v);
    const sub = caps(this, W / 2, word.y + size * 0.62, 'The last front', 18 * s, 0xaeb8c0, '600').setOrigin(0.5).setAlpha(0).setDepth(40);
    sub.setLetterSpacing(10 * s);
    this.tweens.add({ targets: [word, sub], alpha: 1, delay: t0, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: sp, v: size * 0.14, delay: t0, duration: 1600, ease: 'Expo.easeOut', onUpdate: () => word.setLetterSpacing(sp.v) });
    const hint: Phaser.GameObjects.GameObject[] = [];
    const hy = H * 0.78, label = caps(this, 0, hy, 'Press any key', 14 * s, 0xe3e8ec, '600').setOrigin(0, 0.5);
    const kw = keyCap(this, 0, hy, 'Enter', 22 * s, hint);
    const hx = W / 2 - (kw + 10 * s + label.width) / 2;
    if (hint.length) { // col dito keyCap non crea il tasto (come nel caricamento)
      (hint[0] as Phaser.GameObjects.Rectangle).setX(hx);
      (hint[1] as Phaser.GameObjects.Text).setX(hx + kw / 2);
    }
    label.setX(hx + kw + 10 * s);
    hint.push(label);
    for (const o of hint) (o as unknown as Phaser.GameObjects.Components.Alpha & Phaser.GameObjects.Components.Depth).setAlpha(0).setDepth(40);
    this.tweens.add({ targets: hint, alpha: { from: 0.35, to: 1 }, delay: t0 + 1200, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // "tap to skip" leggero in alto a destra durante il film (Nico, 6 dicembre 2026); sparisce quando arriva il marchio
    const skip = caps(this, W - 28 * s, 26 * s, 'Tap to skip', 11 * s, 0xc8d2da, '600').setOrigin(1, 0.5).setAlpha(0).setDepth(50);
    skip.setLetterSpacing(4 * s).setShadow(0, 1, 'rgba(0,0,0,0.85)', 6, false, true);
    this.tweens.add({ targets: skip, alpha: 0.55, delay: 1200, duration: 800 });
    this.tweens.add({ targets: skip, alpha: 0, delay: t0, duration: 500 });
    // fine: da sola dopo un momento sul marchio, o subito al primo tocco/tasto
    this.time.delayedCall(t0 + 4200, () => this.leave());
    this.input.once('pointerdown', () => this.leave());
    this.input.keyboard?.once('keydown', () => this.leave());
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    analytics.design(['intro', 'fine'], Math.round(this.time.now / 1000)); // secondi guardati: chi la salta subito
    this.cameras.main.fadeOut(600, 3, 4, 9);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(this.next.key, this.next.data as object));
  }
}
