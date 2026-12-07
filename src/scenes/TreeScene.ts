// Albero della ricerca: è la pagina RICERCA (rami Esercito, Logistica, Economia, Difesa, La Caduta) e la pagina ARSENALE
// (ramo Armamenti), aperte subito dalla barra della base (Nico, 23 novembre 2026: "si dovrebbe vedere subito l'albero, ogni
// immagine cliccabile che ti fa vedere tutti i perk"). Sta sotto la barra fissa della CampScene, che resta cliccabile; a
// destra la scheda della ricerca scelta. Usa lo stesso profilo della CampScene (che chiude le ricerche finite e salva).
import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { PALETTE, hex } from '../config/palette';
import buildingText from '../data/buildings.json';
import { buildBlock, fmtTime, nextLevel, startBuild, unitBoosts } from '../game/camp';
import { UNITS, unitInfo } from '../game/units';
import { BRANCHES, TECH_IDS, researchBlock, startResearch, techInfo, type ResearchBlock, type TechId } from '../game/tech';
import { RESOURCES } from '../game/resources';
import { analytics } from '../analytics/analytics';
import { saveProfile, type BuildingId, type Profile } from '../save/storage';
import { Button } from '../ui/Button';
import { coverImage, fade, techImage, preloadImages } from '../ui/images';
import { lineIcon } from '../ui/lineIcons';
import { BRANCH_ICON } from '../ui/icons';
import { FONT_MONO, textStyle } from '../ui/style';
import { uiCamera, view } from '../ui/screen';
import { OPS, caps, heading, icon, label as monoLabel, panel, pips, resIcon, tech } from '../ui/ops';
import { RESOURCE_INFO } from '../game/resources';
import type { Resource } from '../config/balance';
import { activeCiv } from '../game/camp';
import { CIV_IDS, civInfo } from '../game/civs';
import type { CivId } from '../config/balance';
import type { UnitType } from '../config/balance';

import { unitVideo, unitVideoUrl } from '../ui/unitVideo';
import { drawUnitSymbol } from '../ui/unitSymbols';

// Albero alla Civilization/XCOM (Nico: "più pulito, più icone, niente puntini"): carte scure con l'immagine della ricerca
// a sinistra (generata con Draw Things), nome e stato con icona; collegamenti a linea piena, più chiari se già fatti.
const BLUE = 0x070b10, CYAN = 0x8a949a;
const NW = 236, NH = 84, GX = 40, GY = 22; // carte grandi: l'immagine si legge
let LABEL_W = 104; // colonna dei nomi dei rami (più stretta in verticale)

// righe dell'Arsenale, una per reparto (Nico: "diviso per categoria, a destra si migliora"); l'ordine segue tech.*.row
const ARS_ROWS = ['Infantry', 'Scouts', 'Artillery', 'Armoured vehicles', 'Engineers', 'Gunboat', 'Unique unit', 'All units']; // 'Air support' tolto con le abilità

const LOCK: Record<ResearchBlock, string> = {
  done: 'Completed', nolab: 'needs the Laboratory', lab: 'higher Laboratory', arsenale: 'higher Arsenal',
  prev: 'first the linked research', busy: 'another research under way', cost: 'not enough resources',
};

export interface TreeHost {
  profile: Profile;
  openBuilding(id: BuildingId): void;
  refreshAfterTree(): void;
  treeClosed(): void;
}

const TOP = 64; // altezza della barra fissa della base (NAV_H)
const DETAIL_W = 420; // scheda della ricerca scelta, a destra
const UNIQUE_ROW = 6; // riga dell'unità unica nell'Arsenale (BALANCE.tech.unica)

export class TreeScene extends Phaser.Scene {
  private host!: TreeHost;
  private sel: TechId | 'room' = TECH_IDS[0]; // 'room' = la stanza (Arsenale o Laboratorio), migliorabile da qui
  private content!: Phaser.GameObjects.Container;
  private labels!: Phaser.GameObjects.Container; // nomi dei rami: seguono lo scorrimento verticale, restano a sinistra
  private detail!: Phaser.GameObjects.Container;
  private area = { x: 0, y: 0, w: 0, h: 0 };
  private size = { w: 0, h: 0 };
  private drag: { x: number; y: number; cx: number; cy: number } | null = null;
  private moved = false;
  private key = '';
  private acc = 0;
  private header!: Phaser.GameObjects.Text;
  private ids: TechId[] = TECH_IDS; // ricerche di questa pagina
  private rowOf = new Map<number, number>(); // riga nel bilancio → riga compatta della pagina
  private mode: 'ricerca' | 'arsenale' = 'ricerca';
  private maskG!: Phaser.GameObjects.Graphics;
  private detailBg!: Phaser.GameObjects.Graphics;
  private detailOpen = true;
  private videoOpen = false; // Arsenale: il video del reparto si apre dalla barra sottile sotto la foto
  private upBtn!: Button;
  private lvlText!: Phaser.GameObjects.Text; // livello della stanza accanto al titolo, con le tacche sotto
  private lvlPips!: Phaser.GameObjects.Graphics;
  private roomSee = 0; // livello della stanza in anteprima nella scheda (0 = quello attuale)
  private other: CivId | null = null; // Arsenale: unità unica di un'altra potenza aperta nella scheda (solo da guardare)
  private dw = DETAIL_W;
  private P = false; // telefono in verticale (7 dicembre 2026): albero a tutta larghezza, la scheda si apre sopra a tutto schermo
  private detailBlock!: Phaser.GameObjects.Rectangle; // larghezza della scheda a destra: l'Arsenale la allarga per la foto del reparto

  constructor() {
    super('Tree');
  }

  preload() {
    preloadImages(this); // foto dei menu tolte durante la partita: tornano qui (solo quelle mancanti)
  }

  create(data: { mode?: 'ricerca' | 'arsenale' }) {
    uiCamera(this);
    this.host = this.scene.get('Camp') as unknown as TreeHost;
    const p = this.host.profile;
    const { width, height } = view(this);
    this.mode = data.mode ?? 'ricerca';
    const arsenal = this.mode === 'arsenale';
    this.P = height > width;
    this.dw = this.P ? width - 8 : arsenal ? 390 : DETAIL_W; // scheda del reparto un po' più stretta (Nico, 29 novembre 2026)
    // abilità (Ricognizione aerea, Bombardamento) tolte dall'Arsenale (Nico, 5 dicembre 2026): in partita non ci sono più
    this.ids = TECH_IDS.filter((id) => (BALANCE.tech[id].branch === 'armamenti') === arsenal && !(arsenal && BALANCE.tech[id].ability));
    [...new Set(this.ids.map((id) => BALANCE.tech[id].row))].sort((a, b) => a - b).forEach((r, i) => this.rowOf.set(r, i));
    // Arsenale: una fila per ogni unità unica (Nico, 29 novembre 2026: "una fila per ogni truppa"): la tua nella riga dell'unica,
    // le altre tre subito sotto; le righe dopo scendono di tre
    if (arsenal) { const u = this.rowOf.get(UNIQUE_ROW); if (u !== undefined) for (const [r, i] of this.rowOf) if (i > u) this.rowOf.set(r, i + 3); }
    LABEL_W = this.P ? (arsenal ? 84 : 48) : 120; // nomi dei rami (Ricerca, in verticale solo l'icona) o dei reparti (Arsenale)
    this.add.rectangle(0, TOP, width, height - TOP, BLUE, 1).setOrigin(0).setInteractive();
    coverImage(this, arsenal ? 'room-arsenale' : 'room-laboratorio', 0, TOP, width, height - TOP, 0.5).setAlpha(0.22);
    // testata: titolo della sezione, stato, la stanza che decide fin dove si arriva (si tocca per migliorarla)
    const title = caps(this, this.P ? 16 : 28, TOP + (this.P ? 16 : 22), arsenal ? 'Arsenal' : 'Research', this.P ? 26 : 36, OPS.text, '700'); // maiuscolo spaziato (Halo)
    this.header = monoLabel(this, this.P ? 16 : 30, TOP + (this.P ? 96 : 74), '', CYAN, 11);
    if (this.P) this.header.setWordWrapWidth(width - 32);
    // la stanza si migliora da qui, nella scheda a destra (Nico: "Laboratorio e Arsenale integrati meglio, non serve una
    // schermata a parte"): il tasto apre la scheda della stanza al posto di un'altra pagina
    this.upBtn = new Button(this, '', 150, 36, () => {
      this.sel = 'room';
      if (!this.detailOpen) this.setDetailOpen(true);
      this.draw();
    }, 12);
    // livello della stanza accanto al titolo (Nico: "il bottone del livello buttato lì in mezzo"): livello, tacche, tasto
    // verticale: livello e tacche sotto il titolo, tasto a destra
    const lx = this.P ? 16 : 28 + title.width + 36;
    this.lvlText = caps(this, lx, TOP + (this.P ? 58 : 26), '', 11, 0xc9d1d6, '600');
    this.lvlPips = this.add.graphics();
    this.upBtn.setPosition(this.P ? width - 16 - 150 : lx + 190, TOP + (this.P ? 54 : 25));

    // area dell'albero (si trascina) e scheda della ricerca scelta a destra
    const top = TOP + (this.P ? 124 : 108);
    this.area = { x: 0, y: top, w: this.P ? width : width - this.dw - 16, h: height - top - 16 };
    const rows = this.rowOf.size + (arsenal ? 3 : 0), cols = Math.max(...this.ids.map((id) => BALANCE.tech[id].col)) + 1;
    this.size = { w: LABEL_W + cols * (NW + GX) + 24, h: rows * (NH + GY) + 24 };
    this.content = this.add.container(0, this.area.y);
    this.labels = this.add.container(0, this.area.y);
    this.maskG = this.make.graphics({}, false);
    this.content.setMask(this.maskG.createGeometryMask());
    this.labels.setMask(this.maskG.createGeometryMask());
    // scheda della ricerca scelta: si chiude con la X (Nico: "che si possano chiudere i dettagli") e si riapre toccando una carta
    // verticale: sotto la scheda un fondo pieno che ferma i tocchi (le carte dell'albero restano dietro)
    this.detailBlock = this.add.rectangle(0, TOP, width, height - TOP, BLUE, 0.97).setOrigin(0).setInteractive().setVisible(false);
    this.detailBg = this.add.graphics();
    const dx = this.P ? 4 : width - this.dw - 8, dy = TOP + (this.P ? 8 : 16);
    panel(this.detailBg, dx, dy, this.dw - 8 + (this.P ? 8 : 0), height - dy - 16, 0.94);
    this.detail = this.add.container(dx, dy);
    this.setDetailOpen(!this.P);

    // selezione iniziale: la ricerca in corso (se è di questa pagina), o la prima disponibile
    const cur = p.research?.id as TechId | undefined;
    this.sel = (cur && this.ids.includes(cur) ? cur : undefined) ?? this.ids.find((id) => !researchBlock(p, id))
      ?? this.ids.find((id) => !p.techs.includes(id)) ?? this.ids[0];
    this.draw();
    // si parte sempre dall'inizio dell'albero (prima si spostava sulla scelta e la prima carta restava fuori); la scelta è a destra
    this.setPan(0, this.area.y);

    // trascina per spostarti, rotella per scorrere
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      const x = ptr.x / (this.cameras.main.zoom), y = ptr.y / this.cameras.main.zoom;
      if (y < this.area.y || y > this.area.y + this.area.h) return;
      if (this.P && this.detailOpen) return; // scheda aperta sopra l'albero
      this.drag = { x, y, cx: this.content.x, cy: this.content.y };
      this.moved = false;
    });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!this.drag || !ptr.isDown) return;
      const x = ptr.x / this.cameras.main.zoom, y = ptr.y / this.cameras.main.zoom;
      if (Math.hypot(x - this.drag.x, y - this.drag.y) > 6) this.moved = true;
      this.setPan(this.drag.cx + x - this.drag.x, this.drag.cy + y - this.drag.y);
    });
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => this.setPan(this.content.x - dx, this.content.y - dy));
    this.input.keyboard?.on('keydown-ESC', () => this.close(true));
  }

  update(_t: number, delta: number) {
    this.acc -= delta;
    if (this.acc > 0) return;
    this.acc = 250;
    const p = this.host.profile;
    const k = this.stateKey();
    const r = p.research;
    this.header.setText(r ? `Under way: ${techInfo(r.id).name}, ${fmtTime(r.until - Date.now())}`
      : 'One research at a time, in real time. Tap a card to see it.').setColor(hex(r ? PALETTE.allerta : CYAN));
    if (k !== this.key || r || p.construction) this.draw();
  }

  /** Apre o chiude la scheda a destra; chiusa, l'albero prende tutta la larghezza. */
  private setDetailOpen(open: boolean) {
    const { width } = view(this);
    this.detailOpen = open;
    this.detailBg.setVisible(open);
    this.detail.setVisible(open);
    this.detailBlock.setVisible(open && this.P);
    this.upBtn.setVisible(!(open && this.P)); // verticale: il tasto della testata non resta sopra la scheda
    this.area.w = open && !this.P ? width - this.dw - 16 : width;
    this.maskG.clear().fillRect(this.area.x, this.area.y, this.area.w, this.area.h);
    this.setPan(this.content.x, this.content.y);
  }

  private setPan(x: number, y: number) {
    const minX = Math.min(0, this.area.w - this.size.w), minY = Math.min(0, this.area.h - this.size.h);
    this.content.setPosition(Phaser.Math.Clamp(x, minX, 0), this.area.y + Phaser.Math.Clamp(y - this.area.y, minY, 0));
    this.labels.setY(this.content.y);
  }

  private pos(id: TechId) {
    const t = BALANCE.tech[id];
    return { x: LABEL_W + t.col * (NW + GX), y: 12 + (this.rowOf.get(t.row) ?? 0) * (NH + GY) };
  }

  private stateKey() {
    const p = this.host.profile;
    return `${p.techs.length}:${p.research?.id ?? ''}:${p.construction?.id ?? ''}:${p.buildings.arsenale}:${p.buildings.laboratorio}:${RESOURCES.map((r) => p.stash[r]).join(',')}:${this.sel}:${this.other}:${activeCiv(p)}`;
  }

  private draw() {
    const p = this.host.profile;
    this.key = this.stateKey();
    const room = this.room(), lvl = p.buildings[room], max = BALANCE.camp.buildings[room].length;
    const building = p.construction?.id === room;
    this.lvlText.setText(`Level ${lvl} of ${max}`);
    this.lvlPips.clear();
    pips(this.lvlPips, this.lvlText.x, this.lvlText.y + 20, this.P ? 130 : 170, 8, lvl / max, building ? PALETTE.allerta : OPS.text, max);
    this.upBtn.setLabel(building ? 'BUILDING' : lvl < max ? 'UPGRADE' : 'DETAILS');
    this.content.removeAll(true);
    this.labels.removeAll(true);
    const g = this.add.graphics();
    this.content.add(g);
    this.labels.add(this.add.rectangle(0, 0, LABEL_W - 8, this.size.h, BLUE, 0.94).setOrigin(0));
    // fasce dei rami con il nome a sinistra
    const rowsOf = new Map<string, number[]>();
    for (const id of this.ids) {
      const t = BALANCE.tech[id];
      (rowsOf.get(t.branch) ?? rowsOf.set(t.branch, []).get(t.branch)!).push(this.rowOf.get(t.row) ?? 0);
    }
    let band = 0;
    for (const [branch, rows] of rowsOf) {
      const r0 = Math.min(...rows), r1 = Math.max(...rows);
      const y0 = 12 + r0 * (NH + GY) - GY / 2, y1 = 12 + r1 * (NH + GY) + NH + GY / 2;
      band++;
      // ramo: la sua icona sopra il nome (prima "Ramo 1", "Ramo 2"…)
      const my = (y0 + y1) / 2;
      if (this.mode === 'ricerca') {
        this.labels.add(icon(this, BRANCH_ICON[branch] ?? 'ui-ricerca', this.P ? 20 : 26, this.P ? my : my - 14, 20, OPS.text));
        if (!this.P) this.labels.add(heading(this, 14, my + 4, BRANCHES[branch], 14).setWordWrapWidth(LABEL_W - 24));
      }
      if (band > 1) g.lineStyle(1, 0xffffff, 0.08).lineBetween(LABEL_W - 8, y0, this.size.w, y0);
    }
    // Arsenale: una fascia per reparto con il suo nome a sinistra
    if (this.mode === 'arsenale') {
      for (const [r, i] of this.rowOf) {
        const y0 = 12 + i * (NH + GY);
        const own = r === UNIQUE_ROW ? unitInfo(BALANCE.civs[activeCiv(this.host.profile)].unit as UnitType).name : ARS_ROWS[r] ?? '';
        this.labels.add(heading(this, this.P ? 8 : 14, y0 + NH / 2, own, this.P ? 11 : 14).setOrigin(0, 0.5).setWordWrapWidth(LABEL_W - (this.P ? 12 : 24)));
        if (i > 0) g.lineStyle(1, 0xffffff, 0.08).lineBetween(LABEL_W - 8, y0 - GY / 2, this.size.w, y0 - GY / 2);
        if (r !== UNIQUE_ROW) continue;
        // le unità uniche delle altre potenze, una fila ciascuna, col nome a sinistra
        this.othersOf().forEach((c, k) => {
          const yk = y0 + (k + 1) * (NH + GY);
          this.labels.add(heading(this, this.P ? 8 : 14, yk + NH / 2, unitInfo(BALANCE.civs[c].unit as UnitType).name, this.P ? 11 : 14, OPS.label).setOrigin(0, 0.5).setWordWrapWidth(LABEL_W - (this.P ? 12 : 24)));
          g.lineStyle(1, 0xffffff, 0.08).lineBetween(LABEL_W - 8, yk - GY / 2, this.size.w, yk - GY / 2);
        });
      }
      this.drawIssued(g);
    }
    // collegamenti: dalla ricerca richiesta a quella che sblocca
    for (const id of this.ids) {
      const b = this.pos(id);
      for (const r of BALANCE.tech[id].req.filter((q) => this.ids.includes(q))) {
        const a = this.pos(r);
        const done = p.techs.includes(r);
        const x0 = a.x + NW, y0 = a.y + NH / 2, x1 = b.x, y1 = b.y + NH / 2, mx = x1 - GX / 2;
        // linea piena: chiara se la ricerca richiesta è fatta, tenue se no
        g.lineStyle(done ? 1.5 : 1, 0xffffff, done ? 0.7 : 0.22).strokePoints([{ x: x0, y: y0 }, { x: mx, y: y0 }, { x: mx, y: y1 }, { x: x1, y: y1 }], false);
      }
    }
    for (const id of this.ids) this.drawNode(id, g);
    this.children.bringToTop(this.upBtn); // sopra le carte scorse sotto la testata
    this.drawDetail();
  }

  private drawNode(id: TechId, g: Phaser.GameObjects.Graphics) {
    const p = this.host.profile;
    const t = techInfo(id), { x, y } = this.pos(id);
    const block = researchBlock(p, id);
    const running = p.research?.id === id;
    const done = block === 'done';
    const locked = block === 'prev' || block === 'arsenale' || block === 'lab' || block === 'nolab';
    // carta: fondo scuro, immagine a sinistra; filo bianco se scelta, ambra se in corso, barretta verde se fatta
    const sel = id === this.sel && !this.other;
    g.fillStyle(0x111a22, 0.94).fillRect(x, y, NW, NH);
    g.lineStyle(sel ? 2 : 1, sel ? 0xffffff : running ? PALETTE.allerta : OPS.edge, sel ? 1 : running ? 1 : locked ? 0.2 : 0.5).strokeRect(x + 0.5, y + 0.5, NW - 1, NH - 1);
    const art = this.art(id, true); // la carta mostra sempre la tua unità, anche con quella di un'altra potenza aperta nella scheda
    const img = coverImage(this, art, x + 1, y + 1, NH - 2, NH - 2, 0.45).setTint(locked ? 0x5d666e : 0xffffff);
    if (done) g.fillStyle(OPS.gain, 1).fillRect(x + NW - 4, y + 1, 3, NH - 2);
    const name = heading(this, x + NH + 10, y + 10, t.unique ? unitInfo(BALANCE.civs[activeCiv(p)].unit as UnitType).name : t.name, 15, locked ? OPS.label : OPS.text).setWordWrapWidth(NW - NH - 16).setLineSpacing(-2);
    // stato: icona + parola (fatta, in corso, bloccata dal livello, tempo che serve)
    const [sicon, sub, scol] = running ? ['ui-tempo', fmtTime(p.research!.until - Date.now()), PALETTE.allerta]
      : done ? ['ui-spunta', 'Done', OPS.gain]
        : block === 'arsenale' ? ['ui-lucchetto', `Arsenal lv. ${t.arsenale}`, OPS.label] : block === 'lab' || block === 'nolab' ? ['ui-lucchetto', `Laboratory lv. ${Math.min(t.tier ?? 1, 3)}`, OPS.label]
          : block === 'prev' ? ['ui-lucchetto', 'Previous ones first', OPS.label] : ['ui-tempo', fmtTime(t.timeSec * 1000), block === 'cost' ? PALETTE.ko : OPS.body];
    const ic = icon(this, sicon, x + NH + 16, y + NH - 15, 12, scol);
    const subT = monoLabel(this, x + NH + 28, y + NH - 15, sub, scol, 10).setOrigin(0, 0.5);
    const hit = this.add.rectangle(x, y, NW, NH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      // la maschera nasconde le carte scorse fuori dall'area ma non il loro tocco: fuori dall'area non valgono
      const py = ptr.y / this.cameras.main.zoom;
      if (this.moved || py < this.area.y || py > this.area.y + this.area.h) return;
      this.sel = id;
      this.other = null;
      if (!this.detailOpen) this.setDetailOpen(true);
      this.draw();
    });
    const node = [img, ic, name, subT, hit];
    this.content.add(node);
    if (t.unique) this.drawOthers(g, x, y);
  }

  /**
   * Le unità uniche delle altre tre potenze accanto alla tua (Nico, 29 novembre 2026: "mostrale tutte"): si guardano, ma si
   * hanno solo guidando quella potenza dal Centro di Comando.
   */
  private othersOf(): CivId[] {
    const mine = activeCiv(this.host.profile);
    return CIV_IDS.filter((c) => c !== mine);
  }

  private drawOthers(g: Phaser.GameObjects.Graphics, x0: number, y0: number) {
    this.othersOf().forEach((c, k) => {
      const x = x0, y = y0 + (k + 1) * (NH + GY), u = BALANCE.civs[c].unit as UnitType, on = this.other === c;
      g.fillStyle(0x111a22, 0.94).fillRect(x, y, NW, NH);
      g.lineStyle(on ? 2 : 1, on ? 0xffffff : OPS.edge, on ? 1 : 0.2).strokeRect(x + 0.5, y + 0.5, NW - 1, NH - 1);
      const hit = this.add.rectangle(x, y, NW, NH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', (ptr: Phaser.Input.Pointer) => {
        const py = ptr.y / this.cameras.main.zoom;
        if (this.moved || py < this.area.y || py > this.area.y + this.area.h) return;
        this.sel = 'unica' as TechId;
        this.other = c;
        if (!this.detailOpen) this.setDetailOpen(true);
        this.draw();
      });
      this.content.add([coverImage(this, `u-${u}`, x + 1, y + 1, NH - 2, NH - 2, 0.45).setTint(0x5d666e),
        heading(this, x + NH + 10, y + 10, unitInfo(u).name, 15, OPS.label).setWordWrapWidth(NW - NH - 16).setLineSpacing(-2),
        icon(this, 'ui-lucchetto', x + NH + 16, y + NH - 15, 12, OPS.label),
        monoLabel(this, x + NH + 28, y + NH - 15, `Lead ${civInfo(c).name}`, OPS.label, 10).setOrigin(0, 0.5), hit]);
    });
  }

  /**
   * Scheda a destra. Se il contenuto esce sotto la scheda (finestra bassa: a 1024×576 il tasto START RESEARCH finiva sotto il
   * bordo, test del 2 dicembre 2026) la si ridisegna con la foto più bassa di quanto sporge.
   */
  private drawDetail() {
    this.detailShrink = 0;
    this.drawDetailOnce();
    const H = view(this).height - TOP - 32;
    // il filo della scheda (alto quanto lei) non conta
    const bottom = Math.max(0, ...this.detail.list.map((o) => (o as unknown as { getBounds?: () => Phaser.Geom.Rectangle }).getBounds?.())
      .filter((b) => b && b.height < H - 20).map((b) => b!.bottom)) - this.detail.y;
    if (bottom > H - 6) {
      this.detailShrink = bottom - (H - 6);
      this.drawDetailOnce();
      this.detailShrink = 0;
    }
  }

  /** Quanto abbassare la foto della scheda perché il resto ci stia (lo decide drawDetail). */
  private detailShrink = 0;
  private shrunk(h: number) { return Math.max(48, h - this.detailShrink); }

  /** Scheda della ricerca scelta, a destra: immagine grande, nome, cosa dà, frammento della Caduta, costo, tasto. */
  private drawDetailOnce() {
    const p = this.host.profile;
    this.detail.removeAll(true);
    if (this.sel === 'room') { this.drawRoom(); return; }
    if (this.mode === 'arsenale') { this.drawUnitDetail(); return; }
    const t = techInfo(this.sel), block = researchBlock(p, this.sel);
    const W = this.dw - 8, IN = 20, w = W - 2 * IN, ih = this.shrunk(Math.round(w * 0.56));
    const items: Phaser.GameObjects.GameObject[] = [];
    const top = IN + ih; // dove finisce la foto e iniziano i testi
    // foto tenuta sulla parte alta, dove stanno testa e volto (Nico, 5 dicembre 2026: "immagini più centrate"; a 0,45 la testa usciva dal riquadro)
    items.push(coverImage(this, this.art(this.sel), IN, IN, w, ih, 0.2), this.add.rectangle(IN, IN, w, ih, 0, 0).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.5));
    items.push(monoLabel(this, IN, top + 16, BRANCHES[t.branch], CYAN, 10));
    const name = heading(this, IN, top + 34, t.name, 24).setWordWrapWidth(w);
    items.push(name);
    let y = name.y + name.height + 10;
    const desc = this.add.text(IN, y, t.desc, textStyle(14, PALETTE.carta, false)).setWordWrapWidth(w);
    items.push(desc);
    y = desc.y + desc.height + 12;
    if (t.lore) {
      const lore = this.add.text(IN, y, block === 'done' ? `«${t.lore}»` : 'Unlocks a fragment of the archive of the Fall.', textStyle(12, block === 'done' ? PALETTE.tenue : OPS.label, false)).setWordWrapWidth(w);
      items.push(lore);
      y = lore.y + lore.height + 12;
    }
    this.drawNeeds(items, IN, y, w);
    const x = this.add.image(W - 22, 22, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(OPS.body).setInteractive({ useHandCursor: true })
      .on('pointerover', () => x.setTint(OPS.text)).on('pointerout', () => x.setTint(OPS.body)).on('pointerup', () => this.setDetailOpen(false));
    items.push(this.add.circle(W - 22, 22, 15, 0x05080d, 0.8), x);
    this.detail.add(items);
  }

  /** Cosa serve e il tasto per avviare la ricerca (o perché non si può), da (x, y) largo w. */
  private drawNeeds(items: Phaser.GameObjects.GameObject[], IN: number, y: number, w: number, compact = false) {
    const p = this.host.profile, t = techInfo(this.sel as TechId), block = researchBlock(p, this.sel as TechId), running = p.research?.id === this.sel;
    const where = t.arsenale !== undefined ? `Arsenal lv. ${t.arsenale}` : `Laboratory lv. ${Math.min(t.tier ?? 1, 3)}`;
    // cosa serve: spunta verde o croce rossa per ogni requisito, così si capisce subito cosa manca
    const lvlOk = t.arsenale !== undefined ? p.buildings.arsenale >= t.arsenale : p.buildings.laboratorio >= Math.min(t.tier ?? 1, 3);
    const checks: [boolean, string, Resource?][] = [[lvlOk, where], ...t.req.map((r) => [p.techs.includes(r), `First: ${techInfo(r).name}`] as [boolean, string])];
    for (const r of RESOURCES) if (t.cost[r]) checks.push([p.stash[r] >= t.cost[r], this.costText(t.cost[r], p.stash[r], r), r]);
    checks.push([!p.research || running, p.research && !running ? `Laboratory busy: ${techInfo(p.research.id).name}` : 'No other research under way']);
    if (block !== 'done' && compact) {
      // compatta (Arsenale, scheda stretta): la durata accanto al titolo, le risorse in una riga sola (rosse se mancano), poi
      // solo le condizioni non risorse, una riga ciascuna
      items.push(monoLabel(this, IN, y, 'What you need', OPS.label, 10),
        monoLabel(this, IN + w, y, `Duration ${fmtTime(t.timeSec * 1000)}`, OPS.label, 10).setOrigin(1, 0));
      y += 20;
      let cx = IN;
      for (const r of RESOURCES) {
        if (!t.cost[r]) continue;
        const ok = p.stash[r] >= t.cost[r];
        items.push(resIcon(this, r, cx + 8, y + 8, 15));
        const tx = monoLabel(this, cx + 20, y + 8, t.cost[r].toLocaleString('en-US'), ok ? OPS.text : OPS.loss, 11).setOrigin(0, 0.5);
        items.push(tx);
        cx = tx.x + tx.width + 16;
      }
      y += 22;
      checks.filter(([, , res]) => !res).forEach(([ok, txt]) => {
        items.push(icon(this, ok ? 'ui-spunta' : 'ui-chiudi', IN + 6, y + 7, 11, ok ? OPS.gain : OPS.loss),
          monoLabel(this, IN + 20, y + 7, txt, ok ? OPS.body : OPS.loss, 10).setOrigin(0, 0.5));
        y += 19;
      });
      y += 8;
    } else if (block !== 'done') {
      items.push(monoLabel(this, IN, y, 'What you need', OPS.label, 10));
      y += 22;
      checks.forEach(([ok, txt, res]) => {
        // le risorse con la loro icona, come nelle pagine delle stanze
        if (res) items.push(resIcon(this, res, IN + 34, y + 8, 15));
        items.push(icon(this, ok ? 'ui-spunta' : 'ui-chiudi', IN + 8, y + 8, 12, ok ? OPS.gain : OPS.loss),
          monoLabel(this, IN + (res ? 48 : 24), y + 8, txt, ok ? OPS.body : OPS.loss, 11).setOrigin(0, 0.5));
        y += 24;
      });
      items.push(icon(this, 'ui-tempo', IN + 8, y + 8, 12, OPS.label), monoLabel(this, IN + 24, y + 8, `Duration ${fmtTime(t.timeSec * 1000)}`, OPS.label, 11).setOrigin(0, 0.5));
      y += 36;
    }
    if (block === null) {
      const btn = new Button(this, 'START RESEARCH', w, compact ? 44 : 52, () => {
        if (!startResearch(p, this.sel as TechId, Date.now())) return;
        analytics.design(['ricerca', 'avvia', this.sel]);
        analytics.resources('sink', t.cost, 'ricerca', this.sel);
        saveProfile(p);
        this.host.refreshAfterTree();
        this.draw();
      }, 17);
      btn.setPosition(IN, y).setPrimary();
      items.push(btn);
    } else {
      items.push(heading(this, IN + w / 2, y + 26, running ? `Under way, ${fmtTime(p.research!.until - Date.now())}` : LOCK[block],
        16, running ? PALETTE.allerta : block === 'done' ? OPS.gain : OPS.label).setOrigin(0.5));
    }
  }

  /**
   * Scheda del reparto nell'Arsenale (Nico, 29 novembre 2026): larga, la foto intera del soldato in alto con "Guardalo in
   * azione" grande sul fondo della foto, sotto a sinistra nome e statistiche, a destra cosa serve e il tasto. Un
   * potenziamento dice di chi è ("Artillery upgrade") e nelle barre si vedono le tacche che aggiunge.
   */
  private drawUnitDetail() {
    const id = this.sel as TechId, t = techInfo(id), O = this.other;
    const { height } = view(this), W = this.dw - 8, H = height - TOP - 32, IN = 20, w = W - 2 * IN;
    const type = this.unitOf(id), url = type ? unitVideoUrl(type) : undefined;
    const items: Phaser.GameObjects.GameObject[] = [];
    const IH = this.shrunk(Math.min(Math.round(W * 0.57), Math.round(H * 0.42)));
    if (url && this.videoOpen) items.push(unitVideo(this, url, 0, 0, W, IH));
    else {
      const img = this.add.image(0, 0, this.art(id)).setOrigin(0), iw = img.width, ihh = img.height;
      const sc = Math.max(W / iw, IH / ihh), cw = W / sc, ch = IH / sc, cx = Phaser.Math.Clamp(iw * 0.5 - cw / 2, 0, iw - cw), cy = (ihh - ch) * 0.15;
      img.setScale(sc).setCrop(cx, cy, cw, ch).setPosition(-cx * sc, -cy * sc);
      items.push(img);
    }
    items.push(fade(this, 0, IH * 0.55, W, IH * 0.45 + 1, 0x0b1622, 0, 1), fade(this, 0, 0, W, 70, 0x05080d, 0.5, 0));
    // sotto la foto: di chi è (a sinistra) e il video, piccolo (a destra) (Nico: "watch in action molto più piccolo o sotto")
    const kicker = O ? `Unique unit of ${civInfo(O).name}` : t.unique ? `Unique unit of ${civInfo(activeCiv(this.host.profile)).name}` : t.boost ? `${ARS_ROWS[t.row] ?? ''} upgrade` : ARS_ROWS[t.row] ?? '';
    items.push(monoLabel(this, IN, IH + 14, kicker, CYAN, 10).setOrigin(0, 0.5));
    if (url) {
      const open = this.videoOpen, bt = monoLabel(this, W - IN, IH + 14, open ? 'Hide video' : 'Watch in action', OPS.text, 10).setOrigin(1, 0.5);
      const bi = open ? icon(this, 'ui-chiudi', bt.x - bt.width - 10, IH + 14, 9, OPS.text) : lineIcon(this, 'play', bt.x - bt.width - 10, IH + 14, 11, OPS.text);
      const bw = bt.width + 30, bar = this.add.rectangle(W - IN - bw + 8, IH + 3, bw, 22, 0x05080d, 0.8).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.5);
      bar.setInteractive({ useHandCursor: true })
        .on('pointerover', () => bar.setStrokeStyle(1, 0xffffff, 1)).on('pointerout', () => bar.setStrokeStyle(1, OPS.edge, 0.5))
        .on('pointerup', () => { this.videoOpen = !this.videoOpen; this.drawDetail(); });
      items.push(bar, bi, bt);
    }
    const uname = O || t.unique ? unitInfo(type!).name : t.name;
    const name = tech(this, IN, IH + 30, uname, 28).setWordWrapWidth(w);
    items.push(name);
    let y = name.y + name.height + 12;
    y = this.drawStats(items, IN, y, w);
    const desc = this.add.text(IN, y + 2, O || t.unique ? unitInfo(type!).desc : t.desc, textStyle(13, PALETTE.carta, false)).setWordWrapWidth(w);
    items.push(desc);
    y = desc.y + desc.height + 14;
    if (O) {
      // unità di un'altra potenza: si ha solo guidandola
      items.push(icon(this, 'ui-lucchetto', IN + 6, y + 8, 12, OPS.label),
        monoLabel(this, IN + 22, y + 8, `Lead ${civInfo(O).name} in the Command Center to get it`, OPS.label, 11).setOrigin(0, 0.5));
    } else this.drawNeeds(items, IN, y, w, true);
    // filo della scheda sopra la foto (prima la foto copriva il bordo in alto)
    items.push(this.add.rectangle(0.75, 0.75, W - 1.5, H - 1.5, 0, 0).setOrigin(0).setStrokeStyle(1.5, OPS.edge, 0.6));
    const x = this.add.image(W - 22, 22, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(OPS.body).setInteractive({ useHandCursor: true })
      .on('pointerover', () => x.setTint(OPS.text)).on('pointerout', () => x.setTint(OPS.body)).on('pointerup', () => this.setDetailOpen(false));
    items.push(this.add.circle(W - 22, 22, 15, 0x05080d, 0.8), x);
    this.detail.add(items);
  }

  /**
   * Scheda del reparto in stile dati (Nico, mockup del 24 novembre: "le statistiche del personaggio così sono molto fighe"):
   * vita, danni e costo con barra a tacche e puntini di guida, chi batte e chi teme. Numeri coi potenziamenti già fatti; se la
   * carta scelta è un potenziamento non ancora fatto, accanto il valore dopo ("→").
   */
  /** Reparto di una carta dell'Arsenale (sblocco, potenziamento o unità della potenza), se c'è. */
  private unitOf(id: TechId | 'room'): UnitType | undefined {
    if (id === 'room') return undefined;
    const t = techInfo(id);
    return t.unit ?? t.boost?.unit ?? (t.unique ? BALANCE.civs[this.other ?? activeCiv(this.host.profile)].unit as UnitType : undefined);
  }

  private drawStats(items: Phaser.GameObjects.GameObject[], x: number, y: number, w: number): number {
    const p = this.host.profile, t = techInfo(this.sel as TechId);
    const type = this.unitOf(this.sel as TechId);
    if (!type) return y;
    const U = BALANCE.units[type], now = unitBoosts(p.techs)[type] ?? { hp: 1, atk: 1, cost: 1 };
    const after = t.boost && !p.techs.includes(t.id) ? unitBoosts([...p.techs, t.id])[type]! : null;
    const max = { hp: Math.max(...UNITS.map((u) => BALANCE.units[u.id].hp)), atk: Math.max(...UNITS.map((u) => BALANCE.units[u.id].attack)), cost: Math.max(...UNITS.map((u) => BALANCE.units[u.id].cost)) };
    const mono = (tx: number, ty: number, txt: string, col: number) => this.add.text(tx, ty, txt, { fontFamily: FONT_MONO, fontSize: '12px', color: hex(col) }).setOrigin(0, 0.5);
    // ogni barra: tacche del reparto base nel suo colore, quelle dei potenziamenti già fatti chiare, quelle che aggiunge il
    // potenziamento scelto vuote col bordo verde (Nico: "mostrare nella barra le tacchette che migliorano rispetto al primo")
    const rows: [string, number, number, number, number | null, number, string][] = [
      ['HEALTH', U.hp, U.hp * now.hp, max.hp * 1.44, after && U.hp * after.hp, OPS.gain, ''],
      ['DAMAGE', U.attack, U.attack * now.atk, max.atk * 1.44, after && U.attack * after.atk, 0x8fd3e8, ''],
      ['TROOPS', U.cost, U.cost * now.cost, max.cost, after && U.cost * after.cost, 0xc8ccce, ''],
    ];
    const g = this.add.graphics();
    items.push(g);
    y += 4;
    // etichetta, barra e valore allineati al bordo destro (Nico: "perché health ha i puntini dopo": via i puntini di guida)
    const LW = 70, BX = x + LW, VW = 84, N = 20, BW = w - LW - VW, tw = BW / N;
    for (const [lab, v0, v, m, nv, col, unit] of rows) {
      items.push(mono(x, y + 6, lab, OPS.label));
      const base = Math.max(1, Math.round((v0 / m) * N)), on = Math.max(1, Math.round((v / m) * N)), next = nv === null ? on : Math.round((nv / m) * N);
      for (let k = 0; k < N; k++) {
        const tx = BX + k * tw;
        if (k < Math.min(on, next)) g.fillStyle(k < base ? col : 0xffffff, 1).fillRect(tx, y, tw - 1, 12);
        else if (k < next) g.lineStyle(1, OPS.gain, 1).strokeRect(tx + 0.5, y + 0.5, tw - 2, 11);
        else if (k < on) g.fillStyle(col, 0.35).fillRect(tx, y, tw - 1, 12); // il costo che il potenziamento toglie
        else for (let d = 0; d < 2; d++) for (let e = 0; e < 3; e++) g.fillStyle(OPS.label, 0.5).fillRect(tx + 1 + d * 3, y + 2 + e * 4, 1, 1);
      }
      const up = nv !== null && Math.round(nv) !== Math.round(v);
      if (up) items.push(mono(x + w, y + 6, `-> ${Math.round(nv!)}`, OPS.gain).setOrigin(1, 0.5));
      items.push(mono(x + w - (up ? 44 : 0), y + 6, `${Math.round(v)}${unit}`, OPS.body).setOrigin(1, 0.5));
      y += 20;
    }
    // chi batte e chi teme col segno del reparto come sulla mappa (Nico, 29 novembre 2026), accanto il nome corto
    const beats = unitInfo(type).beats.filter((u) => BALANCE.units[u as UnitType]) as UnitType[];
    const fears = UNITS.filter((u) => u.beats.includes(type) && BALANCE.units[u.id] && !['legionari', 'guardia', 'prototipo', 'infiltrati'].includes(u.id)).map((u) => u.id as UnitType);
    const symRow = (lab: string, list: UnitType[], col: number) => {
      items.push(mono(x, y + 8, lab, OPS.label));
      let sx = BX;
      if (!list.length) items.push(mono(sx, y + 8, '—', col));
      for (const u of list) {
        const sg = this.add.graphics().setPosition(sx + 11, y + 8).setScale(0.62);
        drawUnitSymbol(sg, u, true, col);
        const nt = mono(sx + 24, y + 8, unitInfo(u).short.toUpperCase(), col);
        items.push(sg, nt);
        sx = nt.x + nt.width + 12;
      }
      y += 22;
    };
    symRow('BEATS', beats, OPS.text);
    symRow('FEARS', fears, OPS.loss);
    void w;
    return y + 8;
  }

  /** La Fanteria c'è già: prima carta della sua riga, senza ricerca (a destra i suoi potenziamenti). */
  private drawIssued(g: Phaser.GameObjects.Graphics) {
    const x = LABEL_W, y = 12;
    g.fillStyle(0x111a22, 0.94).fillRect(x, y, NW, NH);
    g.lineStyle(1, OPS.edge, 0.5).strokeRect(x + 0.5, y + 0.5, NW - 1, NH - 1);
    g.fillStyle(OPS.gain, 1).fillRect(x + NW - 4, y + 1, 3, NH - 2);
    const first = this.ids.find((id) => BALANCE.tech[id].row === 0 && BALANCE.tech[id].col === 1);
    if (first) g.lineStyle(this.host.profile.techs.includes(first) ? 1.5 : 1, 0xffffff, this.host.profile.techs.includes(first) ? 0.7 : 0.22).lineBetween(x + NW, y + NH / 2, x + NW + GX, y + NH / 2);
    this.content.add([coverImage(this, 'u-fanteria', x + 1, y + 1, NH - 2, NH - 2, 0.45),
      heading(this, x + NH + 10, y + 10, 'Infantry', 15),
      icon(this, 'ui-spunta', x + NH + 16, y + NH - 15, 12, OPS.gain),
      monoLabel(this, x + NH + 28, y + NH - 15, 'Standard issue', OPS.gain, 10).setOrigin(0, 0.5)]);
  }

  private room(): BuildingId {
    return this.mode === 'arsenale' ? 'arsenale' : 'laboratorio';
  }

  /** Scheda della stanza: cosa fa adesso, cosa apre il prossimo livello, cosa serve, e il tasto per metterla in cantiere. */
  private drawRoom() {
    const p = this.host.profile, room = this.room(), T = buildingText[room], lvl = p.buildings[room], n = T.levels.length;
    const W = this.dw - 8, IN = 20, w = W - 2 * IN, ih = this.shrunk(Math.round(w * (n > 3 ? 0.3 : 0.38))), now = Date.now();
    const c = p.construction, building = c?.id === room, next = nextLevel(p, room);
    // foto della stanza al livello scelto nella lista (anteprima), altrimenti a quello attuale: base, migliorata, finale
    const base = room === 'arsenale' ? 'room-arsenale-day' : 'room-lab-day', seeL = this.roomSee || lvl;
    const stage = seeL >= n ? `${base}-max` : seeL >= Math.ceil(n / 2) ? `${base}-meta` : base;
    const photo = this.textures.exists(stage) ? stage : this.textures.exists(base) ? base : room === 'arsenale' ? 'room-arsenale' : 'room-laboratorio';
    const items: Phaser.GameObjects.GameObject[] = [
      coverImage(this, photo, IN, IN, w, ih, 0.5),
      this.add.rectangle(IN, IN, w, ih, 0, 0).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.5),
      monoLabel(this, IN, IN + ih + 16, `Room, level ${lvl} of ${n}`, CYAN, 10),
      heading(this, IN, IN + ih + 34, T.name, 24),
    ];
    let y = IN + ih + 72;
    // cosa apre un livello: le carte di questa pagina che chiedono proprio quel livello
    const opens = (l: number) => this.ids.filter((id) => {
      const t = BALANCE.tech[id];
      return room === 'arsenale' ? t.arsenale === l : Math.min(t.tier ?? 1, 3) === l;
    }).map((id) => techInfo(id).name);
    // tutti i livelli della stanza (Nico, 2 dicembre 2026: "non si possono vedere i livelli in laboratorio"): fatti con la spunta,
    // il prossimo acceso, gli altri spenti; ognuno dice cosa apre, e toccandolo la foto mostra la stanza a quel livello
    if (this.roomSee) items.push(monoLabel(this, IN + 8, IN + ih - 28, `Preview, level ${this.roomSee}`, 0x9fd0f5, 11).setBackgroundColor('#05080d').setPadding(6, 3, 6, 3));
    const lg = this.add.graphics();
    items.push(lg);
    for (let l = 1; l <= n; l++) {
      const done = l <= lvl, nxt = l === lvl + 1, seen = this.roomSee === l, col = done ? OPS.body : nxt ? OPS.text : OPS.label;
      const t = this.add.text(IN + 30, y, `Level ${l}: ${opens(l).join(', ') || '—'}`, textStyle(12, col, false)).setWordWrapWidth(w - 34).setMaxLines(2);
      const rh = Math.max(24, t.height + 8);
      if (nxt || seen) lg.lineStyle(seen ? 2 : 1, seen ? 0x5c98e8 : 0xffffff, seen ? 1 : 0.6).strokeRect(IN - 4, y - 4, w + 8, rh);
      if (done) items.push(icon(this, 'ui-spunta', IN + 10, y + 7, 12, OPS.gain));
      else items.push(monoLabel(this, IN + 10, y + 7, String(l), nxt ? OPS.text : OPS.label, 11).setOrigin(0.5));
      items.push(t, this.add.zone(IN - 4, y - 4, w + 8, rh).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerup', () => { this.roomSee = seen ? 0 : l; this.draw(); }));
      y += rh + 2;
    }
    y += 10;
    if (building) {
      items.push(monoLabel(this, IN, y, `Under construction, level ${lvl + 1}`, PALETTE.allerta, 10));
      y += 20;
      items.push(heading(this, IN, y + 4, fmtTime(c!.until - now), 26, PALETTE.allerta));
    } else if (next) {
      const block = buildBlock(p, room);
      const checks: [boolean, string, Resource?][] = RESOURCES.filter((r) => next.cost[r] > 0).map((r) => [p.stash[r] >= next.cost[r], this.costText(next.cost[r], p.stash[r], r), r]);
      checks.push([!c, c ? `Construction busy: ${buildingText[c.id].name}` : 'Construction free']);
      if (block === 'comando') checks.push([false, `Command Center lv. ${lvl}`]);
      items.push(monoLabel(this, IN, y, 'What you need', OPS.label, 10));
      y += 22;
      checks.forEach(([ok, txt, res]) => {
        // le risorse con la loro icona, come nelle pagine delle stanze
        if (res) items.push(resIcon(this, res, IN + 34, y + 8, 15));
        items.push(icon(this, ok ? 'ui-spunta' : 'ui-chiudi', IN + 8, y + 8, 12, ok ? OPS.gain : OPS.loss),
          monoLabel(this, IN + (res ? 48 : 24), y + 8, txt, ok ? OPS.body : OPS.loss, 11).setOrigin(0, 0.5));
        y += 24;
      });
      items.push(icon(this, 'ui-tempo', IN + 8, y + 8, 12, OPS.label), monoLabel(this, IN + 24, y + 8, `Duration ${fmtTime(next.timeSec * 1000)}`, OPS.label, 11).setOrigin(0, 0.5));
      y += 36;
      if (!block) {
        const btn = new Button(this, `UPGRADE: ${fmtTime(next.timeSec * 1000)}`, w, 52, () => {
          if (!startBuild(p, room, Date.now())) return;
          analytics.design(['accampamento', 'costruisci', room], lvl + 1);
          analytics.resources('sink', next.cost, 'edificio', room);
          saveProfile(p);
          this.host.refreshAfterTree();
          this.draw();
        }, 17);
        btn.setPosition(IN, y).setPrimary();
        items.push(btn);
      } else {
        items.push(heading(this, IN + w / 2, y + 26, block === 'busy' ? 'Construction busy' : block === 'comando' ? 'Needs the Command Center' : 'Not enough resources', 16, OPS.label).setOrigin(0.5));
      }
    } else {
      items.push(icon(this, 'ui-spunta', IN + 8, y + 10, 14, OPS.gain), heading(this, IN + 26, y + 10, 'Maximum level reached', 16, OPS.gain).setOrigin(0, 0.5));
    }
    const x = this.add.image(W - 22, 22, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(OPS.body).setInteractive({ useHandCursor: true })
      .on('pointerover', () => x.setTint(OPS.text)).on('pointerout', () => x.setTint(OPS.body)).on('pointerup', () => this.setDetailOpen(false));
    items.push(this.add.circle(W - 22, 22, 15, 0x05080d, 0.8), x);
    this.detail.add(items);
  }

  /** Costo di una risorsa nelle liste "Cosa serve": quantità, nome e quanto ne hai. */
  private costText(need: number, have: number, r: Resource): string {
    return `${need.toLocaleString('en-US')} ${RESOURCE_INFO[r].name.toLowerCase()}, you have ${have.toLocaleString('en-US')}`;
  }

  /** Immagine della ricerca: il reparto o l'abilità che sblocca, l'unità della tua potenza, o l'oggetto della ricerca. */
  private art(id: TechId, card = false): string {
    // (Nico, 2 dicembre 2026: la carta della Republican Guard prendeva la foto dell'unità di un'altra potenza appena guardata)
    if (this.other && id === 'unica' && !card) return `u-${BALANCE.civs[this.other].unit}`;
    return techImage(this, id, activeCiv(this.host.profile));
  }


  /** Chiude l'albero; `toBase` = si torna alla base (ESC), altrimenti la base apre un'altra pagina. */
  private close(toBase: boolean) {
    this.host.refreshAfterTree();
    if (toBase && this.scene.isActive('Camp')) this.host.treeClosed(); // solo con la base sotto (mai durante una campagna)
    this.scene.stop();
  }
}
