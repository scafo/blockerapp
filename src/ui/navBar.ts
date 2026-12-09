// Barra fissa in alto, uguale su tutte le pagine della base (Nico, 23 novembre 2026: "non ci si può muovere"). Rifatta il 29
// novembre 2026 alla Modern Warfare (secondo riferimento di Nico) con i tasti di Halo: a sinistra il ritorno alla Home in un
// quadratino e il nome della pagina, poi le sezioni fra [Q] ed [E] (si cambiano anche da tastiera), quella aperta piena
// bianca con la scritta scura; a destra scorte, Frammenti, profilo e audio in riquadri sottili.
import Phaser from 'phaser';
import { hex } from '../config/palette';
import { RESOURCES, type Bag } from '../game/resources';
import { audioSettings, onAudioChange } from '../audio/engine';
import { lineIcon } from './lineIcons';
import { OPS, caps, keyCap, resIcon, tech } from './ops';
import { sfx } from '../audio/sfx';
import { gemsOn, premiumOn as payOn } from '../online/premium';

const premiumOn = payOn && gemsOn; // saldo delle Gemme nella barra (spente: 9 dicembre 2026)

export type NavTab = 'gioca' | 'base' | 'friends' | 'clans' | 'mercato';
// Ricerca e Arsenale fuori dalla barra, al loro posto Amici e Clan (Nico, 9 dicembre 2026); BASE apre il Centro di Comando
const TABS: [NavTab, string][] = [['gioca', 'PLAY'], ['base', 'BASE'], ['friends', 'FRIENDS'], ['clans', 'CLANS'], ['mercato', 'MARKET']];
// nome grande della pagina accanto al ritorno (MW2: "MULTIPLAYER")
const TITLE: Record<NavTab, string> = { gioca: 'Tutorial', base: 'Headquarters', friends: 'Radar Room', clans: 'Radar Room', mercato: 'Market' };

export const NAV_H = 64;
export const LUME = 0x9fd0f5; // colore del Lume: la luce fredda

export interface NavOptions {
  onHome: () => void;
  onTab: (t: NavTab) => void;
  onAudio: (x: number, y: number) => void;
  onProfile: () => void;
  /** Sezioni chiuse, col motivo (es. il Mercato prima della prima campagna). */
  locked?: Partial<Record<NavTab, string>>;
  onLocked?: (why: string) => void;
}

export class NavBar {
  readonly h = NAV_H;
  private tabs = new Map<NavTab, { t: Phaser.GameObjects.Text; box: Phaser.GameObjects.Rectangle }>();
  private stash: Phaser.GameObjects.Text[] = [];
  private narrow = false;
  private active: NavTab | null = null;
  private lume!: Phaser.GameObjects.Text;
  private title!: Phaser.GameObjects.Text;
  private minimal = false;
  private phone = false; // telefono in verticale: solo ← col titolo, profilo e audio (schede e scorte non ci stanno)
  private sectionObjs: Phaser.GameObjects.GameObject[] = []; // schede e scorte: nascoste nelle pagine di gioco (setMinimal)
  readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, width: number, private opts: NavOptions) {
    const s = scene, H = NAV_H, cy = H / 2, items: Phaser.GameObjects.GameObject[] = [];
    // schermi più stretti (portatili): sezioni e scorte più compatte, così niente si accavalla
    const tight = width < 1360, tabSize = tight ? 13 : 14, resStep = tight ? 86 : 100;
    // dove iniziano le scorte (da destra: audio, profilo, Gemme se accese, poi le tre risorse)
    const resLeft = width - 20 - 40 - 8 - 40 - (premiumOn ? 8 + 96 : 0) - 8 - RESOURCES.length * resStep;
    items.push(s.add.rectangle(0, 0, width, H, 0x05090e, 0.9).setOrigin(0).setInteractive(),
      s.add.rectangle(0, H - 1, width, 1, OPS.edge, 0.18).setOrigin(0));
    // ritorno alla Home: chevron in un quadratino col filo, poi il nome della pagina
    const bs = 34, bx = 20, bg = s.add.graphics();
    const paintBack = (on: boolean) => bg.clear().fillStyle(0xffffff, on ? 0.95 : 0.04).fillRect(bx, cy - bs / 2, bs, bs).lineStyle(1.5, OPS.edge, on ? 1 : 0.6).strokeRect(bx + 0.75, cy - bs / 2 + 0.75, bs - 1.5, bs - 1.5);
    paintBack(false);
    const bi = lineIcon(s, 'back', bx + bs / 2, cy, 18, OPS.text);
    items.push(bg, bi, s.add.rectangle(bx, cy - bs / 2, bs, bs, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { paintBack(true); bi.setTint(0x0b1622); }).on('pointerout', () => { paintBack(false); bi.setTint(OPS.text); })
      .on('pointerup', () => { sfx('click'); opts.onHome(); }));
    this.title = caps(s, bx + bs + 16, cy, 'Headquarters', tight ? 20 : 24, OPS.text, '600').setOrigin(0, 0.5);
    items.push(this.title);
    // sezioni fra [Q] ed [E]
    const tabsFrom = items.length;
    const names = TABS.map(([k, name]) => [k, name, caps(s, 0, cy, name, tabSize, opts.locked?.[k] ? 0x4c555c : OPS.label, '600').setOrigin(0.5)] as const);
    const tabsW = names.reduce((a, [, , t]) => a + t.width + 32, 0);
    let x = bx + bs + 16 + (tight ? 230 : 290);
    // se le sezioni arriverebbero sulle scorte (test del 2 dicembre 2026: a 1024, e a 1440 con le Gemme accese, le scorte
    // coprivano ARSENAL, MARKET o il tasto E): niente nome della pagina qui (la pagina ha il suo titolo grande) né i tasti
    // Q/E disegnati (funzionano lo stesso), e le sezioni partono subito dopo la freccia
    const narrow = x + 18 + 14 + tabsW + 10 + 18 > resLeft - 12;
    this.narrow = narrow;
    this.title.setVisible(!narrow);
    if (narrow) x = bx + bs + 16;
    else x += keyCap(s, x, cy, 'Q', 18, items) + 14;
    for (const [k, , t] of names) {
      const off = !!opts.locked?.[k];
      const w = t.width + 28;
      const box = s.add.rectangle(x, cy, w, 30, 0xffffff, 0).setOrigin(0, 0.5);
      t.setX(x + w / 2);
      const hit = s.add.rectangle(x, 0, w, H, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => { if (!off && this.active !== k) t.setColor(hex(OPS.text)); })
        .on('pointerout', () => { if (!off && this.active !== k) t.setColor(hex(OPS.label)); })
        .on('pointerup', () => this.pick(k));
      this.tabs.set(k, { t, box });
      items.push(box, t, hit);
      x += w + 4;
    }
    if (!narrow) keyCap(s, x + 10, cy, 'E', 18, items);
    this.sectionObjs.push(...items.slice(tabsFrom));
    const kb = s.input.keyboard;
    kb?.on('keydown-Q', () => this.step(-1));
    kb?.on('keydown-E', () => this.step(1));
    // audio all'estremo destro, profilo accanto, poi Frammenti e scorte: ogni cosa nel suo riquadro sottile
    const frame = (x0: number, w: number) => s.add.rectangle(x0, cy, w, 36, 0xffffff, 0.03).setOrigin(0, 0.5).setStrokeStyle(1, OPS.edge, 0.35);
    const ax = width - 20 - 40;
    const ai = lineIcon(s, audioSettings().muted ? 'mute' : 'volume', ax + 20, cy, 20, OPS.body);
    items.push(frame(ax, 40), ai, s.add.rectangle(ax, cy - 18, 40, 36, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerup', () => opts.onAudio(ax + 20, H)));
    const offA = onAudioChange(() => ai.setTexture(`li-${audioSettings().muted ? 'mute' : 'volume'}`));
    s.events.once('shutdown', offA);
    const px = ax - 8 - 40;
    const pi = lineIcon(s, 'user', px + 20, cy, 20, OPS.body);
    items.push(frame(px, 40), pi, s.add.rectangle(px, cy - 18, 40, 36, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerover', () => pi.setTint(OPS.text)).on('pointerout', () => pi.setTint(OPS.body))
      .on('pointerup', () => { sfx('click'); opts.onProfile(); }));
    // Frammenti, la moneta speciale: si tocca per andare al Mercato (solo se gli acquisti sono accesi)
    const lx = premiumOn ? px - 8 - 96 : px, resFrom = items.length;
    this.lume = tech(s, lx + 36, cy, '—', 17, LUME).setOrigin(0, 0.5).setVisible(premiumOn);
    if (premiumOn) items.push(frame(lx, 96), lineIcon(s, 'sparkles', lx + 18, cy, 20, LUME), this.lume, s.add.rectangle(lx, cy - 18, 96, 36, 0xffffff, 0.001).setOrigin(0)
      .setInteractive({ useHandCursor: true }).on('pointerup', () => opts.onTab('mercato')));
    const sw = RESOURCES.length * resStep;
    let sx = resLeft;
    items.push(frame(sx, sw));
    for (const r of RESOURCES) {
      items.push(resIcon(s, r, sx + 20, cy, 20));
      const t = tech(s, sx + 36, cy, '0', 17).setOrigin(0, 0.5);
      this.stash.push(t);
      items.push(t);
      sx += resStep;
    }
    this.sectionObjs.push(this.lume, ...items.slice(resFrom));
    this.root = s.add.container(0, 0, items).setDepth(60);
    this.phone = width < 600;
    if (this.phone) this.setMinimal(false);
  }

  /** Clic o tasto su una sezione: chiusa = il motivo, aperta = ci si va. */
  private pick(k: NavTab) {
    if (this.opts.locked?.[k]) { this.opts.onLocked?.(this.opts.locked[k]!); return; }
    sfx('click');
    this.opts.onTab(k);
  }

  /** Q/E: sezione prima o dopo (salta le chiuse). */
  private step(d: number) {
    if (this.minimal) return;
    if (document.getElementById('name-ask')) return; // non mentre si scrive il nome
    const open = TABS.map(([k]) => k).filter((k) => !this.opts.locked?.[k]);
    if (!open.length) return;
    const i = this.active ? open.indexOf(this.active) : -1;
    this.pick(open[(i + d + open.length) % open.length]);
  }

  /** Sezione aperta (null = nessuna, es. una stanza che non è nella barra). */
  setActive(t: NavTab | null, title?: string) {
    this.active = t;
    if (t || title) this.title.setText((title ?? TITLE[t!]).toUpperCase());
    for (const [k, { t: txt, box }] of this.tabs) {
      const on = k === t, off = !!this.opts.locked?.[k];
      txt.setColor(hex(off ? 0x4c555c : on ? 0x0b1622 : OPS.label));
      box.setFillStyle(0xffffff, on ? 0.95 : 0);
    }
  }

  /**
   * Pagine di gioco (Campagna, Sandbox, Multiplayer; Nico, 28 novembre 2026): via schede e scorte, restano ← col titolo,
   * profilo e audio.
   */
  setMinimal(on: boolean) {
    this.minimal = on;
    const hide = on || this.phone;
    this.title.setVisible(hide || !this.narrow); // senza schede il nome della pagina c'è sempre posto
    for (const o of this.sectionObjs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(hide ? false : o !== this.lume || premiumOn);
  }

  /** Testi delle scorte (la scena li fa scorrere al rientro da una campagna). */
  stashTexts(): Phaser.GameObjects.Text[] {
    return this.stash;
  }

  /** Testo del saldo delle Gemme (la scena ci fa volare sopra le Gemme ricevute). */
  lumeText(): Phaser.GameObjects.Text {
    return this.lume;
  }

  /** Saldo del Lume (null = non ancora entrato col proprio account). */
  setLume(n: number | null) {
    this.lume.setText(n === null ? '—' : String(n));
  }

  setStash(b: Bag) {
    RESOURCES.forEach((r, i) => this.stash[i]?.setText(String(b[r])));
  }
}
