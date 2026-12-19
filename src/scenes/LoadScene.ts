// Schermata di caricamento. Dal 29 novembre 2026 alla Call of Duty (Nico: "rifai i caricamenti", carattere e tasti di Halo):
// foto a tutto schermo che si avvicinano e sfumano l'una nell'altra, in basso a sinistra il titolo del documento grande e le
// righe della lore che compaiono una alla volta (barretta e corsivo per la citazione), in fondo una barra sottile con
// l'avanzamento e, a caricamento finito, "Invio, continua". Dura apposta qualche secondo (Nico): è il momento della lore.
// Copre l'avvio della scena successiva. Prima: registro da terminale scritto a macchina con le copie sfasate.
import Phaser from 'phaser';
import { analytics } from '../analytics/analytics';
import loading from '../data/loading.json';
import { loadWorld, preloadWorld } from '../map/worldAsset';
import type { MapId } from '../map/region';
import type { RunOptions } from '../game/camp';
import { UI, uiCamera, view } from '../ui/screen';
import { caps, keyCap, pips } from '../ui/ops';
import { LAZY, LAZY_PHONE, fade, freeMenuImages, preloadImages, preloadKey, smoothMotion } from '../ui/images';

export interface LoadData {
  next: 'Run' | 'Camp';
  data?: object;
  /** primo avvio: qui si calcolano anche terre e nazioni */
  boot?: boolean;
  /** sviluppo, ripresa dopo un ricaricamento di Vite: caricamento il più breve possibile */
  quick?: boolean;
}

// immagini che possono girare nel B-roll del caricamento (quelle che non esistono vengono saltate)
// prima le foto nuove e luminose (Gemini, 29 novembre 2026: "non sempre tempesta e cupe"), poi l'archivio
const BRIGHT = ['load-porto', 'load-treno', 'load-deserto-sole', 'load-parata', 'load-dirigibile', 'load-fiume', 'home-valle', 'home-costa', 'home-pianura'];
const BROLL = ['load-nave', 'load-radar', 'load-ghiaccio', 'load-statua', 'load-tornado', 'load-deserto', 'load-mediterraneo', 'load-citta',
  'front-1', 'front-2', 'front-3', 'front-4', 'front-5', 'front-6', 'u-artiglieria', 'u-corazzati', 't-ferrovie', 't-caduta', 't-radar',
  'room-arsenale', 'room-radar', 'bg-estrazione', 'civ-imperium', 'civ-republica', 'ev-convoglio', 'ev-disertori', 'ev-nebbia', // foto nuove di stanze.py
  // foto fatte e mai usate (Nico, 1 dicembre 2026: "falle girare nei caricamenti"): Gemini, intro tolte, mare e guglie
  'load-fonderia', 'load-fonderia-2', 'load-faro', 'load-faro-2', 'load-laguna', 'load-aurora', 'load-rampa', 'load-senato', 'load-senato-2',
  'load-trincea', 'load-angelo', 'load-cristalli', 'load-mare', 'load-guglie', 'intro-archivio', 'intro-segnale', 'intro-senato', 'intro-statua'];
const MAX_MS = 5000;


export class LoadScene extends Phaser.Scene {
  private launched = false;
  private needWorld = false;
  private worldKey = 'world-world';
  private ready = false;
  private leaving = false;
  private startAt = -1; // primo fotogramma (il tempo della scena in create era ancora quello vecchio)
  private now = 0;
  private target!: LoadData;
  private minMs = 1;
  private textEnd = 0; // ms dall'inizio: tutte le righe sono comparse
  private pct = -1;
  private barG!: Phaser.GameObjects.Graphics;
  private barBox = { x: 0, y: 0, h: 0, n: 0 };
  private barW = 0;
  private pctText!: Phaser.GameObjects.Text;
  private cont: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Load');
  }

  private pick = -1; // schermata scelta (nel preload: sul telefono si caricano solo le sue foto)

  preload() {
    // verso la partita solo le foto di questa schermata: le foto dei menu la partita le toglie subito (freeMenuImages), e
    // aspettarle qui teneva i giocatori nuovi fermi prima della mappa (ricerca 13 dicembre 2026: il 30% non arrivava alla mappa)
    const toRun = (this.sys.settings.data as LoadData | undefined)?.next === 'Run';
    if (!toRun) preloadImages(this); // foto dei menu tolte durante la partita: tornano qui (solo quelle mancanti)
    // una schermata diversa dall'ultima vista
    const screens = loading.screens;
    const last = (this.registry.get('lastLoad') as number | undefined) ?? -1;
    let k = Math.floor(Math.random() * screens.length);
    if (k === last) k = (k + 1) % screens.length;
    this.pick = k;
    // telefono: due foto a caso del B-roll, non tutte (memoria: vedi LAZY in images.ts)
    if (LAZY_PHONE) for (const key of Phaser.Utils.Array.Shuffle([...BRIGHT, ...BROLL].filter((key) => LAZY.test(key))).slice(0, 2)) preloadKey(this, key);
    else if (toRun) { preloadKey(this, screens[k].img); for (const key of Phaser.Utils.Array.Shuffle([...BRIGHT, ...BROLL]).slice(0, 3)) preloadKey(this, key); }
  }

  create(d: LoadData) {
    uiCamera(this);
    this.target = d;
    this.launched = this.ready = this.leaving = false;
    this.startAt = -1;
    this.pct = -1;
    this.cont = [];
    const { width, height, portrait: P } = view(this);
    // fino a 0,5: telefono in orizzontale (3 dicembre 2026); in verticale sulla larghezza (7 dicembre 2026: scritte minuscole)
    const s = height > width ? Phaser.Math.Clamp(width / 420, 0.75, 1.2) : Phaser.Math.Clamp(Math.min(width / 1280, height / 720), 0.5, 1.6);
    this.cameras.main.setAlpha(1).setBackgroundColor(0x000000);

    const screens = loading.screens, k = this.pick;
    this.registry.set('lastLoad', k);
    const sc = screens[k];

    // B-roll: la foto della schermata e poi altre (prima le luminose), ognuna con un avvicinamento lentissimo, che sfumano
    const bright = Phaser.Utils.Array.Shuffle(BRIGHT.filter((key) => this.textures.exists(key)));
    const pool = [...bright, ...Phaser.Utils.Array.Shuffle(BROLL.filter((key) => key !== sc.img && this.textures.exists(key)))];
    // prima della partita (Nico, 9 dicembre 2026): una foto a caso tra tutte. Prima le prime tre erano sempre tra le luminose
    // e le altre (il mare, sott'acqua, il faro...) non uscivano mai
    const any = Phaser.Utils.Array.Shuffle([...BRIGHT, ...BROLL].filter((key) => this.textures.exists(key)));
    const reel = d.next === 'Run' && any.length ? any.slice(0, 3) : [bright[0] ?? sc.img, ...pool.filter((key) => key !== bright[0]).slice(0, 2)], slot = (MAX_MS + 1500) / reel.length;
    // verso la partita: le foto dei menu escono subito, tranne quelle di questa schermata. Prima uscivano a caricamento finito
    // e restavano in memoria (~660 MB decodificate) mentre si costruiva la carta: Safari su iPhone chiudeva la scheda e la pagina
    // ripartiva dal menu (feedback del 16 dicembre 2026, "after loading the map it just goes back to main menu")
    if (d.next === 'Run') freeMenuImages(this, [...reel, sc.img]);
    // telefono: a caricamento finito le sue foto escono dalla memoria (la prossima volta se ne caricano altre)
    if (LAZY_PHONE) this.events.once('shutdown', () => { for (const key of [...reel, sc.img]) if (LAZY.test(key) && this.textures.exists(key)) this.textures.remove(key); });
    reel.forEach((key, i) => {
      const img = smoothMotion(this.add.image(width / 2, height / 2, key).setTint(0xc4ccd2).setAlpha(i ? 0 : 1));
      const z = Math.max(width / img.width, height / img.height) * 1.04;
      img.setScale(z);
      this.tweens.add({ targets: img, scale: z * 1.07, duration: slot + 1600, delay: Math.max(0, i * slot - 800), ease: 'Linear' });
      if (i) this.tweens.add({ targets: img, alpha: 1, duration: 1000, delay: i * slot - 500, ease: 'Sine.easeInOut' });
    });
    fade(this, 0, height * 0.35, width, height * 0.65, 0x020407, 0, 0.92);
    fade(this, 0, 0, width * 0.55, height, 0x020407, 0.5, 0, 'h');

    // testo in basso a sinistra: solo il titolo e la prima riga della lore, più piccoli (Nico, 6 dicembre 2026: "troppo testo,
    // UI troppo grande"; prima anche documento, tutte le righe e la citazione)
    const x0 = Math.round((P ? 20 : 56) * s), tw = P ? width - 40 : Math.min(620 * s, width * 0.5);
    const parts: Phaser.GameObjects.Text[] = [];
    parts.push(caps(this, x0, 0, sc.title, 30 * s, 0xf2f5f7, '700').setShadow(0, 2, '#000000', 12, true, true));
    parts.push(this.add.text(x0, 0, sc.lines[0] ?? '', { fontFamily: '"Chakra Petch"', fontSize: `${Math.round(14 * s)}px`, color: '#dfe5ea', resolution: UI(), lineSpacing: 3 }).setWordWrapWidth(tw));
    // impilate dal basso, sopra la barra
    const barY = height - Math.round((P ? 24 : 36) * s);
    let y = barY - 40 * s;
    for (let i = parts.length - 1; i >= 0; i--) {
      const t = parts[i];
      y -= t.height;
      t.setY(y);
      y -= 10 * s;
    }
    const step = 500;
    parts.forEach((t, i) => {
      t.setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, x: { from: t.x + 10 * s, to: t.x }, delay: 250 + i * step, duration: 450, ease: 'Quad.easeOut' });
    });
    this.textEnd = 250 + parts.length * step + 450;
    // niente durata minima (Nico, 9 dicembre 2026, dal feedback "speed the loading screens"): si esce appena la scena dopo è
    // pronta; prima 2,5–5 s per leggere il testo
    this.minMs = 1;

    // barra in fondo a tutta larghezza, percentuale a destra
    this.barW = width - 2 * x0;
    // a tacche come la scheda del reparto in Arsenale (Nico, 29 novembre 2026)
    const bh = Math.max(3, Math.round(4 * s));
    this.barBox = { x: x0, y: barY - bh / 2, h: bh, n: Math.max(10, Math.round(this.barW / (10 * s))) };
    this.barG = this.add.graphics();
    // scritte staccate dalla barra: il tasto Invio prima la toccava (Nico, 6 dicembre 2026: "roba che si sovrappone")
    const ky = barY - 20 * s;
    caps(this, x0, ky, d.next === 'Run' ? 'Loading the map' : 'Loading', 10 * s, 0xaeb8c0, '600').setOrigin(0, 0.5);
    this.pctText = caps(this, x0 + this.barW, ky, '0%', 10 * s, 0xf2f5f7, '600').setOrigin(1, 0.5);
    // a caricamento finito: Invio, continua (si salta anche toccando)
    const label = caps(this, 0, ky, 'Continue', 11 * s, 0xf2f5f7, '600').setOrigin(1, 0.5);
    const kw = keyCap(this, 0, ky, 'Enter', 18 * s, this.cont);
    const right = x0 + this.barW - this.pctText.width - 30 * s;
    label.setX(right);
    // col dito keyCap non crea il tasto (niente Invio sul telefono): prima qui il caricamento andava in errore e il gioco si
    // fermava (Sentry, 7 dicembre 2026: 26 giocatori)
    if (this.cont.length) {
      (this.cont[0] as Phaser.GameObjects.Rectangle).setX(right - label.width - 8 * s - kw);
      (this.cont[1] as Phaser.GameObjects.Text).setX(right - label.width - 8 * s - kw / 2);
    }
    this.cont.push(label);
    for (const o of this.cont) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false);
    this.input.keyboard?.on('keydown-ENTER', () => { if (this.ready && this.startAt >= 0 && this.now - this.startAt >= this.textEnd) this.leave(); });

    // tocco: salta solo quando il documento è scritto e la scena dopo è pronta
    this.add.zone(0, 0, width, height).setOrigin(0).setInteractive().on('pointerup', () => {
      if (this.ready && this.startAt >= 0 && this.now - this.startAt >= this.textEnd) this.leave();
    });
    this.cameras.main.fadeIn(450, 0, 0, 0);

    // la carta serve solo alla campagna: si decodifica al primo caricamento che porta in partita (la base ci arriva senza caricamento)
    // carte della sandbox (Europa, America): file a parte, scaricati qui la prima volta
    const opts = (d.data as { opts?: RunOptions } | undefined)?.opts ?? (this.registry.get('resume') as { opts?: RunOptions } | undefined)?.opts;
    const mapId: MapId = opts?.mission ? opts.mission.map ?? 'europa' : opts?.sandbox?.map ?? 'world'; // le missioni della campagna: carta d'Europa
    this.worldKey = `world-${mapId}`;
    this.needWorld = d.next === 'Run' && !this.registry.get(this.worldKey);
    if (this.needWorld) this.time.delayedCall(200, () => void preloadWorld(mapId).then(() => this.registry.set(this.worldKey, loadWorld(mapId)))); // carta già pronta: solo decodifica
  }

  update(time: number) {
    this.now = time;
    if (this.startAt < 0) this.startAt = time;
    const t = Math.min(1, (time - this.startAt) / this.minMs);
    const shownT = this.launched && !this.ready ? Math.min(t, 0.92) : t;
    const pct = this.leaving ? 100 : Math.floor(shownT * 100);
    if (pct !== this.pct) {
      this.pct = pct;
      const b = this.barBox;
      pips(this.barG.clear(), b.x, b.y, this.barW, b.h, pct / 100, 0xffffff, b.n);
      this.pctText.setText(`${pct}%`);
    }
    const canGo = this.ready && time - this.startAt >= this.textEnd;
    if (canGo && !(this.cont[0] as unknown as Phaser.GameObjects.Components.Visible).visible) for (const o of this.cont) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(true);
    // la scena successiva parte sotto, coperta da questa (che resta in cima)
    if (!this.launched && t > 0.5 && (!this.needWorld || this.registry.get(this.worldKey))) {
      this.launched = true;
      const key = this.target.next;
      this.scene.get(key).events.once('create', () => this.time.delayedCall(50, () => (this.ready = true)));
      this.scene.launch(key, this.target.data);
    }
    if (!this.leaving) this.scene.bringToTop();
    if (this.ready && t >= 1) this.leave();
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    if (this.target.next === 'Run') analytics.funnel('caricato', Math.round((this.now - this.startAt) / 100) / 10); // secondi di caricamento
    this.tweens.add({ targets: this.cameras.main, alpha: 0, duration: 520, ease: 'Quad.easeIn', onComplete: () => this.scene.stop() });
  }
}
