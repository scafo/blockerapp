import { Capacitor } from '@capacitor/core';
// Schermata d'entrata alla Call of Duty: Ghosts (Nico, 29 novembre 2026, terzo riferimento "per la intro e la pagina home"):
// foto grande a tutto schermo col soggetto a destra, marchio grande in alto a sinistra, voci in colonna allineate a destra
// dentro barre oblique scure, quella scelta con la barra chiara sfumata e il tasto Invio accanto, una riga che dice cosa
// c'è dentro sotto le voci, comandi in basso a sinistra. Tasti e carattere alla Halo Infinite (ops.ts). A destra il
// comandante e i lavori in corso in riquadri di vetro. Le voci portano dritte alla base (il caricamento solo prima di una
// campagna). Prima: la carta scura dell'Europa che seguiva il mouse.
import Phaser from 'phaser';
import { analytics } from '../analytics/analytics';
import { hex } from '../config/palette';
import buildingText from '../data/buildings.json';
import { expeditionTimeSec, fmtTime, nextLevel, sandboxOptions, type SandboxConfig } from '../game/camp';
import { randomSeed } from '../map/rng';
import { continueMeta, takeContinue } from '../save/devResume';
import { dailyBest, dailySandbox, dailySeed } from '../online/daily';
import { nextMission } from '../game/mission';
import { techInfo, type TechId } from '../game/tech';
import { feedbackOn, fetchWallet, gemsOn, premiumOn, signedEmail } from '../online/premium';
import { askFeedback } from '../ui/feedbackInput';
import { loadProfile, type Profile } from '../save/storage';
import { RESOURCES } from '../game/resources';
import { coverImage, fade, imagesPacked, preloadImages, smoothMotion, whenImagesPacked } from '../ui/images';
import { lineIcon, loadLineIcons, type LineIcon } from '../ui/lineIcons';
import { body, caps, heading, keyCap, label, OPS, panel, pips, resIcon, tech, value } from '../ui/ops';
import { isDesktop, TOUCH, UI, uiCamera, view } from '../ui/screen';
import { sfx } from '../audio/sfx';
import { audioSettings, onAudioChange, setAudio } from '../audio/engine';
import type { CampData } from './CampScene';
import type { LoadData } from './LoadScene';

const COLD = 0x9fd0f5; // accento freddo (il Lume, i lavori attivi): niente arancione (Nico)
const DIM_OFF = 0x5a636a; // voce chiusa (il Mercato prima della prima campagna)
// foto della home: una a caso a ogni visita, prima le nuove (img/home, Gemini), altrimenti i ritratti dei reparti
const HEROES = ['home-ufficiale', 'home-valle', 'home-costa', 'home-pianura'];
const HERO_FALLBACK = ['u-fanteria', 'u-corazzati', 'u-ricognitori'];
// passando sulle voci la foto cambia con quella della sezione (MW2: ogni modalità la sua immagine)
const ITEM_HERO: Record<string, string> = {
  continue: 'card-sandbox', play: 'card-sandbox', daily: 'card-sandbox', gioca: 'card-campagna', sandbox: 'card-sandbox', multi: 'card-multi', base: 'room-comando-day', friends: 'room-radar-day',
  clans: 'room-radar-day', mercato: 'room-mercato-day',
};

// le stesse sezioni della barra della base, nello stesso ordine (Nico: "che combacino")
/** Grandezza della home: sul telefono si parte da 1280×720 e si scende fino a 0,5 (3 dicembre 2026); sul computer il riferimento
 *  è 1600×900 e si cresce al massimo del 15%, come il resto dell'interfaccia (Nico, 6 dicembre 2026: "la UI troppo grande
 *  nella home", prima fino a 1,6×). */
const homeScale = (W: number, H: number) => H > W
  ? Phaser.Math.Clamp(Math.min(W / 400, H / 820), 0.75, 1.2) // telefono in verticale (Nico, 7 dicembre 2026)
  : isDesktop()
  ? Phaser.Math.Clamp(Math.min(W / 1600, H / 900), 0.5, 1.15)
  : TOUCH && H < 500 ? Phaser.Math.Clamp(Math.min(W / 1000, H / 470), 0.5, 1) // telefono in orizzontale: scritte leggibili
  : Phaser.Math.Clamp(Math.min(W / 1280, H / 720), 0.5, 1.6);

type Item = { key: 'continue' | 'play' | 'daily' | 'gioca' | 'sandbox' | 'multi' | 'base' | 'friends' | 'clans' | 'mercato'; text: string; what: string };
const ITEMS: Item[] = [
  // PLAY diviso in due (Nico, 25 novembre 2026): la campagna contro le IA e il multiplayer, che per ora è solo annunciato
  // ordine Sandbox, Multiplayer, Training (Nico, 7 dicembre 2026, dai dati di PostHog: la Sandbox è la più aperta); la campagna
  // si chiama Training: insegna il gioco una missione alla volta
  { key: 'sandbox', text: 'SANDBOX', what: 'Free play: choose your army, resources and where to drop' },
  // Fronte del Giorno (Nico, 13 dicembre 2026): la riga la scrive create() col tuo record di oggi
  { key: 'daily', text: 'DAILY FRONT', what: '' },
  { key: 'multi', text: 'MULTIPLAYER', what: 'Online matches against other commanders, with a room code' },
  { key: 'gioca', text: 'TUTORIAL', what: '' }, // la riga la scrive create(): la missione che ti aspetta
  // Ricerca e Arsenale tolti, al loro posto Amici e Clan; BASE apre il Centro di Comando (Nico, 9 dicembre 2026)
  { key: 'base', text: 'BASE', what: 'Your Command Center: levels and the power you lead' },
  { key: 'friends', text: 'FRIENDS', what: 'Add friends, see who is online, invite them to a match' },
  { key: 'clans', text: 'CLANS', what: 'Create or join a clan, chat and climb the clan ranking' },
  { key: 'mercato', text: 'MARKET', what: 'Trades, extraction, supplies and Depot' },
];

// PLAY NOW (ricerca 13 dicembre 2026, scelta di Nico "prima voce in più"): chi non ha mai finito una partita trova sopra
// SANDBOX una partita pronta, senza la pagina delle opzioni; le altre voci restano tutte
const PLAY_NOW: Item = { key: 'play', text: 'PLAY NOW', what: 'A 20-minute war on the world map. No setup, straight in' };
const PLAY_NOW_SANDBOX: SandboxConfig = { troops: 500, resources: 200, front: 0, minutes: 20, civ: 'republica', units: ['fanteria', 'ricognitori', 'artiglieria'], level: 0, speed: 1, doctrine: 'none', map: 'world' };

let homeSeen = false;

export class TitleScene extends Phaser.Scene {
  private next!: LoadData;
  private profile!: Profile;
  private sel = 0;
  private rows: { bar: Phaser.GameObjects.Graphics; t: Phaser.GameObjects.Text; off: boolean; x0: number; y: number; w: number; h: number; left?: boolean }[] = [];
  private desc!: Phaser.GameObjects.Text;
  private enter: Phaser.GameObjects.GameObject[] = [];
  private gone = false;
  private items: Item[] = ITEMS;

  constructor() {
    super('Title');
  }

  preload() {
    preloadImages(this, true); // le sue foto; tutte le altre (anche quelle tolte durante la partita) in sottofondo, da create
  }

  create(next: LoadData) {
    // il resto delle foto si scarica mentre si guarda il titolo; andando avanti si aspetta la fine (go)
    // dopo il pacco delle foto (images.ts): prima si scaricherebbero una per una
    void whenImagesPacked().then(() => {
      if (!this.sys.isActive() || this.gone) return; // tasto già premuto: ci pensa go
      preloadImages(this);
      if (this.load.list.size) this.load.start();
    });
    // mai sopra una campagna in corso (Nico, 29 novembre 2026: la home compariva sopra la partita)
    if (this.scene.isActive('Run')) { this.scene.stop(); return; }
    uiCamera(this);
    this.next = next;
    this.profile = loadProfile();
    analytics.setMode(null); // fuori dalla partita
    if (!homeSeen) { homeSeen = true; analytics.funnel('home', Math.round(performance.now() / 100) / 10); } // secondi dall'apertura della pagina
    this.gone = false;
    this.sel = 0;
    this.rows = [];
    this.enter = [];
    const { width: W, height: H } = view(this);
    const s = homeScale(W, H);
    this.cameras.main.setBackgroundColor(0x04070b);
    this.drawHero(W, H);
    // verticale (Nico, 7 dicembre 2026: "metà dei giocatori è sul telefono", prima un cartello chiedeva di girarlo): una colonna
    // sola, comandante in cima, marchio, voci larghe quanto lo schermo, BETA e lavori in fondo
    const V = H > W;
    // velo: scuro a sinistra (marchio e voci), la foto respira a destra; un filo di buio in basso per i comandi
    if (V) {
      fade(this, 0, 0, W, H * 0.75, 0x04070b, 0.85, 0.3);
      fade(this, 0, H * 0.55, W, H * 0.45, 0x04070b, 0.3, 0.92);
    } else {
      fade(this, 0, 0, W * 0.62, H, 0x04070b, 0.92, 0, 'h');
      fade(this, 0, H * 0.7, W, H * 0.3, 0x04070b, 0, 0.75);
      fade(this, 0, 0, W, H * 0.18, 0x04070b, 0.45, 0);
    }

    const low = !V && TOUCH && H < 500; // telefono in orizzontale: margini e spazi stretti, le voci stanno nell'altezza
    const pad = Math.round((V ? 20 : low ? 30 : 64) * s), colW = V ? W - pad : Math.round(400 * s), xR = V ? W - pad : pad + colW;
    const topY = V ? pad + Math.round(52 * s) + 28 * s : pad; // in verticale il comandante sta sopra il marchio
    // marchio grande come il logo di Ghosts, allineato alla colonna delle voci; entra stringendo la spaziatura
    // marchio (Nico, 2 dicembre 2026: "il font della A con il coso della C"): ARCHEON in Oswald alto e stretto e sotto THE LAST
    // FRONT scuro in una fascia chiara piena, come un'etichetta militare; allineati a sinistra sulla colonna delle voci
    let tSize = Math.round((V ? 64 : low ? 60 : 80) * s); // telefono in orizzontale: marchio più basso, le voci ci stanno
    const title = this.add.text(pad, topY, 'ARCHEON', { fontFamily: '"Oswald"', fontSize: `${tSize}px`, fontStyle: '600', color: '#f2f5f7', resolution: UI() })
      .setOrigin(0, 0).setAlpha(0).setShadow(0, 2, '#000000', 12, true, true);
    // verticale (Nico, 7 dicembre 2026: righe fino al bordo destro): marchio e fascia larghi da bordo a bordo
    // (Nico, 7 dicembre 2026, poi: "fai il titolo più piccolo, la finestra è strapiena"): due terzi della larghezza
    const tW = Math.round((W - 2 * pad) * 0.66);
    if (V) {
      title.setLetterSpacing(tSize * 0.06);
      tSize = Math.floor(tSize * tW / title.width);
      title.setFontSize(tSize);
    }
    const by = topY + tSize * 1.14, bx = pad + 2;
    const sub = caps(this, bx + 14 * s, by + 6 * s, 'The last front', 18 * s, 0x0a0d10, '700').setOrigin(0, 0).setAlpha(0);
    sub.setLetterSpacing(11 * s);
    if (V) { // spaziatura che riempie la fascia: l'ultima lettera non ha spazio dopo, si divide su 13 intervalli
      const inner = tW - 2 - 28 * s;
      sub.setLetterSpacing(Math.max(2, 11 * s + (inner - sub.width) / 13));
    }
    const band = this.add.rectangle(bx, by, V ? tW - 2 : sub.width + 28 * s, sub.height + 12 * s, 0xf2f5f7, 1).setOrigin(0).setAlpha(0);
    sub.setDepth(1);
    const sp = { v: tSize * 0.4 };
    title.setLetterSpacing(sp.v);
    this.tweens.add({ targets: [title, band, sub], alpha: 1, duration: 900, delay: 150, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: sp, v: tSize * 0.06, duration: 1300, delay: 150, ease: 'Expo.easeOut', onUpdate: () => title.setLetterSpacing(sp.v) });

    // voci: barre oblique scure, testo allineato a destra (Ghosts); la scelta diventa chiara e sfumata
    this.items = (this.profile.played ?? 0) > 0 || this.profile.runs > 0 ? ITEMS : [PLAY_NOW, ...ITEMS];
    // CONTINUE (ricerca 13 dicembre 2026, autosave): la partita lasciata a metà, in cima
    const cont = continueMeta();
    if (cont) {
      const left = cont.leftMs === null ? 'no time limit' : `${Math.max(1, Math.round(cont.leftMs / 60_000))} min left`;
      this.items = [{ key: 'continue', text: 'CONTINUE', what: `Your last match: ${cont.provinces} provinces, ${left}` }, ...this.items];
    }
    const best = dailyBest();
    ITEMS.find((it) => it.key === 'daily')!.what = best ? `Same map for everyone today. Your best: ${best} provinces` : 'Same map for everyone today, one ranking. 20 minutes';
    const NM = nextMission(this.profile.missions);
    ITEMS.find((it) => it.key === 'gioca')!.what = this.profile.runs === 0 ? 'Learn the game, one mission at a time' : `Next mission: ${NM.title}, ${NM.place}`;
    const gap = Math.round((V ? 6 : 7) * s);
    let y = V ? sub.y + sub.height + 36 * s : low ? sub.y + sub.height + 26 * s : Math.max(sub.y + sub.height + 56 * s, H * 0.3);
    // verticale: le voci si stringono per stare sopra la riga, i lavori e il feedback in fondo (telefoni bassi)
    const vFree = H - pad - 92 * s - 14 * s - 78 * s - 30 * s - y; // lavori, BETA col feedback, riga della voce
    // telefono in orizzontale: voci strette quanto serve per stare sopra la riga del feedback (prima MARKET usciva dal fondo)
    const lFree = H - pad * 0.75 - 22 * s - 30 * s - y;
    const rowH = Math.round(V ? Phaser.Math.Clamp((vFree - 22 * s) / this.items.length - gap, 26 * s, 42 * s) : low ? Phaser.Math.Clamp((lFree - 22 * s) / this.items.length - gap, 22 * s, 34 * s) : 40 * s);
    this.items.forEach((it, i) => {
      const off = false; // il Mercato è aperto da subito (Nico, 4 dicembre 2026: la campagna non è obbligatoria)
      // verticale: barre corte, fino a metà schermo circa (Nico, 7 dicembre 2026: il resto non serviva)
      const x0 = 0, w = V ? Math.round(W * 0.6) : xR - x0;
      const bar = this.add.graphics().setAlpha(0);
      // verticale: scritte a sinistra, sotto il marchio (Nico, 7 dicembre 2026)
      const t = (V ? caps(this, pad + 14 * s, y + rowH / 2, it.text, 19 * s, off ? DIM_OFF : 0xf2f5f7, '600').setOrigin(0, 0.5)
        : caps(this, xR - 26 * s, y + rowH / 2, it.text, 18 * s, off ? DIM_OFF : 0xf2f5f7, '600').setOrigin(1, 0.5)).setAlpha(0);
      this.add.rectangle(x0, y, w + 30 * s, rowH, 0xffffff, 0.001).setOrigin(0)
        .setInteractive({ useHandCursor: !off })
        .on('pointerover', () => this.select(i))
        .on('pointerup', () => { if (!off) this.choose(i); else this.soon(); });
      this.rows.push({ bar, t, off, x0, y, w, h: rowH, left: V });
      this.tweens.add({ targets: [bar, t], alpha: 1, duration: 420, delay: 450 + i * 70, ease: 'Quad.easeOut' });
      y += rowH + gap;
      if (it.key === 'gioca') y += 22 * s; // modi di gioco staccati dalle sezioni della base (Nico, 25 novembre 2026)
    });
    // riga che dice cosa c'è dentro la voce scelta (barretta + corsivo, come Ghosts e Halo)
    this.add.rectangle(pad, y + 14 * s, 3 * s, 16 * s, 0xdfe8ef, 0.9).setOrigin(0, 0.5);
    this.desc = this.add.text(pad + 12 * s, y + 14 * s, '', { fontFamily: '"Chakra Petch"', fontSize: `${Math.round(15 * s)}px`, fontStyle: 'italic', color: '#c9d1d6', resolution: UI() })
      .setOrigin(0, 0.5).setWordWrapWidth(V ? W - 2 * pad - 12 * s : colW + 120 * s);
    const menuBottom = y + 26 * s; // sotto la riga che descrive la voce
    this.time.delayedCall(500, () => this.select(0, true));

    // comandi in basso a sinistra (Ghosts: B Back, Y Set as default)
    const hy = H - pad * 0.75, hints: Phaser.GameObjects.GameObject[] = [];
    let hx = pad;
    for (const [k, txt] of TOUCH ? [] : [['\u2191\u2193', 'Select'], ['Enter', 'Open']] as const) { // col dito niente tasti
      hx += keyCap(this, hx, hy, k, 20 * s, hints) + 8 * s;
      const t = caps(this, hx, hy, txt, 12 * s, 0xc9d1d6).setOrigin(0, 0.5);
      hints.push(t);
      hx += t.width + 28 * s;
    }
    // feedback dei giocatori (Nico, 1 dicembre 2026: "un tasto per mandare del feedback nella home"): dal 9 dicembre 2026 sta
    // dentro il riquadro BETA anche in orizzontale ("feedback lo metterei in beta"); il tasto F resta
    // social (Nico, 9 dicembre 2026: "mettiamo nel gioco anche il link ai social", in basso nella home): in fila coi comandi,
    // in verticale sotto la riga che descrive la voce
    let menuEnd = menuBottom;
    {
      const sy = V ? menuBottom + 26 * s : hy; // in verticale la riga della voce può andare a capo: i social sotto
      let sx = V ? pad : hx;
      for (const [txt, url, icn] of [['TikTok', 'https://www.tiktok.com/@archeonwar', 'tiktok'], ['Instagram', 'https://www.instagram.com/archeonwar', 'instagram']] as const) {
        const ic = lineIcon(this, icn, sx + 8 * s, sy, 16 * s, 0xc9d1d6); // icona del social prima del nome (Nico, 9 dicembre 2026)
        const t = caps(this, sx + 24 * s, sy, txt, 12 * s, 0xc9d1d6).setOrigin(0, 0.5);
        this.add.rectangle(sx - 6 * s, sy, t.x + t.width - sx + 12 * s, 32 * s, 0xffffff, 0.001).setOrigin(0, 0.5)
          .setInteractive({ useHandCursor: true })
          .on('pointerover', () => { t.setColor('#ffffff'); ic.setTint(0xffffff); }).on('pointerout', () => { t.setColor('#c9d1d6'); ic.setTint(0xc9d1d6); })
          .on('pointerup', () => window.open(url, '_blank'));
        sx = t.x + t.width + 24 * s;
      }
      if (V) menuEnd = sy + 18 * s;
    }

    // a destra: comandante in alto (una riga), lavori in corso in fila in basso, così la foto resta libera al centro
    // colonna destra allineata (Nico, 6 dicembre 2026: "allinea meglio gli elementi"): comandante, BETA e lavori larghi uguali,
    // il comandante in cima all'altezza di ARCHEON, accanto il tasto del volume
    const jw = V ? W - 2 * pad : low ? Math.min(Math.round(660 * s), W - xR - pad - 40 * s) : Math.round(660 * s), jx = W - pad - jw, vb = Math.round(52 * s), vgap = 10 * s;
    void loadLineIcons(this, Math.round(48 * UI())).then(() => {
      if (!this.scene.isActive()) return;
      const ty = V ? pad : title.y + (title.height - title.height * 0.74) / 2; // cima delle lettere (non della riga)
      this.drawCommander(jx, ty, jw - vb - vgap, s);
      this.drawVolume(W - pad - vb, ty, vb, s);
      const jb = V ? H - pad : H - pad * 0.75;
      const jh = this.drawJobs(jx, jb, jw, s, V || low); // stretti: nome sopra, stato sotto
      const lh = Math.round((V ? 64 : 84) * s), ly = jb - jh - 14 * s - lh;
      if (!V || ly >= menuEnd) this.drawLume(jx, ly, jw, s, lh); // telefono basso in verticale: senza spazio il riquadro BETA non c'è
    });

    this.cameras.main.fadeIn(600, 0, 0, 0);
    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => this.move(-1));
    kb?.on('keydown-W', () => this.move(-1));
    kb?.on('keydown-DOWN', () => this.move(1));
    kb?.on('keydown-S', () => this.move(1));
    if (feedbackOn) kb?.on('keydown-F', () => { if (!document.getElementById('name-ask')) askFeedback(); });
    kb?.on('keydown-ENTER', () => { if (!document.getElementById('name-ask')) this.choose(this.sel); }); // non mentre si scrive il nome
    // finestra ridimensionata: si ridisegna. Il gancio si toglie quando la home si chiude, altrimenti al primo ridimensionamento
    // ripartiva sopra la Base (Nico, 1 dicembre 2026: "a volte clicchi, la pagina carica nel niente")
    const onResize = () => this.scene.restart(this.next);
    this.scale.once('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
  }

  private hero: Phaser.GameObjects.Image | null = null;
  private heroKey = '';

  /** Foto a tutto schermo col soggetto a destra, che si avvicina piano (una a caso a ogni visita). */
  private drawHero(W: number, H: number) {
    this.hero = null;
    this.heroKey = '';
    const fresh = HEROES.filter((k) => this.textures.exists(k));
    const list = fresh.length ? fresh : HERO_FALLBACK.filter((k) => this.textures.exists(k));
    if (!list.length) return;
    this.setHero(list[Math.floor(Math.random() * list.length)], W, H, !fresh.length);
  }

  /** Cambia la foto di fondo sfumando (la vecchia svanisce sopra la nuova). */
  private setHero(key: string, W: number, H: number, portrait = false) {
    if (key === this.heroKey || !this.textures.exists(key)) return;
    this.heroKey = key;
    const old = this.hero;
    // i ritratti dei reparti (fondo nero, soggetto al centro) vanno spinti a destra; le foto nuove riempiono lo schermo
    const iw = portrait ? W * 0.62 : W, ix = W - iw;
    const img = smoothMotion(coverImage(this, key, ix, 0, iw, H, 0.3).setAlpha(0).setDepth(-10));
    this.hero = img;
    this.tweens.add({ targets: img, alpha: 1, duration: old ? 450 : 1400, ease: 'Quad.easeOut' });
    if (old) this.tweens.add({ targets: old, alpha: 0, duration: 450, ease: 'Quad.easeOut', onComplete: () => old.destroy() });
    // avvicinamento lentissimo attorno al centro della foto
    const cx = ix + iw / 2, cy = H / 2, x0 = img.x, y0 = img.y, s0 = img.scale, z = { k: 1 };
    this.tweens.add({ targets: z, k: 1.06, duration: 26_000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
      onUpdate: () => img.setScale(s0 * z.k).setPosition(cx + (x0 - cx) * z.k, cy + (y0 - cy) * z.k) });
    // il bordo sinistro del ritratto sfuma nel fondo (anche quando la foto si avvicina e si allarga)
    if (portrait) { this.add.rectangle(0, 0, ix, H, 0x04070b).setOrigin(0).setDepth(-9); fade(this, ix - 1, 0, iw * 0.4, H, 0x04070b, 1, 0, 'h').setDepth(-9); }
  }

  /** Fondo dei riquadri a destra: vetro blu notte, filo bianco (Halo). */
  private card(x: number, y: number, w: number, h: number) {
    panel(this.add.graphics(), x, y, w, h, 0.82);
  }

  /** Volume nella home (Nico, 6 dicembre 2026): tocco = audio spento/acceso, icona come nella barra della base. */
  private drawVolume(x: number, y: number, size: number, s: number) {
    this.card(x, y, size, size);
    const ic = lineIcon(this, audioSettings().muted ? 'mute' : 'volume', x + size / 2, y + size / 2, 20 * s, OPS.body);
    this.add.rectangle(x, y, size, size, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerover', () => ic.setTint(OPS.text)).on('pointerout', () => ic.setTint(OPS.body))
      .on('pointerup', () => setAudio({ muted: !audioSettings().muted }));
    const off = onAudioChange(() => ic.setTexture(`li-${audioSettings().muted ? 'mute' : 'volume'}`));
    this.events.once('shutdown', off);
  }

  /** Comandante: ritratto, nome, fronte. Ritorna la y sotto. */
  private drawCommander(x: number, y: number, w: number, s: number): number {
    // una riga sola (Nico: "stringi il comandante, solo icona o nome, e accanto le risorse"): icona e nome a sinistra (aprono il
    // Profilo), le scorte del Deposito a destra
    const h = Math.round(52 * s), p = this.profile, inset = 16 * s;
    this.card(x, y, w, h);
    // estetiche comprate (1 dicembre 2026): il ritratto del comandante al posto dell'icona, l'insegna accanto al nome
    const own = p.cosmetics ?? [], portrait = [...own].reverse().find((c) => c === 'senate' || c === 'throne');
    const ui = lineIcon(this, 'user', x + inset + 9 * s, y + h / 2, 18 * s, OPS.body);
    let nx = x + inset + 26 * s;
    if (portrait && this.textures.exists(`cos-${portrait}`)) {
      ui.setVisible(false);
      const ps = h - 12 * s;
      coverImage(this, `cos-${portrait}`, x + 6 * s, y + 6 * s, ps, ps, 0.3);
      nx = x + 6 * s + ps + 12 * s;
    }
    const nm = heading(this, nx, y + h / 2, p.name || 'Commander', 16 * s).setOrigin(0, 0.5);
    if (own.includes('insignia') && this.textures.exists('cos-insignia')) {
      const is = 26 * s;
      coverImage(this, 'cos-insignia', nm.x + nm.width + 10 * s, y + (h - is) / 2, is, is, 0.5);
    }
    const hit = this.add.rectangle(x, y, nm.x + nm.width + 12 * s - x, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { ui.setTint(OPS.text); }).on('pointerout', () => ui.setTint(OPS.body)).on('pointerup', () => this.go({ open: 'profilo' }));
    void hit;
    let rx = x + w - inset;
    for (const r of [...RESOURCES].reverse()) {
      const t = tech(this, rx, y + h / 2, String(p.stash[r]), 15 * s).setOrigin(1, 0.5);
      resIcon(this, r, t.x - t.width - 11 * s, y + h / 2, 16 * s);
      rx = t.x - t.width - 30 * s;
    }
    // Social (Nico, 9 dicembre 2026: "lo metterei anche lì in alto"): sezione tra il nome e le scorte, divisa da due fili,
    // apre amici e clan nella Sala Radar; barra stretta (telefono) = solo l'icona
    {
      const sx0 = Math.max(nm.x + nm.width, x + w * 0.22) + 18 * s, full = rx + 4 * s - sx0 >= 132 * s;
      // telefono: solo l'icona, senza fili, al centro dello spazio libero tra il nome e le scorte
      const cx0 = nm.x + nm.width + 6 * s, cw = rx + 4 * s - cx0;
      if (full || cw >= 26 * s) {
        const bx = full ? sx0 : cx0, sw = full ? Math.round(132 * s) : cw;
        if (full) this.add.graphics().lineStyle(1, OPS.edge, 0.5).lineBetween(bx, y + 10 * s, bx, y + h - 10 * s).lineBetween(bx + sw, y + 10 * s, bx + sw, y + h - 10 * s);
        const ic = lineIcon(this, 'users', full ? bx + 24 * s : bx + sw / 2, y + h / 2, 17 * s, OPS.body);
        const t = full ? caps(this, bx + 42 * s, y + h / 2, 'Social', 12 * s, 0xc9d1d6, '600').setOrigin(0, 0.5) : null;
        this.add.rectangle(bx, y, sw, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
          .on('pointerover', () => { ic.setTint(OPS.text); t?.setColor('#ffffff'); }).on('pointerout', () => { ic.setTint(OPS.body); t?.setColor('#c9d1d6'); })
          .on('pointerup', () => this.go({ open: 'social' }));
      }
    }
    // le Gemme accanto alle scorte (Nico, 1 dicembre 2026: "mettere le gemme nella barra in alto a destra nella home"); si
    // toccano per aprire il Mercato. Il saldo arriva dal server se si è già entrati, altrimenti un trattino
    if (premiumOn && gemsOn) {
      const t = tech(this, rx, y + h / 2, '0', 15 * s, COLD).setOrigin(1, 0.5);
      const ic = lineIcon(this, 'sparkles', t.x - t.width - 11 * s, y + h / 2, 16 * s, COLD);
      this.add.rectangle(ic.x - 12 * s, y, rx - ic.x + 16 * s, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerup', () => this.go({ open: 'mercato' }));
      void (async () => {
        if (!(await signedEmail())) return;
        const r = await fetchWallet();
        if (r.ok && t.active) { t.setText(String(r.data.lume)); ic.setX(t.x - t.width - 11 * s); }
      })();
    }
    return y + h;
  }

  /** Lavori in corso: cantiere, ricerca, estrazione; nome e stato a sinistra, tempo a destra, barra sotto. Ritorna la y sotto. */
  private drawJobs(x: number, y: number, w: number, s: number, V = false): number {
    const p = this.profile, now = Date.now(), rowH = Math.round((V ? 56 : 64) * s), inset = (V ? 9 : 12) * s;
    const c = p.construction, r = p.research, e = p.expedition;
    const jobs: { ic: LineIcon; name: string; what: string; left: number; total: number; open: CampData['open'] | null }[] = [
      {
        ic: 'hammer', name: 'Construction',
        what: c ? `${buildingText[c.id].name} → level ${p.buildings[c.id] + 1}` : 'Free',
        left: c ? c.until - now : 0, total: c ? (nextLevel(p, c.id)?.timeSec ?? 1) * 1000 : 0, open: null, // la base è il cantiere
      },
      {
        ic: 'flask', name: 'Research',
        what: r ? techInfo(r.id as TechId).name : p.buildings.laboratorio ? 'No project' : 'Needs the Laboratory',
        left: r ? r.until - now : 0, total: r ? techInfo(r.id as TechId).timeSec * 1000 : 0, open: 'ricerca',
      },
      {
        ic: 'truck', name: 'Extraction',
        what: !e ? 'Teams ready' : e.until <= now ? 'Back, collect the spoils' : buildingText.spedizione.kinds[e.kind],
        left: e ? e.until - now : 0, total: e ? expeditionTimeSec(p, e.kind) * 1000 : 0, open: 'estrazione',
      },
    ];
    // tre riquadri in fila sopra il bordo in basso (y = bordo inferiore), titolo spaziato sopra come "NEWS" di Halo
    const gap = 10 * s, tw = (w - gap * (jobs.length - 1)) / jobs.length, th = rowH + 6 * s, top = y - th;
    caps(this, x, top - 8 * s, 'In progress', 12 * s, 0xc9d1d6, '600').setOrigin(0, 1);
    jobs.forEach((j, i) => {
      // riquadro con stato a colpo d'occhio (Nico, 29 novembre 2026: "la barra sotto si può fare meglio"): filo a sinistra del
      // colore dello stato, a destra il tempo grande (o PRONTO / FERMO), sotto cosa si fa e la barra a tacche sempre presente
      const tx0 = x + i * (tw + gap), busy = j.total > 0 && j.left > 0, done = j.total > 0 && !busy, col = busy ? COLD : done ? OPS.gain : OPS.label;
      const g = this.add.graphics();
      const paint = (hover: boolean) => {
        g.clear();
        panel(g, tx0, top, tw, th, hover ? 0.95 : 0.8);
        if (hover) g.lineStyle(2, 0xffffff, 1).strokeRect(tx0 + 1, top + 1, tw - 2, th - 2);
        g.fillStyle(col, 1).fillRect(tx0, top, 3 * s, th);
        pips(g, tx0 + inset, top + th - 14 * s, tw - 2 * inset, Math.max(4, 5 * s), busy ? 1 - j.left / j.total : done ? 1 : 0, col, Math.max(3, Math.round((tw - 2 * inset) / (8 * s))));
      };
      paint(false);
      const ly = top + 20 * s;
      lineIcon(this, j.ic, tx0 + inset + 8 * s, ly, (V ? 16 : 18) * s, busy ? COLD : OPS.body);
      // in verticale il riquadro è stretto: nome sopra, stato (tempo, Ready, Idle) sotto al posto della frase
      if (!V) caps(this, tx0 + inset + 26 * s, ly, j.name, 12 * s, OPS.text, '600').setOrigin(0, 0.5);
      else {
        const nt = caps(this, tx0 + inset + 22 * s, ly, j.name, 11 * s, OPS.text, '600').setOrigin(0, 0.5).setLetterSpacing(1);
        if (nt.width > tw - inset * 2 - 22 * s) nt.setScale((tw - inset * 2 - 22 * s) / nt.width);
      }
      const right = V ? null : busy ? tech(this, tx0 + tw - inset, ly, fmtTime(j.left), 15 * s, COLD) : caps(this, tx0 + tw - inset, ly, done ? 'Ready' : 'Idle', 10 * s, done ? OPS.gain : OPS.label, '700');
      right?.setOrigin(1, 0.5);
      const what = V ? (busy ? fmtTime(j.left) : done ? 'Ready' : 'Idle')
        : busy ? j.what : done ? (j.ic === 'truck' ? 'Collect the spoils' : 'Done, tap to see') : `${j.what}, ${['pick a room', 'start one', 'send them'][i]}`;
      const wt = label(this, tx0 + inset, ly + 20 * s, what, busy ? (V ? COLD : OPS.body) : done ? OPS.gain : OPS.label, (V ? 12 : 11) * s).setOrigin(0, 0.5);
      if (wt.width > tw - 2 * inset) wt.setScale((tw - 2 * inset) / wt.width);
      this.add.rectangle(tx0, top, tw, th, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false))
        .on('pointerup', () => this.go(j.open ? { open: j.open } : {}));
    });
    return th + 30 * s;
  }

  /** Riquadro BETA (Nico, 4 dicembre 2026: "togli il messaggio delle gemme, metti beta, un messaggio che ha senso"). */
  private drawLume(x: number, y: number, w: number, s: number, h = Math.round(84 * s)) {
    if (Capacitor.isNativePlatform()) return; // App Store: niente scritte da versione di prova (regola 2.2)
    const inset = (h < 80 * s ? 14 : 18) * s, small = h < 80 * s;
    { // BETA a sinistra, tasto FEEDBACK chiaro a destra dentro il riquadro (verticale dal 7 dicembre 2026, orizzontale dal 9)
      const g = this.add.graphics();
      g.fillStyle(0x0a1620, 0.85).fillRect(x, y, w, h).lineStyle(1, COLD, 0.6).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      const bw = Math.round(118 * s), bh = Math.round(38 * s), bxx = x + w - inset - bw, byy = y + (h - bh) / 2;
      value(this, x + inset, y + h / 2 - (small ? 1 : 2) * s, 'BETA', (small ? 20 : 26) * s).setOrigin(0, 1).setLetterSpacing(4 * s);
      body(this, x + inset, y + h / 2 + (small ? 3 : 4) * s, small ? 'Things change every day' : 'The game is in testing: things change every day.', (small ? 11 : 12) * s, OPS.body, bxx - x - inset - 8 * s);
      if (!feedbackOn) return;
      const bg = this.add.graphics();
      const paint = (on: boolean) => bg.clear().fillStyle(0xf2f5f7, on ? 1 : 0.92).fillRect(bxx, byy, bw, bh);
      paint(false);
      caps(this, bxx + bw / 2, byy + bh / 2, 'Feedback', 13 * s, 0x0b1622, '700').setOrigin(0.5);
      this.add.rectangle(bxx, byy, bw, bh, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false)).on('pointerup', () => askFeedback());
    }
  }

  /** Barra di una voce: obliqua a destra; scelta = sfumata dal trasparente al bianco con la scritta scura (Ghosts). */
  private drawBar(r: (typeof this.rows)[number], on: boolean) {
    const g = r.bar, { x0, y, w, h } = r, sl = h * 0.45;
    g.clear();
    if (on && r.left) {
      // scritta a sinistra: barra chiara piena, sfuma verso destra
      g.fillGradientStyle(0xe9eef2, 0xe9eef2, 0xe9eef2, 0xe9eef2, 0.95, 0.35, 0.95, 0.35);
      g.fillPoints([{ x: x0, y }, { x: x0 + w, y }, { x: x0 + w - sl, y: y + h }, { x: x0, y: y + h }], true);
    } else if (on) {
      // dal trasparente al chiaro fino a metà, poi pieno sotto la scritta
      const m = x0 + w * 0.42;
      g.fillGradientStyle(0xe9eef2, 0xe9eef2, 0xe9eef2, 0xe9eef2, 0, 0.95, 0, 0.95).fillRect(x0, y, m - x0, h);
      g.fillStyle(0xe9eef2, 0.95).fillPoints([{ x: m, y }, { x: x0 + w, y }, { x: x0 + w - sl, y: y + h }, { x: m, y: y + h }], true);
    } else {
      // scura sfumata da sinistra, filo chiaro solo sul taglio obliquo e sotto (Ghosts)
      g.fillGradientStyle(0x0b1622, 0x0b1622, 0x0b1622, 0x0b1622, 0, 0.62, 0, 0.62);
      g.fillPoints([{ x: x0, y }, { x: x0 + w, y }, { x: x0 + w - sl, y: y + h }, { x: x0, y: y + h }], true);
      g.lineStyle(1, 0xdfe8ef, 0.22).lineBetween(x0 + w, y, x0 + w - sl, y + h).lineBetween(x0 + w * 0.4, y + h - 0.5, x0 + w - sl, y + h - 0.5);
      // la riga sotto continua fino al bordo sinistro sfumando (Nico, 9 dicembre 2026: prima si fermava a metà)
      g.fillGradientStyle(0xdfe8ef, 0xdfe8ef, 0xdfe8ef, 0xdfe8ef, 0, 0.22, 0, 0.22).fillRect(x0, y + h - 1, w * 0.4, 1);
    }
  }

  /** Voce scelta: barra chiara, scritta scura, tasto Invio accanto e la riga che dice cosa c'è dentro. */
  private select(i: number, first = false) {
    if (i === this.sel && !first) return;
    this.sel = i;
    const s = homeScale(view(this).width, view(this).height);
    this.rows.forEach((r, k) => {
      const on = k === i && !r.off;
      this.drawBar(r, on);
      r.t.setColor(hex(r.off ? DIM_OFF : on ? 0x0b1622 : 0xf2f5f7));
    });
    for (const o of this.enter) o.destroy();
    this.enter = [];
    const r = this.rows[i];
    if (!r.off && !TOUCH) keyCap(this, r.x0 + r.w + 10 * s, r.y + r.h / 2, 'Enter', 20 * s, this.enter);
    const it = this.items[i];
    if (!first) this.setHero(ITEM_HERO[it.key], view(this).width, view(this).height);
    this.desc.setText(r.off ? 'Opens after the first campaign' : it.what);
    this.tweens.killTweensOf(this.desc);
    this.desc.setAlpha(0);
    this.tweens.add({ targets: this.desc, alpha: 1, duration: 260, ease: 'Sine.easeOut' });
    if (!first) sfx('click');
  }

  /** Voce chiusa: la riga sotto lampeggia e dice perché. */
  private soon() {
    sfx('click');
    this.tweens.killTweensOf(this.desc);
    this.desc.setAlpha(1);
    this.tweens.add({ targets: this.desc, alpha: { from: 0.2, to: 1 }, duration: 160, yoyo: true, repeat: 2 });
  }

  private move(d: number) {
    this.select((this.sel + d + this.rows.length) % this.rows.length);
  }

  private choose(i: number) {
    if (this.rows[i]?.off) return;
    const k = this.items[i].key;
    analytics.design(['home', k]);
    if (k === 'continue') {
      if (this.gone) return;
      this.gone = true;
      sfx('click');
      void takeContinue().then((resume) => {
        if (!this.sys.isActive()) return;
        if (!resume) { this.gone = false; this.desc.setText('That match could not be loaded'); return; }
        this.registry.set('resume', resume);
        this.cameras.main.fadeOut(350, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Load', { next: 'Run', data: { seed: resume.seed } }));
      });
      return;
    }
    if (k === 'daily') {
      this.next = { next: 'Run', data: { seed: dailySeed(), opts: sandboxOptions(this.profile, dailySandbox()) } };
      return this.go(null);
    }
    if (k === 'play') {
      this.next = { next: 'Run', data: { seed: randomSeed(), opts: sandboxOptions(this.profile, PLAY_NOW_SANDBOX) } };
      return this.go(null);
    }
    // prima volta (o ?seed=): GIOCA va dritto nella campagna come prima
    if (k === 'gioca') return this.go(this.next.next === 'Run' ? null : { open: 'gioca' });
    if (k === 'multi') return this.go({ open: 'multi' });
    if (k === 'sandbox') return this.go({ open: 'sandbox' });
    if (k === 'friends') return this.go({ open: 'social' });
    if (k === 'clans') return this.go({ open: 'clans' });
    this.go(k === 'base' ? { open: 'comando' } : { open: k });
  }

  /** Base (con la pagina da aprire), senza caricamento; null = campagna prevista all'avvio (lì il caricamento resta). */
  private go(open: CampData | null) {
    if (this.gone) return;
    this.gone = true;
    sfx('click');
    const leave = () => {
      this.cameras.main.fadeOut(350, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => (open === null ? this.scene.start('Load', this.next) : this.scene.start('Camp', open)));
    };
    // connessione lenta: foto della base ancora in arrivo, la percentuale sta al posto della frase sotto le voci
    const wait = () => {
      if (!this.load.isLoading()) return leave();
      const show = () => this.desc.setText(`Loading ${Math.round(this.load.progress * 100)}%`);
      show();
      this.load.on('progress', show);
      this.load.once('complete', () => { this.load.off('progress', show); leave(); });
    };
    if (open === null) return leave(); // verso la partita: le foto dei menu non servono (LoadScene carica solo le sue)
    if (imagesPacked()) return wait();
    this.desc.setText('Loading');
    void whenImagesPacked().then(() => {
      if (!this.sys.isActive()) return;
      preloadImages(this);
      if (this.load.list.size) this.load.start();
      wait();
    });
  }
}
