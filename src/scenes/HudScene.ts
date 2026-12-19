import { sfx } from '../audio/sfx';
import { audioSettings, onAudioChange } from '../audio/engine';
import { openAudioPanel } from '../ui/audioPanel';
import Phaser from 'phaser';
import { FONT_TECH } from '../ui/style';
import { BALANCE, type AbilityType, type Resource, type UnitType, type WorkId } from '../config/balance';
import { PALETTE, TERRAIN_VIEW, WORK_VIEW, hex } from '../config/palette';
import { BUILDABLE, NEUTRAL, ME, WORKS, type DiploWhat, type Objective, type Outcome, type RunState, type VictoryReason } from '../game/RunState';
import { techInfo } from '../game/tech';
import { WORK_NAME, workDesc } from '../ui/workIcons';
import { buzz } from '../ui/haptics';
import { FACTION_INFO, majorCount, majorIds } from '../game/factions';
import civText from '../data/civs.json';
import { RESOURCES, RESOURCE_INFO, bagTotal, type Bag } from '../game/resources';
import { EventCard } from '../ui/EventCard';
import { TutorialGuide, type GuideSignal } from '../ui/TutorialGuide';
import { Coach } from '../ui/Coach';
import type { BeatAction } from '../game/mission';
import { analytics } from '../analytics/analytics';
import { fpsEnabled } from '../ui/debug';
import { Button } from '../ui/Button';
import { AbilityCard, CARD_H, CARD_W, UnitCard } from '../ui/UnitCard';
import { cloudTextures } from '../ui/titleMap';
import { MapLabels } from '../render/MapLabels';
import { OPS, icon, leader, pipCell, pips, resIcon } from '../ui/ops';
import { lineIcon, type LineIcon } from '../ui/lineIcons';
import { dotTexture } from '../ui/dotIcons';
import { coverImage, fade } from '../ui/images';
import { TOUCH, UI, safeInsets, uiCamera, view } from '../ui/screen';
import { drawSymbol } from '../ui/symbols';
import { Odometer } from '../ui/odometer';
import { TCOL, hudSkin, hudTerm, termBox, termLabel, termNotch, termStyle } from '../ui/terminal';
import { drawUnitIcon } from '../ui/unitIcons';
import { drawUnitSymbol } from '../ui/unitSymbols';
import { UNIT_TYPES, unitInfo, type Unit } from '../game/units';
import { hexDistance } from '../map/hexGrid';
import { unitLines, unitVideo, unitVideoUrl } from '../ui/unitVideo';

/** Posizione in classifica in inglese: 1st, 2nd, 3rd, 4th… */
const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
/** Esito previsto dell'assalto (RunState.forecast) come si legge sulla mappa. */
const ODDS: Record<string, string> = { sicura: 'certain', probabile: 'likely', incerta: 'uncertain', difficile: 'hard' };
import type { RunScene } from './RunScene';
import type { AdvisorPose } from '../game/mission';
import { mapSkin } from '../render/mapTheme';

const ABIL_GAP = 14; // stacco tra il riquadro dei reparti e quello delle abilità
const PAD = 12;
const LEFT_W = 300;
const LEFT_H = 148;
const RIGHT_W = 180;
const BAR_H = 74; // orizzontale: barra in alto (truppe, obiettivi, tempo, bottino)
const ROW_H = 22; // righe delle potenze: abbastanza alte da toccare
const STATUS_H = 0; // barra di stato della carta tolta (Nico): niente spazio riservato in fondo
const DOCK_PAD = 8; // margine interno del riquadro dei reparti

const MEDAL_W = 92; // tasto del tempo che manca (clessidra e minuti)
const STRIP_H = 48; // i tasti alti 34 stanno a 7 punti dalla riga di sotto (Nico: EXTRACT toccava il bordo) // orizzontale: striscia in alto alla Call of War (soldati, risorse, tempo), senza etichette
const TIME_W = 128; // orizzontale: riquadro del tempo nella barra in alto
/** Numero corto per la barra in alto (Nico: i numeri uscivano dai riquadri): da 10 000 in su in migliaia. */
const short = (n: number) => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 10_000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
/** Entrate e crescita: da 100 in su senza decimali. */
const rate = (n: number) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1));
const mmss = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

// Orizzontale: mappa libera al centro, info negli angoli in alto, comandi negli angoli in basso.

/** Prezzo di una costruzione: risorse, e truppe solo se ne costa (run guidata). */
const workCostText = (troops: number, cost: Bag) => [troops ? `${troops} troops` : '', ...RESOURCES.map((r) => (cost[r] ? `${cost[r]} ${RESOURCE_INFO[r].name.toLowerCase()}` : ''))].filter(Boolean).join(', ') || 'free';
/** Campione dell'economia per i grafici. */
interface EconSample { t: number; stock: Bag; net: Bag; gross: Bag; upkeep: Bag; troops: number; growth: number; squads: number; units: number; prov: number }
// tutta la partita: un campione ogni 10 s di gioco; oltre EconHistMax campioni se ne tiene uno su due e il passo raddoppia
const EconHistStepMs = 10_000, EconHistMax = 120;

type TextT = Phaser.GameObjects.Text;
type TextStyleT = Phaser.Types.GameObjects.Text.TextStyle;
const TextProto = Phaser.GameObjects.Text.prototype;
const styleKeyOf = new WeakMap<TextT, string>();
const wrapSeen = new Set<TextT>(), linesSeen = new Set<TextT>();

/** Scritta riusabile: a capo, righe e colore si ridisegnano solo se cambiano davvero. */
function guardText(t: TextT) {
  t.setWordWrapWidth = function (this: TextT, w: number | null, adv = false) {
    wrapSeen.add(this);
    return this.style.wordWrapWidth === w && this.style.wordWrapUseAdvanced === adv ? this : TextProto.setWordWrapWidth.call(this, w, adv);
  };
  t.setMaxLines = function (this: TextT, n?: number) {
    linesSeen.add(this);
    return this.style.maxLines === (n ?? 0) ? this : TextProto.setMaxLines.call(this, n);
  };
  t.setColor = function (this: TextT, c: string | CanvasGradient | CanvasPattern) {
    return this.style.color === c ? this : TextProto.setColor.call(this, c);
  };
}

/**
 * Scritte riusate fra un disegno e l'altro (Nico, 27 novembre 2026: "il gioco scatta"; dal profilo): la scheda in basso e
 * l'economia si ricostruivano da zero due volte al secondo, e ogni scritta nuova è un canvas e una texture nuovi (60 ms con la
 * lista delle pedine, 43 ms l'economia, a ogni ricostruzione). Dentro `fn`, scene.add.text riprende le scritte della volta
 * prima nello stesso ordine e le ridisegna solo se cambiano testo o stile; quelle avanzate si nascondono.
 */
function pooledTexts<R>(scene: Phaser.Scene, pool: TextT[], fn: () => R): R {
  const add = scene.add, orig = add.text;
  let i = 0;
  const reused: TextT[] = [];
  wrapSeen.clear(); linesSeen.clear();
  add.text = ((x: number, y: number, s: string | string[], style?: TextStyleT) => {
    const k = JSON.stringify(style ?? {}), str = Array.isArray(s) ? s.join('\n') : String(s);
    let t = pool[i];
    if (!t || !t.scene) { t = orig.call(add, x, y, s, style); guardText(t); styleKeyOf.set(t, k); pool[i++] = t; return t; }
    i++;
    reused.push(t);
    t.removeAllListeners(); t.disableInteractive();
    t.setPosition(x, y).setOrigin(0, 0).setVisible(true).setAlpha(1).setScale(1);
    if (styleKeyOf.get(t) !== k) { styleKeyOf.set(t, k); t.style.setStyle(style ?? {}, false, true); if (t.text !== str) t.setText(str); else t.updateText(); }
    else if (t.text !== str) t.setText(str);
    return t;
  }) as typeof add.text;
  try { return fn(); }
  finally {
    add.text = orig;
    // a capo e righe rimasti dalla volta prima ma non chiesti adesso: via
    for (const t of reused) {
      if (!wrapSeen.has(t) && t.style.wordWrapWidth) TextProto.setWordWrapWidth.call(t, null);
      if (!linesSeen.has(t) && t.style.maxLines) TextProto.setMaxLines.call(t, 0);
    }
    for (let k = 0; k < pool.length; k++) { const t = pool[k]; if (t?.scene && (k >= i || !t.parentContainer)) t.setVisible(false); }
  }
}

/** Toglie le scritte riusabili dal contenitore prima di distruggerlo. */
function keepTexts(c: Phaser.GameObjects.Container | null, pool: TextT[]) {
  if (c) c.remove(pool.filter((t) => t?.parentContainer === c), false);
}

/** ✕ di chiusura: col dito l'area di tocco si allarga attorno al segno (~50 punti), il segno resta uguale (feedback dei giocatori,
 *  8 dicembre 2026: "make the X button bigger for mobile"). */
function bigX<T extends Phaser.GameObjects.Text>(t: T): T {
  if (TOUCH && t.input) {
    t.input.hitArea = new Phaser.Geom.Rectangle(-18, -16, t.width + 36, t.height + 32);
    t.input.hitAreaCallback = Phaser.Geom.Rectangle.Contains;
  }
  return t;
}

export class HudScene extends Phaser.Scene {
  private troops!: Odometer; // numero a rullo (Nico, 27 novembre 2026)
  private rate!: Phaser.GameObjects.Text;
  private stats!: Phaser.GameObjects.Text;
  private resTexts: Odometer[] = [];
  private rollTroops = 0; // valori mostrati mentre scorrono verso quelli veri
  private rollRes: number[] = [];
  private resLabel!: Phaser.GameObjects.Text;
  private pauseBtn!: Button;
  private pausePressed = 0; // volte che il giocatore ha messo la pausa (la mano della regia sparisce alla prima)
  /** Pausa strategica: cornice + cartello, la mappa resta comandabile. */
  private pauseUi: Phaser.GameObjects.Container | null = null;
  /** Scheda della provincia toccata (terreno, produzione, costruzioni). */
  private provCard: Phaser.GameObjects.Container | null = null;
  private provCardP = -1;
  /** Provincia mostrata nella scheda in basso (−1 = nessuna). */
  get cardProvince(): number {
    return this.provCard ? this.provCardP : -1;
  }
  private buildHint = false;
  private profile: Phaser.GameObjects.Container | null = null;
  private profileF = -1;
  private profileAcc = 0;
  private provCardAcc = 0;
  private provKey = '';
  private selUnit = -1; // pedina selezionata nella tabella in basso
  private provOpen = true; // costruzioni aperte nella tabella
  private pauseFrame!: Phaser.GameObjects.Graphics;
  private stormText!: Phaser.GameObjects.Text;
  private incTexts: Phaser.GameObjects.Text[] = [];
  private incAcc = 0;
  private seed!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private objBox: Phaser.GameObjects.Container | null = null; // obiettivi della campagna, sotto la barra in alto a sinistra
  private objKey = '';
  private objPos = { x: 0, y: 0, w: 0 };
  private leftPanel!: Phaser.GameObjects.Rectangle;
  private rightPanel!: Phaser.GameObjects.Rectangle;
  private symbols!: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.Text[] = [];
  private rowIds: number[] = []; // fazione di ogni riga dell'elenco
  private aliveKey = '';
  private speedBtn!: Button;
  private retreatBtn!: Button;
  private linesBtn!: Button;
  private linesPanel: Phaser.GameObjects.Container | null = null; // pannello delle linee (Nico: un tasto in basso per gestirle)
  private linesKey = '';
  private retreatArmed: Phaser.Time.TimerEvent | null = null;
  private cards: UnitCard[] = [];
  private mapLabels!: MapLabels;
  private abilityCards: AbilityCard[] = [];
  private shownTroops = -1;
  private ended = false;
  private portrait = false;
  private troopsLbl!: Phaser.GameObjects.Text;
  private resIcons: Phaser.GameObjects.Image[] = [];
  private troopIcon!: Phaser.GameObjects.Image;
  private clockIcon!: Phaser.GameObjects.Image;
  private medalBtn!: Button; // al posto del riquadro territorio (Nico): apre province, classifica e fine campagna
  private timeText!: Phaser.GameObjects.Text; // orizzontale: il tempo nel suo riquadro, accanto al bottino (Nico, 28 novembre 2026)
  private timeHit!: Phaser.GameObjects.Rectangle;
  private medalPanel: Phaser.GameObjects.Container | null = null;
  private clockKey = '';
  private audioBtn!: Button; // impostazioni audio (Nico): accanto alla medaglia
  private radarBtn!: Button; // rapporti del radar (Nico, 26 novembre 2026): arrivano qui col numero, si aprono quando vuoi
  private hpTrend = new Map<string, { hp: number; at: number; trend: number }>();
  private unitListTop = 0; // prima riga della lista delle pedine (la rotella la fa scorrere)
  private unitListMax = 0;
  private unitListOpen = false; // scheda della pedina: elenco delle pedine del gruppo aperto // vita della pedina scelta: sale, scende, ferma
  private econBtn!: Button; // ECONOMIA (Nico, 27 novembre 2026): entrate, spese, truppe, impero
  private profileBtn!: Button;
  private settingsBtn!: Button;
  private helpBtn!: Button; // ? sempre in vista: apre i comandi (feedback dei giocatori, 8 dicembre 2026: "have a controls page")
  private econPanel: Phaser.GameObjects.Container | null = null;
  private econAcc = 0;
  private audioPanel: Phaser.GameObjects.Container | null = null;
  private groupBar: Phaser.GameObjects.Container | null = null; // gruppi (armate) alla HOI4, in alto accanto ai tasti
  private groupBarKey = '';
  private groupBarRect = { x: 0, y: 0, w: 0, h: 0 };
  private medalAcc = 0;
  private symPos: { x: number; y: number }[] = [];
  private unitPos: ({ x: number; y: number } | null)[] = [];
  private topBottom = PAD + LEFT_H; // dove finisce l'HUD in alto
  private eventCard: EventCard | null = null;
  private guide: TutorialGuide | null = null;
  private fps: Phaser.GameObjects.Text | null = null;
  /** Orizzontale: riquadri della pianta (fondo ardesia, filo avorio) con l'etichetta in corsivo sul bordo. */
  private frames!: Phaser.GameObjects.Graphics;
  private notches: Phaser.GameObjects.Text[] = [];
  private notes: Phaser.GameObjects.Container[] = [];
  private dockG!: Phaser.GameObjects.Graphics;
  private buildPanel: Phaser.GameObjects.Container | null = null; // COSTRUISCI: le costruzioni al posto dei reparti, in basso a sinistra
  private mapBtn!: Button;
  private viewBtns: Button[] = []; // viste della carta: politica, terreno, logistica
  private unitsBtn!: Button; // UNITS: esercito e linee (Call of War)
  private menu: Phaser.GameObjects.Container | null = null; // tendina di MAPPA o COSTRUISCI
  private menuOf: 'mappa' | 'costruisci' | null = null;
  private legend: Phaser.GameObjects.Container | null = null; // legenda della vista del terreno
  private help: Phaser.GameObjects.Container | null = null;
  private hintBox!: Phaser.GameObjects.Rectangle;
  private buildBtn!: Button;
  private researchBtn!: Button; // ricerca in partita (Nico, 7 dicembre 2026)
  private zoomBtns: Button[] = []; // + e − sul telefono (Nico, 7 dicembre 2026: "lo zoom è un casino")
  private researchPanel: Phaser.GameObjects.Container | null = null;
  private food!: Phaser.GameObjects.Text;
  private forecast: Phaser.GameObjects.Container | null = null;
  private forecastKey = '';

  constructor() {
    super('Hud');
  }

  private get run() {
    return this.scene.get('Run') as RunScene;
  }

  create() {
    hudSkin(mapSkin()?.scan !== undefined); // Radar Terminal: HUD a fosfori, prima di disegnare qualsiasi riquadro
    this.events.once('shutdown', () => hudSkin(false));
    uiCamera(this);
    this.econHist = []; // la scena si riusa da una campagna all'altra: i grafici ripartono da zero
    this.econHistAt = -Infinity;
    // riquadro degli obiettivi: le scritte della campagna prima sono distrutte, la chiave no; con gli stessi obiettivi
    // setText finiva su una scritta distrutta (Sentry ARCHEON-WEB-X e -9, 11 dicembre 2026: "reading 'drawImage'")
    this.objBox = null;
    this.objKey = '';
    this.objRefs = [];
    this.objPips = null;
    this.econStep = EconHistStepMs;
    this.hintsShown = 0; // consigli della missione: da capo
    this.introCard = null;
    this.advisorCard = null;
    this.scanlines();
    this.introQueue = [...(this.run.state.opts.mission?.teach ?? [])]; // reparti nuovi: la loro scheda all'inizio
    // etichette della mappa nitide (spazio schermo)
    this.mapLabels = new MapLabels(this);
    this.shownTroops = -1;
    this.aliveKey = '';
    this.ended = false;
    this.clockKey = ''; // il tempo sul tasto si riscrive alla nuova campagna
    this.retreatArmed = null;
    this.light = false;
    this.eventCard = null;
    // nuvole come nella home (Nico): due strati leggeri sopra la carta e sotto l'interfaccia, che scorrono piano e seguono
    // lo spostamento della carta (più lente di lei: sembrano più in alto). Rimesse come prima del 7 dicembre (Nico, 9 dicembre
    // 2026: quelle attaccate alla carta erano un motivo ripetuto e brutto)
    cloudTextures(this);
    const { width: cw0, height: ch0 } = view(this);
    this.clouds = [['title-clouds-a', 3.2, 0.24, 6, 1.5, 0.5], ['title-clouds-b', 2.1, 0.15, 11, -2, 0.8]].map(([key, sc, a, vx, vy, par]) => ({
      t: this.add.tileSprite(0, 0, cw0, ch0, key as string).setOrigin(0).setTileScale(sc as number).setAlpha(a as number).setTint(0xc4ccd6).setDepth(-20),
      vx: vx as number, vy: vy as number, par: par as number,
    }));
    if (this.coords) this.clouds.forEach((c) => c.t.setVisible(false)); // Radar Terminal: uno schermo, niente nuvole

    // pannello sinistro: truppe, territorio/obiettivi, zaino, tempo di campagna
    // (le posizioni le decide layout(): verticale e orizzontale hanno disposizioni diverse)
    this.frames = this.add.graphics();
    this.dockG = this.add.graphics();
    this.leftPanel = this.add.rectangle(PAD, PAD, LEFT_W, LEFT_H, TCOL.bg, 0.95).setOrigin(0).setStrokeStyle(1, PALETTE.linea);
    this.notches = ['Army', 'Front', 'Powers', 'Units  ▸', 'Abilities'].map((t) => termNotch(this, 0, 0, t));
    this.armyPanel = null;
    // "Units ▸": apre la scheda grande dei reparti (Nico, 29 novembre 2026), si accende sotto il mouse
    this.notches[3].setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx('click'); this.toggleArmy(); })
      .on('pointerover', () => this.notches[3].setColor(hex(TCOL.text))).on('pointerout', () => this.notches[3].setColor(hex(TCOL.label)));
    this.troopsLbl = this.add.text(0, 0, 'TROOPS', termStyle(11, PALETTE.ocra));
    this.troops = new Odometer(this, termStyle(28, PALETTE.carta), TCOL.bg);
    // figurina semplice accanto al numero dei soldati (Nico, 4 dicembre 2026: "l'icona di armi fa cagare, meglio un personaggio")
    this.troopIcon = this.add.image(0, 0, 'li-user').setDisplaySize(22, 22).setOrigin(0, 0.5).setTint(TCOL.text); // uomini dell'esercito
    this.rate = this.add.text(0, 0, '', termStyle(11, 0x7f888e)); // crescita: grigio scuro, non verde fluo (Nico)
    this.food = this.add.text(0, 0, '', termStyle(11, PALETTE.radioattivo)).setVisible(false); // rancio: tolto dalla barra (Nico: non si capiva)
    this.stats = this.add.text(0, 0, '', termStyle(13, PALETTE.carta)).setLineSpacing(2);
    this.resIcons = RESOURCES.map((r) => resIcon(this, r, 0, 0, 18));
    // bottino: icone e numeri grandi, ognuno nel colore della sua risorsa
    this.resTexts = RESOURCES.map(() => new Odometer(this, termStyle(16, PALETTE.carta), TCOL.bg).setOriginY(0.5)); // valori: bianco (l'icona dice quale risorsa), a rullo
    const stake = bagTotal(this.run.state.opts.stake);
    this.resLabel = this.add.text(0, 0, stake ? ` SPOILS, STAKE ${stake} ` : ' SPOILS ', { ...termLabel(11), fontStyle: '600' }).setLetterSpacing(1.6)
      .setBackgroundColor(hex(TCOL.bg));
    // entrate al minuto sotto ogni risorsa: si vede cosa rende l'impero
    this.incTexts = RESOURCES.map(() => this.add.text(0, 0, '', termStyle(11, 0x7f888e, false)).setOrigin(0, 0));
    this.stormText = this.add.text(0, 0, '', termStyle(11, PALETTE.ocra));
    this.clockIcon = this.add.image(0, 0, 'ico-tempo').setDisplaySize(12, 12).setOrigin(0, 0.5).setTint(TCOL.label).setVisible(!this.run.state.opts.tutorial);
    // tempo nella barra in alto, grande come l'esercito; il tocco apre il pannello di province, classifica e tempo
    this.timeText = this.add.text(0, 0, '', termStyle(28, PALETTE.carta)).setVisible(false);
    this.timeHit = this.add.rectangle(0, 0, TIME_W, BAR_H, 0xffffff, 0.001).setOrigin(0).setVisible(false)
      .setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx('click'); this.toggleMedal(); });

    // pannello destro: fazioni
    this.rightPanel = this.add.rectangle(0, PAD, RIGHT_W, majorCount() * ROW_H + 10, TCOL.bg, 0.95)
      .setOrigin(0).setStrokeStyle(1, PALETTE.linea);
    this.symbols = this.add.graphics();
    this.rowIds = majorIds();
    this.rows = this.rowIds.map((id) => {
      const t = this.add.text(0, 0, '', termStyle(12, PALETTE.carta)).setOrigin(0, 0.5);
      if (id > 0) t.setInteractive({ useHandCursor: true }).on('pointerup', () => this.showProfile(id)); // scheda dell'impero
      return t;
    });

    this.seed = this.add.text(0, 0, '', termStyle(11, PALETTE.ocra, false)).setOrigin(1, 1);
    // suggerimento: riquadro della pianta (fondo ardesia, filo avorio) che segue il testo
    this.hintBox = this.add.rectangle(0, 0, 10, 10, TCOL.bg, 0.94).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6);
    this.hint = this.add.text(0, 0, 'Tap a number on the map: it is the troop price of a free province', termLabel(13))
      .setOrigin(0.5, 0).setAlign('center').setPadding(12, 7, 12, 7);

    // comandi: carte in basso a sinistra; ritirata e velocità in basso a destra
    // solo le unità sbloccate dalla Arsenale
    this.cards = this.run.state.myUnits().map((t) => new UnitCard(this, t, () => this.onCard(t), (on) => this.unitTip(on ? t : null)));
    // abilità tolte per ora (Nico, 27 novembre 2026: "fuori posto, si faranno meglio dopo"): al loro posto gruppi ed ECONOMIA
    this.abilityCards = ([] as AbilityType[]).map((a) => new AbilityCard(this, a, () => {
      const block = this.run.toggleAbility(a);
      if (block === 'cooldown') this.toast('Ability recharging', PALETTE.ko, 'ui-tempo');
    }));
    this.speedBtn = new Button(this, 'x1', 56, 44, () => {
      const sp = BALANCE.speeds as readonly number[];
      this.setSpeed(sp[(sp.indexOf(this.run.state.speed) + 1) % sp.length]);
    });
    if (this.run.state.speed !== 1) this.speedBtn.setLabel(`x${this.run.state.speed}`).setOn(true); // sandbox: velocità scelta
    // (Nico, 4 dicembre 2026: "copia Call of War"): EXTRACT, LINES e RADAR come MAP e BUILD, tasti bassi da colonna degli strumenti
    this.retreatBtn = new Button(this, 'EXTRACT', 124, 34, () => this.onRetreat(), 12, { icon: 'li-exit' }); // (Nico: "invece di retreat, extract")
    // colonna a sinistra alla Call of War (Nico, 4 dicembre 2026: "copia letteralmente Call of War"): tasti quadrati a sola icona,
    // il nome compare al passaggio del mouse
    this.linesBtn = new Button(this, '', 44, 44, () => this.toggleLines(), 20, { icon: 'li-waypoints', tip: 'Front lines' }); // LINES ora sta dentro UNITS (tasto nascosto in orizzontale)
    this.linesBtn.setVisible(!this.run.state.opts.tutorial);
    this.linesPanel = null;
    this.linesKey = '';
    // icona disegnata: il carattere ❚❚ su iPhone diventava l'emoji di Apple (Nico, 7 dicembre 2026)
    this.pauseBtn = new Button(this, '', 56, 44, () => this.togglePause(), 22, { hotkey: 'Space', icon: 'ic-ui-pausa' });
    // in alto a destra (Nico): MAPPA (viste della carta: politica, terreno, logistica) e COSTRUISCI (scegli l'edificio e
    // trascini sulle tue province, come il vecchio muro). I comandi restano sul tasto H.
    this.mapBtn = new Button(this, 'Map', 56, 56, () => this.toggleMenu('mappa'), 22, { icon: 'li-map', hotkey: 'M', stack: true }); // le tre viste dentro, 1-2-3
    // colonna a sinistra (Nico, 4 dicembre 2026): tasti grandi con le icone del gioco, ognuno con la sua scorciatoia; le viste
    // della carta si cambiano da fuori, senza aprire un menu
    // icona a linea e nome sotto (Nico, 4 dicembre 2026: "le icone a sinistra fanno cagare", scelto "icona + nome sotto")
    const CB = 56, CI = 22;
    this.viewBtns = (['politica', 'terreno', 'logistica'] as const).map((m) => new Button(this, { politica: 'Political', terreno: 'Terrain', logistica: 'Logistics' }[m], CB, CB, () => this.setMapMode(m), CI,
      { icon: { politica: 'li-flag', terreno: 'li-mountain', logistica: 'li-truck' }[m], hotkey: { politica: 'Z', terreno: 'T', logistica: 'L' }[m], stack: true }));
    this.buildBtn = new Button(this, 'Build', CB, CB, () => this.toggleBuildMenu(), CI, { icon: 'li-hammer', hotkey: 'B', stack: true });
    this.unitsBtn = new Button(this, 'Army', CB, CB, () => this.toggleArmy(), CI, { icon: 'li-swords', hotkey: 'U', stack: true });
    this.buildBtn.setVisible(!this.run.state.opts.tutorial);
    this.makeBuildRow();
    this.researchBtn = new Button(this, 'Research', CB, CB, () => this.toggleResearch(), CI, { icon: 'li-flask', hotkey: 'K', stack: true });
    this.researchBtn.setVisible(this.run.state.fieldOn);
    this.researchPanel = null;
    this.zoomBtns = TOUCH ? [new Button(this, '+', 48, 48, () => this.run.zoomStep(1.8), 26), new Button(this, '−', 48, 48, () => this.run.zoomStep(1 / 1.8), 26)] : [];
    this.input.keyboard?.on('keydown-K', () => { if (this.run.state.fieldOn) this.toggleResearch(); });
    this.researchInput();
    // tempo che manca sul tasto stesso (prima si vedeva solo aprendo il pannello); nella guida resta la medaglia
    const tut = this.run.state.opts.tutorial;
    // tempo della campagna senza clessidra (Nico); la sandbox senza limite mostra il tempo trascorso
    this.medalBtn = new Button(this, tut ? '' : this.clockText(), tut ? 44 : MEDAL_W + 18, 44, () => this.toggleMedal(), tut ? 22 : 15, { icon: tut ? 'ico-medaglia' : 'li-clock' });
    this.medalPanel = null;
    this.audioBtn = new Button(this, '', 44, 44, () => this.toggleAudio(), 22, { icon: audioSettings().muted ? 'ico-muto' : 'ico-audio' });
    this.audioPanel = null;
    const offAudio = onAudioChange(() => this.audioBtn.setIcon(audioSettings().muted ? 'ico-muto' : 'ico-audio'));
    this.radarBtn = new Button(this, 'Radar', 56, 56, () => this.openReport(), 22, { icon: 'li-radar', hotkey: 'R', stack: true });
    this.radarBtn.setVisible(!tut && this.run.state.opts.events > 0);
    this.econBtn = new Button(this, 'Economy', 56, 56, () => this.toggleEcon(), 22, { icon: 'li-coins', hotkey: 'E', stack: true });
    this.econBtn.setVisible(!tut);
    // profilo e impostazioni sotto COSTRUISCI (Nico: "anche se fasulli"): il profilo per ora non apre niente, le impostazioni l'audio
    this.profileBtn = new Button(this, '', 72, 34, () => undefined, 16, { icon: 'li-user' });
    this.settingsBtn = new Button(this, '', 34, 34, () => this.toggleAudio(), 16, { icon: 'li-settings' }); // quadrato (Nico, 4 dicembre 2026)
    this.profileBtn.setVisible(false); // tolto (Nico, 4 dicembre 2026: "il profilo è inutile", non faceva niente)
    this.settingsBtn.setVisible(!tut && !view(this).portrait);
    this.helpBtn = new Button(this, '?', 34, 34, () => this.toggleHelp(), 18);
    this.events.once('shutdown', offAudio);
    this.menu = null;
    this.menuOf = null;
    this.legend = null;
    this.help = null;
    this.forecast = null;
    for (const b of [this.speedBtn, this.retreatBtn, this.linesBtn, this.pauseBtn, this.mapBtn, this.buildBtn, this.medalBtn, this.audioBtn, this.radarBtn, this.econBtn, this.profileBtn, this.settingsBtn, this.helpBtn, this.unitsBtn, ...this.viewBtns]) b.terminal(true);
    (['politica', 'terreno', 'logistica'] as const).forEach((v, k) => this.viewBtns[k].setOn(v === this.run.mapMode)); // vista accesa
    this.input.keyboard?.on('keydown-Z', () => this.setMapMode('politica'));
    this.input.keyboard?.on('keydown-T', () => this.setMapMode(this.run.mapMode === 'terreno' ? 'politica' : 'terreno'));
    this.input.keyboard?.on('keydown-U', () => this.toggleArmy());
    this.input.keyboard?.on('keydown-E', () => this.toggleEcon());
    this.input.keyboard?.on('keydown-R', () => { if (this.radarBtn.visible) this.openReport(); });
    this.refreshRadar();
    this.input.keyboard?.on('keydown-L', () => this.toggleLogistics());
    this.input.keyboard?.on('keydown-H', () => this.toggleHelp());
    this.input.keyboard?.on('keydown-ESC', () => { if (this.help) this.toggleHelp(); this.closeMenu(); });
    // tocco fuori dalla tendina (e fuori dai suoi tasti): si chiude. Solo un tocco, non un trascinamento: spostando la carta
    // la tendina (e la mappa delle costruzioni) restavano aperte prima e poi sparivano (Nico)
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const m = this.menu;
      if (!m || Phaser.Math.Distance.Between(p.downX, p.downY, p.upX, p.upY) > 8) return;
      const r = m.list[0] as Phaser.GameObjects.Rectangle, x = p.x / UI(), y = p.y / UI(); // punti CSS
      const inMenu = !!r && x >= m.x && x <= m.x + r.width && y >= m.y && y <= m.y + r.height; // tendina vuota: come in hitUi
      if (!inMenu && !this.mapBtn.contains(x, y) && !this.buildBtn.contains(x, y)) this.closeMenu();
    });
    this.pauseUi = null;
    this.pauseFrame = this.add.graphics().setDepth(39).setVisible(false);
    // partita ripresa già in pausa (dopo un ricaricamento): cornice e tasto come in pausa. Prima il tempo era fermo senza
    // nessun segno e il gioco sembrava bloccato (Nico, 27 novembre 2026: "sembra mezzo freezato")
    this.time.delayedCall(0, () => {
      const st = this.run.state;
      if (st.paused && !st.over && !this.pauseFrame.visible) { st.paused = false; this.togglePause(); }
    });
    // PC: barra spaziatrice (o P) = pausa strategica, come in HOI4
    this.input.keyboard?.on('keydown-SPACE', () => this.togglePause());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    // missione di campagna appena iniziata: parte a x2 (Nico, 1 dicembre 2026: "le battaglie sono molto lente")
    const rs = this.run.state;
    this.setSpeed(rs.opts.mission && rs.gameTimeMs === 0 && rs.speed === 1 ? BALANCE.mission.startSpeed : rs.speed);

    this.hint.setVisible(false); // il cartellino piccolo non si mostra mai (vedi setHint)
    // prima run: guida con frecce al posto del suggerimento testuale
    this.guide = null;
    this.coach?.destroy();
    this.coach = null;
    this.scriptQueue = [];
    this.actRects = {};
    // regia della missione: la mano che mostra i gesti (Coach)
    if (this.run.state.opts.mission?.script) this.coach = new Coach(this, {
      state: () => this.run.state,
      tileToScreen: (i) => this.run.tileToScreen(i),
      selectedUnit: () => this.run.selectedUnitId,
      selectedCard: () => this.run.selectedCard,
      activeTool: () => this.run.activeTool,
      cardPos: () => (this.cards[0] ? { x: this.cards[0].x + CARD_W / 2, y: this.cards[0].y } : null),
      actionPos: (k) => { const r = this.actRects[k]; if (!r?.active || !r.visible) return null; const b = r.getBounds(); return { x: b.centerX, y: b.centerY }; },
      // in pausa la scritta scende sotto il cartello STRATEGIC PAUSE (prima ci finiva sopra, Nico 6 dicembre 2026)
      labelPos: () => {
        const b = this.pauseUi?.getBounds(), o = this.portrait && this.objBox?.visible ? this.objBox.getBounds() : null; // in verticale sotto gli obiettivi
        // telefono in orizzontale: in alto ma a destra degli obiettivi (ci finiva sopra)
        const side = !this.portrait && view(this).width < 1100 && this.objBox?.visible ? this.objBox.getBounds().right + 8 : undefined;
        return { x: this.hint.x, y: Math.max(this.hint.y, b ? b.bottom + 8 : 0, o ? o.bottom + 26 : 0), minLeft: side };
      },
      buildBtnPos: () => { const b = this.buildBtn?.getBounds(); return b ? { x: b.centerX, y: b.centerY } : null; },
      buildRowPos: (w) => this.buildRowPos[w] ?? null,
      buildOpen: () => !!this.buildPanel || !!this.run.buildWorkId, // scelta la costruzione la scheda si chiude
      buildWork: () => this.run.buildWorkId,
      pauseBtnPos: () => { const b = this.pauseBtn?.getBounds(); return b && this.pauseBtn.visible ? { x: b.centerX, y: b.centerY } : null; },
      pausePressed: () => this.pausePressed,
    });
    const GM = this.run.state.opts.mission?.guide ? this.run.state.opts.mission : null; // prima missione: guida sui reparti
    if (this.run.state.opts.tutorial || GM) {
      this.hint.setVisible(false);
      this.guide = new TutorialGuide(this, {
        mission: GM ? { goal: () => { const o = this.run.state.objectives[0]; return `${GM.goal.text.toUpperCase()}, ${o?.progress ?? 0}/${o?.target ?? 0}`; } } : undefined,
        state: () => this.run.state,
        tileToScreen: (i) => this.run.tileToScreen(i),
        selectedCard: () => this.run.selectedCard,
        selectedUnit: () => this.run.selectedUnitId,
        cardPos: () => (this.cards[0] ? { x: this.cards[0].x + CARD_W / 2, y: this.cards[0].y } : null),
        troopsPos: () => ({ x: this.troops.x + this.troops.width + 70, y: this.troops.y + 16 }),
        labelPos: () => ({ x: this.hint.x, y: this.hint.y }),
        blocked: (x, y) => this.hitUi(x, y, true),
      });
    }

    // ?fps=1 → contatore per il test sui telefoni economici
    this.fps = fpsEnabled()
      ? this.add.text(PAD, 0, '', termStyle(12, PALETTE.radioattivo)).setBackgroundColor(hex(TCOL.bg)).setDepth(60) : null;

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
  }

  /** Vista logistica col tasto L: le tue province colorate dal rifornimento (verde pieno, giallo in calo, rosso tagliate fuori). */
  private toggleLogistics() {
    this.setMapMode(this.run.mapMode === 'logistica' ? 'politica' : 'logistica');
  }

  private setMapMode(m: 'politica' | 'terreno' | 'logistica' | 'strutture') {
    this.run.setMapMode(m);
    this.mapBtn.setOn(m !== 'politica');
    (['politica', 'terreno', 'logistica'] as const).forEach((v, k) => this.viewBtns[k]?.setOn(v === m));
    this.setHint(m === 'logistica' ? 'LOGISTICS: green full supply, yellow falling, red cut off from the capital\nFull supply up to 8 provinces from the capital and 2 around each depot, dashed lines: where each unit gets supplies' : null);
    this.legend?.destroy();
    this.legend = m === 'terreno' ? this.terrainLegend() : m === 'strutture' ? this.worksLegend() : null;
  }

  /** Legenda della vista Strutture (e di COSTRUISCI): campione a puntini nel colore della costruzione e il nome. */
  private worksLegend(): Phaser.GameObjects.Container {
    const keys = BUILDABLE.filter((k) => WORK_VIEW[k]); // solo quelle che si costruiscono
    const W = 200, RH = 20, top = 22, H = top + keys.length * RH + 6;
    const g = this.add.graphics();
    termBox(g, 0, 0, W, H, 0.95);
    const items: Phaser.GameObjects.GameObject[] = [g, termNotch(this, 0, 0, 'Structures')];
    keys.forEach((k, i) => {
      const r = WORK_VIEW[k], y = top + i * RH;
      g.fillStyle(Phaser.Display.Color.HexStringToColor(r.col).color, 1);
      for (let Y = 0; Y < 4; Y++) for (let X = 0; X < 10; X++) {
        if (r.stripe && (r.stripe === 1 ? X + Y : X - Y + 40) % 4 >= 2) continue;
        g.fillRect(12 + X * 3, y + 3 + Y * 3, 1.6, 1.6);
      }
      items.push(this.add.text(52, y + 2, WORK_NAME[k], termStyle(12, TCOL.text)));
    });
    return this.add.container(view(this).width - PAD - W, this.topBottom + 128, items).setDepth(40); // a destra sotto COMMS e le viste: niente sopra la colonna e gli obiettivi (Nico)
  }

  /** Legenda della vista del terreno: un campione a puntini (pieno o a righe, come sulla carta) e il nome. */
  private terrainLegend(): Phaser.GameObjects.Container {
    const keys = Object.keys(TERRAIN_VIEW) as (keyof typeof BALANCE.terrain)[], rows = keys.map((k) => TERRAIN_VIEW[k]);
    const W = 250, RH = 34, top = 22, H = top + rows.length * RH + 6;
    const g = this.add.graphics();
    termBox(g, 0, 0, W, H, 0.95);
    const items: Phaser.GameObjects.GameObject[] = [g, termNotch(this, 0, 0, 'Terrain')];
    rows.forEach((r, i) => {
      const y = top + i * RH, col = Phaser.Display.Color.HexStringToColor(r.col).color;
      g.fillStyle(col, 1);
      for (let Y = 0; Y < 5; Y++) for (let X = 0; X < 10; X++) {
        if (r.stripe && (r.stripe === 1 ? X + Y : X - Y + 40) % 4 >= 2) continue;
        g.fillRect(12 + X * 3, y + 2 + Y * 3, 1.6, 1.6);
      }
      // cosa fa il terreno: difesa, marcia, cosa produce
      const T = BALANCE.terrain[keys[i]];
      items.push(this.add.text(52, y + 1, r.name, termStyle(13, TCOL.text)),
        this.add.text(52, y + 16, `defence ×${T.defense}, march ×${T.move}, ${RESOURCE_INFO[T.res].name.toLowerCase()}`, termStyle(11, TCOL.label)));
    });
    return this.add.container(view(this).width - PAD - W, this.topBottom + 128, items).setDepth(40); // a destra sotto COMMS e le viste: niente sopra la colonna e gli obiettivi (Nico)
  }

  /** Altoparlante: apre/chiude le impostazioni audio (l'icona diventa barrata se è muto). */
  private toggleEcon() {
    if (this.run.state.locked.has('economy')) return; // tutorial: non ancora spiegato
    if (this.econPanel) { this.closeScreen(); return; }
    this.openScreen('econ'); // una scheda grande alla volta
  }

  /**
   * ECONOMIA alla Call of War (Nico): scheda grande al centro. In alto, grandi, le cose che contano: il netto al minuto di
   * ogni risorsa (verde se cresce, rosso se cala, e fra quanto finisce) e le truppe. Sotto, riquadri separati (Nico, 27
   * novembre 2026: "separata meglio, evidenziare le cose importanti, mettere tutte le cose"): risorse voce per voce,
   * truppe, impero, province che producono di più.
   */
  private econTexts: TextT[] = [];
  private drawEcon() {
    keepTexts(this.econPanel, this.econTexts);
    pooledTexts(this, this.econTexts, () => this.drawEconInner());
  }

  private econTab: 'overview' | 'provinces' = 'overview';

  private drawEconInner() {
    this.econPanel?.destroy();
    const st = this.run.state, net = st.incomePerMin(), sp = st.upkeepSplit();
    const W = this.SCR_W, M = 18, GAP = 14;
    const items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(g);
    const f1 = (n: number) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1));
    const sign = (n: number) => `${n >= 0 ? '+' : '−'}${f1(Math.abs(n))}`;
    // nella schermata unica: schede ARMY / LINES / ECONOMY, poi le due viste dell'economia
    this.screenTab = 'econ';
    this.screenHead(items);
    let tx = M + 360;
    for (const [k, name] of [['overview', 'OVERVIEW'], ['provinces', 'PROVINCES']] as const) {
      const on = this.econTab === k, t = this.add.text(tx, 18, name, { ...termStyle(12, on ? TCOL.text : TCOL.label), fontStyle: '600' }).setLetterSpacing(1.6);
      if (on) g.fillStyle(TCOL.text, 1).fillRect(tx, 36, t.width, 2);
      else t.setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx('click'); this.econTab = k; this.drawEcon(); });
      items.push(t);
      tx += t.width + 26;
    }
    g.lineStyle(1, TCOL.edge, 0.3).lineBetween(M, 44, W - M, 44);
    const box = (x: number, y: number, w: number, h: number, title: string) => {
      g.fillStyle(TCOL.hover, 0.55).fillRect(x, y, w, h).lineStyle(1, TCOL.edge, 0.45).strokeRect(x, y, w, h);
      if (title) items.push(this.add.text(x + 12, y + 10, title, termStyle(11, TCOL.label)));
    };
    let y = 58;

    if (this.econTab === 'overview') {
      // 1. tabella delle risorse, una riga grande per risorsa (come il pannello di Call of War): scorta, entrate, uscite, saldo
      const dep = (r: Resource) => sp.depots * BALANCE.upkeep.depotSplit[r];
      const cols: [string, number][] = [['stock', 0.30], ['production', 0.44], ['units upkeep', 0.57], ['supply depots', 0.70], ['balance', 0.84], ['runs out in', 1]];
      const TW = W - 2 * M, colX = (k: number) => M + TW * cols[k][1] - 14, RH = 42;
      box(M, y, TW, 30 + (RESOURCES.length + 1) * RH, '');
      items.push(this.add.text(M + 14, y + 9, 'resource', termStyle(11, TCOL.dim)));
      cols.forEach(([n], k) => items.push(this.add.text(colX(k), y + 9, n, termStyle(11, TCOL.dim)).setOrigin(1, 0)));
      let ry = y + 30;
      const row = (k: number, ic: Phaser.GameObjects.GameObject, name: string, vals: [string, number][], big: [string, number]) => {
        if (k % 2 === 0) g.fillStyle(TCOL.edge, 0.05).fillRect(M + 1, ry, TW - 2, RH);
        items.push(ic, this.add.text(M + 46, ry + RH / 2, name, termStyle(15, TCOL.text)).setOrigin(0, 0.5));
        vals.forEach(([v, c], i) => items.push(this.add.text(colX(i), ry + RH / 2, v, termStyle(13, c)).setOrigin(1, 0.5)));
        items.push(this.add.text(colX(4), ry + RH / 2, big[0], termStyle(18, big[1])).setOrigin(1, 0.5));
        ry += RH;
      };
      RESOURCES.forEach((r, k) => {
        const n = net[r], prod = n + sp.units[r] + dep(r), out = n < 0 ? `${Math.max(1, Math.round(st.backpack[r] / -n))} min` : 'never';
        row(k, resIcon(this, r, M + 26, ry + RH / 2, 20), RESOURCE_INFO[r].name,
          [[short(st.backpack[r]), TCOL.text], [`+${f1(prod)}`, TCOL.ok], [sp.units[r] ? `−${f1(sp.units[r])}` : '0', sp.units[r] ? TCOL.alert : TCOL.dim],
            [dep(r) ? `−${f1(dep(r))}` : '0', dep(r) ? TCOL.alert : TCOL.dim], ['', 0], [out, n < 0 ? TCOL.alert : TCOL.label]],
          [`${sign(n)}/min`, n >= 0 ? TCOL.ok : TCOL.alert]);
      });
      // truppe nella stessa tabella: riserva e crescita al minuto
      row(RESOURCES.length, icon(this, 'res-truppe', M + 26, ry + RH / 2, 20, TCOL.text), 'Troops',
        [[short(st.troops), TCOL.text], [`+${short(st.troopsPerSecond * 60)}`, TCOL.ok], ['—', TCOL.dim], ['—', TCOL.dim], ['', 0], ['—', TCOL.dim]],
        [`+${short(st.troopsPerSecond * 60)}/min`, TCOL.ok]);
      y = ry + GAP + 4;

      // 2. grafici di tutta la partita
      const CH = 140, n = 4, gw = (W - 2 * M - GAP * (n - 1)) / n, hist = this.econHist;
      const series = (f: (s: EconSample) => number) => hist.map(f);
      const t0 = hist.length ? hist[0].t : 0, t1 = hist.length ? hist[hist.length - 1].t : 0;
      const chart = (i: number, title: string, lines: { v: number[]; c: number; name: string; r?: Resource }[], zero: boolean, fmt: (v: number) => string) => {
        const x = M + i * (gw + GAP);
        box(x, y, gw, CH, title);
        let lx = x + 12;
        const ly = y + 28;
        for (const l of lines) {
          const now = l.v.length ? fmt(l.v[l.v.length - 1]) : '—';
          if (l.r) items.push(resIcon(this, l.r, lx + 6, ly + 7, 12).setTint(l.c));
          else g.fillStyle(l.c, 1).fillRect(lx, ly + 3, 8, 8);
          const t = this.add.text(lx + (l.r ? 15 : 12), ly, l.r ? now : `${l.name} ${now}`, termStyle(10, TCOL.text));
          items.push(t);
          lx += (l.r ? 15 : 12) + t.width + 12;
        }
        const px = x + 12, py = y + 46, pw = gw - 24, ph = CH - 66;
        g.lineStyle(1, TCOL.edge, 0.3).strokeRect(px, py, pw, ph);
        g.lineStyle(1, TCOL.edge, 0.12).lineBetween(px, py + ph / 2, px + pw, py + ph / 2).lineBetween(px + pw / 2, py, px + pw / 2, py + ph);
        const all = lines.flatMap((l) => l.v);
        if (all.length < 2) items.push(this.add.text(px + pw / 2, py + ph / 2, 'collecting data...', termStyle(11, TCOL.dim)).setOrigin(0.5));
        else {
          let lo = Math.min(...all, zero ? 0 : Infinity), hi = Math.max(...all, zero ? 0 : -Infinity);
          if (hi - lo < 1e-6) { hi += 1; lo -= zero ? 1 : 0; }
          const Y = (v: number) => py + ph - ((v - lo) / (hi - lo)) * ph;
          const X = (k: number) => px + (k / (hist.length - 1)) * pw; // dall'inizio della partita (sinistra) a adesso (destra)
          if (zero && lo < 0) g.lineStyle(1, TCOL.edge, 0.7).lineBetween(px, Y(0), px + pw, Y(0));
          for (const l of lines) {
            if (lines.length === 1) {
              g.fillStyle(l.c, 0.12).beginPath().moveTo(X(0), py + ph);
              l.v.forEach((v, k) => g.lineTo(X(k), Y(v)));
              g.lineTo(X(l.v.length - 1), py + ph).closePath().fillPath();
            }
            g.lineStyle(2, l.c, 1).beginPath();
            l.v.forEach((v, k) => { if (k) g.lineTo(X(k), Y(v)); else g.moveTo(X(k), Y(v)); });
            g.strokePath();
            g.fillStyle(l.c, 1).fillCircle(X(l.v.length - 1), Y(l.v[l.v.length - 1]), 2.5);
          }
          items.push(this.add.text(px + 3, py + 2, fmt(hi), termStyle(10, TCOL.label)),
            this.add.text(px + 3, py + ph - 2, fmt(lo), termStyle(10, TCOL.label)).setOrigin(0, 1));
        }
        items.push(this.add.text(px, py + ph + 3, mmss(t0), termStyle(10, TCOL.dim)),
          this.add.text(px + pw / 2, py + ph + 3, mmss((t0 + t1) / 2), termStyle(10, TCOL.dim)).setOrigin(0.5, 0),
          this.add.text(px + pw, py + ph + 3, `now ${mmss(t1)}`, termStyle(10, TCOL.dim)).setOrigin(1, 0));
      };
      // Radar Terminal: tre toni di ciano al posto dei colori delle risorse; le icone dicono quale è quale
      const rc = (r: Resource, i: number) => (hudTerm() ? [0xa8fff4, 0x4fd8c6, 0x2a8f84][i] : RESOURCE_INFO[r].color);
      const per = (f: (s: EconSample) => Bag) => RESOURCES.map((r, i) => ({ v: series((s) => f(s)[r]), c: rc(r, i), name: RESOURCE_INFO[r].name, r }));
      chart(0, 'STOCK, WHOLE MATCH', per((s) => s.stock), false, short);
      chart(1, 'BALANCE PER MINUTE', per((s) => s.net), true, (v) => sign(v));
      chart(2, 'TROOPS IN RESERVE', [{ v: series((s) => s.troops), c: TCOL.text, name: 'troops' }], false, short);
      chart(3, 'PROVINCES', [{ v: series((s) => s.prov), c: TCOL.ok, name: 'provinces' }], false, short);
      y += CH + GAP;

      // 3. l'impero in una fila di numeri
      const owned = [...st.ownedProvinces(ME)], eff = st.adminEff(ME);
      const supAvg = owned.length ? owned.reduce((n2, p) => n2 + st.supply[p], 0) / owned.length : 1;
      const chips: [string, string, number][] = [
        ['provinces', String(st.player.provinces), TCOL.text], ['cities', String(owned.filter((p) => st.isCity(p)).length), TCOL.text],
        ['buildings', String(owned.filter((p) => st.workOf(p)).length), TCOL.text], ['supply depots', String(st.depotLinks.length), TCOL.text],
        ['average supply', `${Math.round(supAvg * 100)}%`, supAvg < 0.6 ? TCOL.alert : TCOL.text], ['output per province', `${Math.round(eff * 100)}%`, eff < 0.5 ? TCOL.alert : TCOL.text],
      ];
      const cw = (W - 2 * M - GAP * (chips.length - 1)) / chips.length;
      chips.forEach(([k, v, c], i) => {
        const x = M + i * (cw + GAP);
        box(x, y, cw, 54, k.toUpperCase());
        items.push(this.add.text(x + 12, y + 28, v, termStyle(16, c)));
      });
      y += 54;
    } else {
      // province, dalla più ricca: nazione e terreno, risorsa, costruzione, rifornimento, resa al minuto
      const provs = st.map.provinces, nations = new Map(st.map.nations.map((n) => [n.id, n.name]));
      const all = [...st.ownedProvinces(ME)].map((p) => ({ p, v: st.provPerMin(p) })).sort((a, b) => b.v - a.v);
      const TW = W - 2 * M, RH = 26, max = Math.max(1, Math.floor((this.SCR_H - y - 60) / RH)), shown = all.slice(0, max);
      const cx = [M + 14, M + TW * 0.42, M + TW * 0.6, M + TW * 0.78, M + TW - 14];
      box(M, y, TW, 30 + Math.max(1, shown.length) * RH + (all.length > shown.length ? RH : 0), '');
      [['province', 0, 0], ['resource', 1, 0], ['building', 2, 0], ['supply', 3, 1], ['per minute', 4, 1]].forEach(([n, k, o]) =>
        items.push(this.add.text(cx[k as number], y + 9, n as string, termStyle(11, TCOL.dim)).setOrigin(o as number, 0)));
      let ry = y + 30;
      if (!shown.length) items.push(this.add.text(M + 14, ry + 4, 'no provinces yet', termStyle(12, TCOL.dim)));
      shown.forEach(({ p, v }, k) => {
        if (k % 2 === 0) g.fillStyle(TCOL.edge, 0.05).fillRect(M + 1, ry, TW - 2, RH);
        const w = st.workOf(p), res = BALANCE.terrain[provs[p].terrain].res, sup = st.supply[p];
        items.push(this.add.text(cx[0], ry + RH / 2, `${nations.get(provs[p].country) ?? 'Province'}, ${st.isCity(p) ? 'city' : TERRAIN_VIEW[provs[p].terrain].name.toLowerCase()}`, termStyle(12, TCOL.text)).setOrigin(0, 0.5),
          resIcon(this, res, cx[1] + 7, ry + RH / 2, 13), this.add.text(cx[1] + 20, ry + RH / 2, RESOURCE_INFO[res].name, termStyle(12, TCOL.label)).setOrigin(0, 0.5),
          this.add.text(cx[2], ry + RH / 2, w ? WORK_NAME[w] : '—', termStyle(12, w ? TCOL.text : TCOL.dim)).setOrigin(0, 0.5),
          this.add.text(cx[3], ry + RH / 2, `${Math.round(sup * 100)}%`, termStyle(12, sup < 0.6 ? TCOL.alert : TCOL.text)).setOrigin(1, 0.5),
          this.add.text(cx[4], ry + RH / 2, `+${f1(v)}`, termStyle(13, TCOL.ok)).setOrigin(1, 0.5));
        ry += RH;
      });
      if (all.length > shown.length) { items.push(this.add.text(cx[0], ry + RH / 2, `and ${all.length - shown.length} more`, termStyle(11, TCOL.dim)).setOrigin(0, 0.5)); ry += RH; }
      y = ry;
    }

    void y;
    this.econPanel = this.screenPlace(items);
  }

  /**
   * Scheda dei reparti (Nico, 29 novembre 2026: "accanto a Units una scheda che si apre e vede le truppe grandi, tutte le
   * statistiche scritte bene, tipo Economy"): un riquadro per reparto con la foto grande, il segno della mappa, cosa fa,
   * i numeri con le barre (confrontati fra i reparti), cosa batte e da cosa è battuto, quanti ne hai in campo.
   */
  private armyPanel: Phaser.GameObjects.Container | null = null;
  private armyTexts: TextT[] = [];
  private armyAcc = 0;
  /** Pannelli grandi: centrati nello spazio a destra della colonna dei tasti (in verticale su tutto lo schermo). */
  private panelX(w: number): number {
    const { width } = view(this), left = this.portrait ? PAD : this.colRight + 16;
    return Math.round(Math.max(left, left + (width - PAD - left - w) / 2));
  }
  /** Un pannello alla volta (Nico: "nessuna cosa si sovrapponga"): COSTRUISCI, UNITS, ECONOMIA, menu. */
  private closePanels(except: 'build' | 'units' | 'econ' | null) {
    this.closeMenu();
    if (except !== 'build' && this.buildPanel) { this.closeBuildPanel(); if (this.run.wallMode) this.run.setBuildMode(null); }
    if (except !== 'units' && (this.armyPanel || this.linesPanel)) this.closeUnits();
    if (except !== 'econ' && this.econPanel) { this.econPanel.destroy(); this.econPanel = null; this.econBtn.setOn(false); }
    this.closeResearch();
  }

  // ---------- ricerca in partita (Nico, 7 dicembre 2026: "l'albero nel gioco, con un costo decente, potenzia le truppe") ----------
  private researchKey = '';

  private toggleResearch() {
    if (this.researchPanel) { this.closeResearch(); return; }
    this.closePanels(null);
    this.researchKey = '';
    this.drawResearch();
    this.researchBtn.setOn(true);
  }

  private closeResearch() {
    this.researchPanel?.destroy();
    this.researchPanel = null;
    this.researchBtn?.setOn(false);
  }

  // albero della partita come l'Arsenale della home (Nico, 7 dicembre 2026: "in confronto a quello della home è povero"): una
  // riga per reparto con le carte illustrate, collegamenti fra le carte, a destra la scheda della carta scelta (vita, danni,
  // costo prima e dopo, prezzo, tempo, RESEARCH). Sul telefono le carte vanno due per riga e la scheda si apre sopra.
  private researchSel: string | null = null;
  private researchScroll = 0;
  private researchGrid: Phaser.GameObjects.Container | null = null;
  private researchArea = { x: 0, y: 0, w: 0, h: 0, content: 0, ax: 0, ay: 0 };
  private researchDrag: { y: number; s: number; moved: boolean } | null = null;

  private static readonly RES_ROWS = ['Infantry', 'Scouts', 'Artillery', 'Armour', 'Engineers', 'Gunboat', 'Unique unit', 'All units'];

  private scrollResearch(s: number) {
    const A = this.researchArea;
    this.researchScroll = Phaser.Math.Clamp(s, Math.min(0, A.h - A.content), 0);
    this.researchGrid?.setY(A.y + this.researchScroll);
  }

  private drawResearch() {
    const st = this.run.state, { width, height } = view(this);
    const job = st.fieldJob(), left = st.fieldLeft(), bag = st.player.loot, ids = st.fieldIds();
    const key = `${job?.id ?? ''}:${Math.ceil(left / 1000)}:${RESOURCES.map((r) => Math.floor(bag[r])).join(',')}:${ids.map((id) => st.fieldState(id)[0]).join('')}:${this.researchSel}:${width}x${height}`;
    if (key === this.researchKey && this.researchPanel) return;
    this.researchKey = key;
    this.researchPanel?.destroy();
    this.researchGrid = null;
    const left0 = this.portrait ? PAD : this.colRight + 16;
    // stessa misura e posto di ECONOMY, ARMY e BUILD (Nico, 9 dicembre 2026: "standardizza le schede"), ridotta se lo schermo è piccolo
    // più larga delle altre schede (Nico, 9 dicembre 2026: "pannello troppo stretto, testi tagliati"): le carte hanno posto per nome e prezzi
    const RW = 1220, k = Math.min(1, (height - this.topBottom - 20) / this.SCR_H, (width - PAD - left0) / RW);
    // telefono in verticale: largo quanto lo schermo e alto fin sopra le carte in basso (scalata come in largo diventava minuscola)
    const W = this.portrait ? width - 2 * PAD : Math.round(RW * k), H = this.portrait ? Math.max(260, height - this.topBottom - 24 - 210) : Math.round(this.SCR_H * k);
    const wide = W >= 860, M = 16, DW = wide ? 300 : 0;
    const items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(this.add.rectangle(0, 0, W, H, TCOL.bg, 0.98).setOrigin(0).setInteractive(), g); // fondo pieno: ferma i tocchi
    termBox(g, 0, 0, W, H);
    items.push(this.add.text(M, 14, 'RESEARCH', { ...termStyle(18, TCOL.text), fontStyle: '700' }).setLetterSpacing(2.4));
    const cl = this.add.image(W - 22, 24, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(TCOL.label).setInteractive({ useHandCursor: true }).on('pointerup', () => this.closeResearch());
    items.push(cl);
    const head = job ? `Under way: ${this.fieldName(job.id)}, ${mmss(left)}` : 'Paid with this match\'s resources, lasts until the match ends. One at a time.';
    items.push(this.add.text(M, 42, head, { ...termStyle(11, job ? TCOL.accent : TCOL.label), wordWrap: { width: W - DW - 2 * M - 30 } }));
    if (job) g.fillStyle(TCOL.edge, 0.25).fillRect(M, 62, W - DW - 2 * M, 4).fillStyle(TCOL.accent, 1).fillRect(M, 62, (W - DW - 2 * M) * (1 - left / st.fieldTimeMs(job.id)), 4);

    // carte: righe dell'Arsenale, nell'ordine dei reparti
    const rowNums = [...new Set(ids.map((id) => BALANCE.tech[id].row))].sort((a, b) => a - b);
    const gridX = 0, gridW = W - DW - (wide ? M : 0), LW = wide ? 104 : 0, GX = 14, GY = 12;
    const cols = Math.max(...ids.map((id) => BALANCE.tech[id].col)) + 1;
    const NW = wide ? Math.min(250, Math.floor((gridW - LW - M - (cols - 1) * GX) / cols)) : Math.floor((W - 2 * M - 8) / 2), NH = wide ? 70 : 62;
    const IMW = Math.round(NH * 0.8), grid: Phaser.GameObjects.GameObject[] = [], gg = this.add.graphics(); // foto un po' stretta: c'è posto per tre prezzi
    grid.push(gg);
    const pos = new Map<string, { x: number; y: number }>();
    let y = 4;
    for (const r of rowNums) {
      const row = ids.filter((id) => BALANCE.tech[id].row === r).sort((a, b) => BALANCE.tech[a].col - BALANCE.tech[b].col);
      const rname = r === 6 ? unitInfo(BALANCE.civs[st.opts.civ].unit as UnitType).name : HudScene.RES_ROWS[r] ?? '';
      if (wide) {
        grid.push(this.add.text(M, y + NH / 2, rname, { ...termStyle(13, TCOL.text), fontStyle: '600', wordWrap: { width: LW - M - 6 } }).setOrigin(0, 0.5));
        row.forEach((id) => pos.set(id, { x: LW + BALANCE.tech[id].col * (NW + GX), y }));
        if (r === 0) pos.set('fanteria', { x: LW, y }); // la Fanteria c'è già: prima carta della sua riga
        y += NH + GY;
      } else {
        grid.push(this.add.text(M, y, rname.toUpperCase(), termStyle(10, TCOL.label)).setLetterSpacing(1.2));
        y += 16;
        const ex = r === 0 ? 1 : 0; // la Fanteria data in dotazione prende il primo posto
        if (ex) pos.set('fanteria', { x: M, y });
        row.forEach((id, k) => pos.set(id, { x: M + ((k + ex) % 2) * (NW + 8), y: y + Math.floor((k + ex) / 2) * (NH + 8) }));
        y += Math.ceil((row.length + ex) / 2) * (NH + 8) + 6;
      }
    }
    // collegamenti (solo in largo: sul telefono le carte vanno a capo)
    const fp = pos.get('fanteria'), f1 = ids.find((id) => BALANCE.tech[id].row === 0 && !BALANCE.tech[id].req.length);
    if (fp) {
      gg.fillStyle(0x111a22, 0.96).fillRect(fp.x, fp.y, NW, NH).lineStyle(1, TCOL.edge, 0.55).strokeRect(fp.x + 0.5, fp.y + 0.5, NW - 1, NH - 1).fillStyle(OPS.gain, 1).fillRect(fp.x + NW - 4, fp.y + 1, 3, NH - 2);
      if (this.textures.exists('u-fanteria')) grid.push(coverImage(this, 'u-fanteria', fp.x + 1, fp.y + 1, IMW, NH - 2, 0.4));
      grid.push(this.add.text(fp.x + IMW + 9, fp.y + 8, unitInfo('fanteria').name, { ...termStyle(wide ? 13 : 12, TCOL.text), fontStyle: '600' }),
        this.add.text(fp.x + IMW + 9, fp.y + NH - 13, 'Standard issue', termStyle(11, OPS.gain)).setOrigin(0, 0.5));
      const b = f1 && pos.get(f1);
      if (wide && b) gg.lineStyle(1.5, 0xffffff, 0.7).lineBetween(fp.x + NW, fp.y + NH / 2, b.x, b.y + NH / 2);
    }
    if (wide) for (const id of ids) for (const q of BALANCE.tech[id].req) {
      const a = pos.get(q), b = pos.get(id);
      if (!a || !b) continue;
      const done = st.fieldState(q) === 'done';
      gg.lineStyle(done ? 1.5 : 1, 0xffffff, done ? 0.7 : 0.22).lineBetween(a.x + NW, a.y + NH / 2, b.x, b.y + NH / 2);
    }
    if (this.researchSel === null && wide) this.researchSel = ids.find((id) => st.fieldState(id) === 'open') ?? ids[0];
    for (const id of ids) {
      const p = pos.get(id)!, s = st.fieldState(id), T = BALANCE.tech[id], tinf = techInfo(id as never), cost = st.fieldCost(id);
      const locked = s === 'locked', sel = id === this.researchSel;
      gg.fillStyle(0x111a22, 0.96).fillRect(p.x, p.y, NW, NH);
      gg.lineStyle(sel ? 2 : 1, sel ? 0xffffff : s === 'running' ? TCOL.accent : TCOL.edge, sel || s === 'running' ? 1 : locked ? 0.25 : 0.55).strokeRect(p.x + 0.5, p.y + 0.5, NW - 1, NH - 1);
      const u = st.techUnit(id) ?? T.boost?.unit, art = this.textures.exists(`t-${id}`) ? `t-${id}` : u && this.textures.exists(`u-${u}`) ? `u-${u}` : null;
      if (art) grid.push(coverImage(this, art, p.x + 1, p.y + 1, IMW, NH - 2, 0.4).setTint(locked ? 0x5d666e : 0xffffff));
      if (s === 'done') gg.fillStyle(OPS.gain, 1).fillRect(p.x + NW - 4, p.y + 1, 3, NH - 2);
      const tx = p.x + (art ? IMW + 9 : 10), tw = NW - (tx - p.x) - 8;
      const name = T.unique ? unitInfo(u!).name : tinf.name;
      grid.push(this.add.text(tx, p.y + 8, name, { ...termStyle(wide ? 13 : 12, locked ? TCOL.label : TCOL.text), fontStyle: '600', wordWrap: { width: tw } }).setMaxLines(2).setLineSpacing(-2));
      // stato in basso: fatta, in corso, livello dell'Arsenale, la precedente, o prezzo e tempo
      const sy = p.y + NH - 13;
      if (s === 'done') grid.push(this.add.text(tx, sy, 'Done', termStyle(11, OPS.gain)).setOrigin(0, 0.5));
      else if (s === 'running') grid.push(this.add.text(tx, sy, mmss(left), termStyle(11, TCOL.accent)).setOrigin(0, 0.5));
      else if (s === 'locked') { // intera, rimpicciolita se serve (prima tagliata al bordo: "Armoured h")
        const t = this.add.text(tx, sy, this.fieldNeeds(id), termStyle(10, TCOL.label)).setOrigin(0, 0.5);
        if (t.width > tw) t.setScale(tw / t.width);
        grid.push(t);
      }
      else {
        // prezzi: bianchi se li hai, grigi se no (prima rossi e attaccati: Nico, 9 dicembre 2026); stanno nella carta
        let cx = tx;
        const fs = RESOURCES.filter((r) => cost[r]).length > 2 ? 10 : 11, parts: Phaser.GameObjects.GameObject[] = [];
        for (const r of RESOURCES) {
          if (!cost[r]) continue;
          const ok = bag[r] >= cost[r];
          parts.push(resIcon(this, r, cx + 6, sy, 11).setAlpha(ok ? 1 : 0.5));
          const t = this.add.text(cx + 15, sy, cost[r] >= 1000 ? `${(cost[r] / 1000).toFixed(1)}k` : String(cost[r]), termStyle(fs, ok ? TCOL.text : TCOL.label)).setOrigin(0, 0.5);
          parts.push(t);
          cx = t.x + t.width + 9;
        }
        if (cx - tx > tw) { const k2 = tw / (cx - tx); for (const o of parts) { const q = o as Phaser.GameObjects.Image; q.setX(tx + (q.x - tx) * k2).setScale(q.scaleX * k2, q.scaleY * k2); } }
        grid.push(...parts);
      }
      grid.push(this.add.rectangle(p.x, p.y, NW, NH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (this.researchDrag?.moved) return;
        sfx('click');
        this.researchSel = id;
        this.researchKey = '';
        this.drawResearch();
      }));
    }
    // area che scorre sotto la testata
    const top = 76, area = { x: gridX, y: top, w: gridW, h: H - top - 10, content: y + 8, ax: 0, ay: 0 };
    this.researchArea = area;
    const gridC = this.add.container(0, top, grid);
    items.push(gridC);

    // scheda della carta scelta: a destra in largo, sopra a tutto sul telefono (con la X)
    const sid = this.researchSel;
    if (sid && ids.includes(sid)) {
      const dx = wide ? W - DW : 0, dw = wide ? DW - M : W, d: Phaser.GameObjects.GameObject[] = [];
      if (!wide) d.push(this.add.rectangle(0, 0, W, H, TCOL.bg, 1).setOrigin(0).setInteractive());
      const T = BALANCE.tech[sid], tinf = techInfo(sid as never), s = st.fieldState(sid), cost = st.fieldCost(sid);
      const u = st.techUnit(sid) ?? T.boost?.unit, art = this.textures.exists(`t-${sid}`) ? `t-${sid}` : u && this.textures.exists(`u-${u}`) ? `u-${u}` : null;
      const IN = 16, IW = dw - (wide ? 0 : 0), IH = wide ? 150 : 140, iy = wide ? 14 : 0;
      if (art) d.push(coverImage(this, art, 0, iy, IW, IH, 0.3), fade(this, 0, iy + IH * 0.45, IW, IH * 0.55 + 1, TCOL.bg, 0, 1));
      let yy = iy + IH + 4;
      const kicker = T.unique ? 'Unique unit' : T.boost ? `${unitInfo(T.boost.unit).name} upgrade` : T.unit ? 'New unit' : 'All units';
      d.push(this.add.text(IN, yy, kicker.toUpperCase(), termStyle(10, TCOL.label)).setLetterSpacing(1.2));
      yy += 16;
      const nm = this.add.text(IN, yy, T.unique ? unitInfo(u!).name : tinf.name, { ...termStyle(20, TCOL.text), fontStyle: '700', wordWrap: { width: dw - 2 * IN } });
      d.push(nm);
      yy += nm.height + 8;
      // vita, danni e costo in truppe del reparto: adesso e dopo la ricerca
      const type = u ?? null;
      if (type && BALANCE.units[type]) {
        const U = BALANCE.units[type], now = st.boostOf(ME, type);
        const k = T.boost && s !== 'done' ? { hp: T.boost.hp ?? 1, atk: T.boost.atk ?? 1, cost: T.boost.cost ?? 1 } : T.mods && s !== 'done' ? { hp: T.mods.unitHpMult ?? 1, atk: T.mods.unitAttackMult ?? 1, cost: 1 } : { hp: 1, atk: 1, cost: 1 };
        for (const [lab, v, m] of [['Health', U.hp * now.hp * st.opts.unitHpMult, k.hp], ['Damage', U.attack * now.atk, k.atk], ['Troops', U.cost * now.cost, k.cost]] as [string, number, number][]) {
          d.push(this.add.text(IN, yy, lab, termStyle(12, TCOL.label)), this.add.text(dw - IN, yy, m !== 1 ? `${Math.round(v)}  →  ${Math.round(v * m)}` : String(Math.round(v)), termStyle(13, m !== 1 ? OPS.gain : TCOL.text)).setOrigin(1, 0));
          yy += 20;
        }
        yy += 4;
      }
      const desc = this.add.text(IN, yy, T.unique ? unitInfo(u!).desc : tinf.desc, { ...termStyle(12, TCOL.text, false), wordWrap: { width: dw - 2 * IN } });
      d.push(desc);
      yy = desc.y + desc.height + 12;
      if (s !== 'done') {
        for (const r of RESOURCES) {
          if (!cost[r]) continue;
          const ok = bag[r] >= cost[r];
          d.push(resIcon(this, r, IN + 7, yy + 8, 13), this.add.text(IN + 20, yy, `${cost[r].toLocaleString('en-US')} ${RESOURCE_INFO[r].name.toLowerCase()}`, termStyle(13, ok ? TCOL.text : TCOL.alert)),
            this.add.text(dw - IN, yy, `you have ${Math.floor(bag[r]).toLocaleString('en-US')}`, termStyle(11, TCOL.label)).setOrigin(1, 0));
          yy += 20;
        }
        d.push(this.add.text(IN, yy, `Time ${mmss(st.fieldTimeMs(sid))}`, termStyle(12, TCOL.label)));
        yy += 26;
      }
      const label = s === 'done' ? 'DONE' : s === 'running' ? `UNDER WAY ${mmss(left)}` : s === 'locked' ? this.fieldNeeds(sid).toUpperCase()
        : job ? 'ONE RESEARCH AT A TIME' : RESOURCES.every((r) => bag[r] >= cost[r]) ? 'RESEARCH' : 'NOT ENOUGH RESOURCES';
      const can = label === 'RESEARCH', by = Math.min(yy, H - 56);
      const b = this.add.rectangle(IN, by, dw - 2 * IN, 40, can ? 0xeef2f5 : TCOL.bg, 1).setOrigin(0).setStrokeStyle(1, TCOL.edge, can ? 0 : 0.6);
      d.push(b, this.add.text(IN + (dw - 2 * IN) / 2, by + 20, label, { ...termStyle(13, can ? 0x0b1622 : TCOL.label), fontStyle: '700' }).setOrigin(0.5).setLetterSpacing(1.6));
      if (can) b.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        const r = this.run.research(sid);
        if (r === 'ok') sfx('click'); else this.toast(r === 'busy' ? 'One research at a time' : 'Not enough resources', PALETTE.ko);
        this.researchKey = '';
        this.drawResearch();
      });
      if (!wide) {
        const x = this.add.image(W - 22, 22, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(TCOL.text).setInteractive({ useHandCursor: true })
          .on('pointerup', () => { this.researchSel = null; this.researchKey = ''; this.drawResearch(); });
        d.push(this.add.circle(W - 22, 22, 15, 0x05080d, 0.85), x);
      } else g.lineStyle(1, TCOL.edge, 0.35).lineBetween(dx - 8, 14, dx - 8, H - 14);
      items.push(this.add.container(dx, 0, d));
    }
    const x0 = this.panelX(W), y0 = Math.round(Math.max(this.topBottom + 10, (height - H) / 2));
    this.researchPanel = this.add.container(x0, y0, items).setDepth(48);
    // le carte scorrono dentro l'area (trascina o rotella); fuori non si vedono
    const mk = this.make.graphics({}, false).fillRect(x0 + area.x, y0 + area.y, area.w, area.h);
    gridC.setMask(mk.createGeometryMask());
    this.researchGrid = gridC;
    this.researchArea = { ...area, y: top, ax: x0 + area.x, ay: y0 + top };
    this.scrollResearch(this.researchScroll);
  }

  /** Trascinamento e rotella sulle carte della ricerca (registrati una volta in create). */
  private researchInput() {
    const inside = (p: Phaser.Input.Pointer) => {
      const z = this.cameras.main.zoom, x = p.x / z, y = p.y / z, A = this.researchArea;
      return !!this.researchPanel && x >= A.ax && x <= A.ax + A.w && y >= A.ay && y <= A.ay + A.h;
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (inside(p)) this.researchDrag = { y: p.y / this.cameras.main.zoom, s: this.researchScroll, moved: false }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.researchDrag;
      if (!d || !p.isDown) return;
      const dy = p.y / this.cameras.main.zoom - d.y;
      if (Math.abs(dy) > 6) d.moved = true;
      if (d.moved) this.scrollResearch(d.s + dy);
    });
    this.input.on('pointerup', () => { this.researchDrag = null; });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => { if (inside(p)) this.scrollResearch(this.researchScroll - dy); });
  }

  /** + e − a metà altezza, uno sopra l'altro: sul bordo destro, in verticale sul sinistro (a destra finivano sopra audio e ?, 15 dicembre 2026). */
  private placeZoomBtns() {
    const { width, height, portrait } = view(this);
    const x = portrait ? PAD : width - PAD - 48;
    this.zoomBtns.forEach((b, k) => b.setPosition(x, Math.round(height * 0.5) + k * 54).setDepth(30));
  }

  /** Cosa manca prima di una ricerca chiusa: il reparto da sbloccare o la ricerca precedente (Nico: "deve essere correlato"). */
  private fieldNeeds(id: string): string {
    const st = this.run.state, q = BALANCE.tech[id].req.find((r) => st.fieldState(r) !== 'done');
    if (!q) return 'Locked';
    const u = st.techUnit(q);
    return u ? `Unlock ${unitInfo(u).name} first` : `${this.fieldName(q)} first`;
  }

  private fieldName(id: string): string {
    const T = BALANCE.tech[id], u = this.run.state.techUnit(id);
    return T?.unique && u ? unitInfo(u).name : techInfo(id as never).name;
  }

  /** Ricerca avviata o finita (dalla scena della carta). Un reparto nuovo diventa una carta in più. */
  onResearch(id: string, phase: 'start' | 'done') {
    this.researchKey = '';
    if (phase === 'done') {
      this.chat(`RESEARCH DONE\n${this.fieldName(id)}`, TCOL.accent);
      sfx('alert');
      const u = this.run.state.techUnit(id);
      if (u && !this.cards.some((c) => c.type === u)) {
        this.cards.push(new UnitCard(this, u, () => this.onCard(u), (on) => this.unitTip(on ? u : null)));
        this.layout();
      }
    }
  }
  private colRight = PAD + 56; // bordo destro della colonna (i pannelli in basso partono dopo)
  private cardKeys: Phaser.GameObjects.Text[] = [];
  /** Numero del tasto sull'angolo della carta del reparto (1, 2, 3...). */
  private cardKey(k: number, x: number, y: number) {
    // la scena si riapre a ogni partita: i numeri della partita prima sono distrutti (Nico, 10 dicembre 2026: 1, 2, 3 spariti)
    if (!this.cardKeys[k]?.active) this.cardKeys[k] = this.add.text(0, 0, String(k + 1), { fontFamily: FONT_TECH, fontSize: '9px', fontStyle: '700', color: hex(TCOL.bg), resolution: UI() })
      .setOrigin(1, 0).setPadding(3, 1, 3, 1).setBackgroundColor(hex(TCOL.edge)).setDepth(31);
    this.cardKeys[k].setPosition(x, y).setVisible(!this.buildPanel && !this.hiddenLocks.has('units')); // reparti ancora nascosti: niente numero da solo
  }
  /** Tasto 1–9 senza menu aperti: schiera il reparto di quella carta (true = usato). */
  cardHotkey(n: number): boolean {
    if (this.portrait || this.run.state.opts.tutorial) return false;
    const c = this.cards[n - 1];
    if (!c || !c.visible) return false;
    this.onCard(c.type);
    return true;
  }
  // schermata unica ARMY / LINES / ECONOMY (Nico, 4 dicembre 2026: "schede di grandezza standard, così non si collassano"):
  // sempre la stessa misura, ridotta tutta insieme solo se lo schermo è più piccolo
  private readonly SCR_W = 1040;
  private readonly SCR_H = 600;
  private screenTab: 'army' | 'lines' | 'econ' = 'army';
  /** Fondo, schede e chiudi della schermata: il fondo va per primo fra gli oggetti. */
  private screenHead(items: Phaser.GameObjects.GameObject[]) {
    const W = this.SCR_W, M = 18;
    items.unshift(this.add.rectangle(0, 0, W, this.SCR_H, TCOL.bg, 0.97).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6));
    (['army', 'lines', 'econ'] as const).forEach((t, k) => {
      const on = this.screenTab === t, tx = M + k * 110;
      const r = this.add.rectangle(tx, 12, 100, 26, on ? TCOL.edge : TCOL.bg, on ? 1 : 0.9).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6).setInteractive({ useHandCursor: !on });
      if (!on) r.on('pointerup', () => { sfx('click'); this.openScreen(t); });
      items.push(r, this.add.text(tx + 50, 25, { army: 'ARMY', lines: 'LINES', econ: 'ECONOMY' }[t], termStyle(12, on ? TCOL.bg : TCOL.text)).setOrigin(0.5));
    });
    const cl = bigX(this.add.text(W - M, 16, '✕', termStyle(16, TCOL.label)).setOrigin(1, 0).setInteractive({ useHandCursor: true }).on('pointerup', () => this.closeScreen()));
    items.push(cl);
  }
  /** Contenitore della schermata, centrato a destra della colonna, misura fissa. */
  private screenPlace(items: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.Container {
    const { width, height } = view(this), W = this.SCR_W, H = this.SCR_H;
    const k = Math.min(1, (height - this.topBottom - 20) / H, (width - PAD - (this.portrait ? PAD : this.colRight + 16)) / W);
    // telefono: la schermata rimpicciolita rimpiccioliva anche la ✕; resta da almeno 44 punti da toccare (feedback, 8 dicembre 2026:
    // "make the X bigger for mobile")
    if (TOUCH) for (const o of items) {
      if (!(o instanceof Phaser.GameObjects.Text) || o.text !== '✕' || !o.input) continue;
      const px = Math.max(18, (44 / k - o.width) / 2), py = Math.max(16, (44 / k - o.height) / 2);
      o.input.hitArea = new Phaser.Geom.Rectangle(-px, -py, o.width + 2 * px, o.height + 2 * py);
    }
    return this.add.container(this.panelX(W * k), Math.round(Math.max(this.topBottom + 10, (height - H * k) / 2)), items).setDepth(48).setScale(k);
  }
  private openScreen(t: 'army' | 'lines' | 'econ') {
    this.closePanels(null);
    if (this.provCard && this.selUnit < 0) this.hideProvince(); // la scheda della provincia finiva sotto la schermata
    this.screenTab = t;
    this.unitsBtn?.setOn(t !== 'econ');
    this.econBtn.setOn(t === 'econ');
    if (t === 'army') this.drawArmy();
    else if (t === 'lines') { this.linesKey = ''; this.linesBtn.setOn(true); this.drawLines(); }
    else this.drawEcon();
  }
  private closeScreen() {
    this.armyPanel?.destroy(); this.armyPanel = null;
    this.unitSheetBox?.destroy(); this.unitSheetBox = null;
    this.linesPanel?.destroy(); this.linesPanel = null;
    this.econPanel?.destroy(); this.econPanel = null;
    this.linesBtn.setOn(false);
    this.unitsBtn?.setOn(false);
    this.econBtn.setOn(false);
  }
  private unitsTab: 'army' | 'lines' = 'army';
  private toggleArmy() {
    if (this.armyPanel || this.linesPanel) { this.closeScreen(); return; }
    this.openScreen(this.unitsTab);
  }
  /** UNITS alla Call of War (Nico, 4 dicembre 2026: "lines deve essere insieme ad armi e contenere tutto"): una scheda per
   *  l'esercito (i reparti) e una per le linee, gli attacchi e le regioni. */
  private openUnits(tab: 'army' | 'lines') {
    this.unitsTab = tab;
    this.openScreen(tab);
  }
  private closeUnits() {
    this.armyPanel?.destroy(); this.armyPanel = null;
    this.unitSheetBox?.destroy(); this.unitSheetBox = null;
    this.linesPanel?.destroy(); this.linesPanel = null;
    this.linesBtn.setOn(false);
    this.unitsBtn?.setOn(false);
  }
  private drawArmy() {
    keepTexts(this.armyPanel, this.armyTexts);
    pooledTexts(this, this.armyTexts, () => this.drawArmyInner());
  }
  private drawArmyInner() {
    this.armyPanel?.destroy();
    const st = this.run.state, types = st.opts.units, mine = st.unitsOf(ME);
    const W = this.SCR_W, M = 18, GAP = 14; // misura fissa della schermata: su schermi stretti si rimpicciolisce tutta insieme
    const items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(g);
    this.screenTab = 'army';
    this.screenHead(items);
    items.push(this.add.text(M + 350, 18, `${mine.length} in the field, ${mine.reduce((n, u) => n + u.size, 0)} squads`, termStyle(12, TCOL.label)));
    g.lineStyle(1, TCOL.edge, 0.3).lineBetween(M, 44, W - M, 44);
    // numeri veri del giocatore (ricerche e potenziamenti compresi)
    const B = BALANCE.units, boost = (t: UnitType) => st.opts.unitBoost?.[t];
    const hp = (t: UnitType) => B[t].hp * st.opts.unitHpMult * (boost(t)?.hp ?? 1), atk = (t: UnitType) => B[t].attack * (boost(t)?.atk ?? 1);
    const secs = (t: UnitType) => (B[t].moveMs * B.paceMult) / 1000;
    const top = { hp: Math.max(...types.map(hp)), atk: Math.max(...types.map(atk)), range: Math.max(...types.map((t) => B[t].range)), speed: Math.min(...types.map(secs)) };
    // tabella alla Call of War (Nico, 4 dicembre 2026: "quando apri units, se ne hai tante non riesci a leggere niente"): una
    // riga per reparto con foto piccola, quanti in campo e i numeri in colonna; prima un riquadro grande per reparto, con molti
    // reparti il pannello si rimpiccioliva fino a non leggersi
    const RH = 58, HY = 54, C = { pic: M, name: M + 66, field: M + 236, hp: M + 316, atk: M + 386, range: M + 456, speed: M + 526, cost: M + 616, up: M + 716, beats: M + 790 };
    const DW = 96, bw = W - M - DW - 12 - C.beats; // a destra il tasto DEPLOY (i reparti si schierano da qui, Nico 4 dicembre 2026)
    const head: [keyof typeof C, string][] = [['name', 'unit'], ['field', 'in field'], ['hp', 'health'], ['atk', 'attack'], ['range', 'range'], ['speed', 's/tile'], ['cost', 'cost'], ['up', 'upkeep/min'], ['beats', 'beats  /  beaten by']];
    for (const [c, t] of head) items.push(this.add.text(C[c], HY, t.toUpperCase(), termStyle(10, TCOL.label)));
    const bar = (x: number, y: number, f: number) => g.fillStyle(TCOL.edge, 0.15).fillRect(x, y, 54, 3).fillStyle(TCOL.text, 0.9).fillRect(x, y, 54 * Phaser.Math.Clamp(f, 0, 1), 3);
    const name = (u: UnitType) => unitInfo(u).name;
    types.forEach((t, i) => {
      const y = HY + 20 + i * RH, info = unitInfo(t), here = mine.filter((u) => u.type === t), cy = y + RH / 2;
      if (i % 2 === 0) g.fillStyle(TCOL.hover, 0.4).fillRect(M - 6, y, W - 2 * M + 12, RH);
      // riga cliccabile: la scheda grande del reparto (Nico, 4 dicembre 2026: "unità cliccabili che si vede l'immagine grande")
      const hit = this.add.rectangle(M - 6, y, W - 2 * M + 12, RH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => hit.setFillStyle(TCOL.text, 0.06)).on('pointerout', () => hit.setFillStyle(0xffffff, 0.001)).on('pointerup', () => { sfx('click'); this.unitSheet(t); });
      items.push(hit);
      items.push(coverImage(this, `u-${t}`, C.pic, y + 5, 48, RH - 10, 0.3).setTint(hudTerm() ? TCOL.edge : 0xd2d9e0));
      const sym = this.add.graphics().setPosition(C.name + 12, cy + 10).setScale(0.8);
      drawUnitSymbol(sym, t, true, hudTerm() ? TCOL.text : 0xf2f2f2, hudTerm() ? TCOL.bg : undefined);
      items.push(sym, this.add.text(C.name, cy - 18, info.name, termStyle(15, TCOL.text)),
        this.add.text(C.name + 30, cy + 4, info.desc, termStyle(10, TCOL.label)).setWordWrapWidth(C.field - C.name - 40).setMaxLines(1),
        this.add.text(C.field, cy - 8, here.length ? String(here.length) : '—', termStyle(16, here.length ? TCOL.ok : TCOL.dim)));
      // numeri con una barretta sotto: piena = il migliore fra i tuoi reparti
      const nums: [keyof typeof C, string, number][] = [['hp', String(Math.round(hp(t))), hp(t) / top.hp], ['atk', String(Math.round(atk(t))), atk(t) / top.atk],
        ['range', String(B[t].range), B[t].range / top.range], ['speed', secs(t).toFixed(1), top.speed / secs(t)]];
      for (const [c, v, f] of nums) { items.push(this.add.text(C[c], cy - 12, v, termStyle(14, TCOL.text))); bar(C[c], cy + 8, f); }
      const rc = st.unitRes(t), up = B[t].resCost * BALANCE.upkeep.perResCost;
      items.push(icon(this, 'res-truppe', C.cost + 6, cy - 4, 12, TCOL.text), this.add.text(C.cost + 16, cy - 11, `${st.unitCost(ME, t)}`, termStyle(13, TCOL.text)),
        resIcon(this, rc.res, C.cost + 6, cy + 13, 12), this.add.text(C.cost + 16, cy + 6, `${rc.n}`, termStyle(13, TCOL.text)),
        resIcon(this, rc.res, C.up + 6, cy, 12), this.add.text(C.up + 16, cy - 7, `−${up.toFixed(1)}`, termStyle(13, TCOL.alert)));
      const beatenBy = UNIT_TYPES.filter((u) => unitInfo(u).beats.includes(info.cls) && unitInfo(u).cls === u); // solo i reparti base: le unità uniche hanno la classe di uno di loro
      // elenco che non esce dal riquadro: se non ci sta, gli ultimi nomi diventano "+N"
      const list = (y0: number, names: string[], col: number) => {
        const t = this.add.text(C.beats, y0, names.join(', ') || '—', termStyle(11, col));
        for (let k = names.length - 1; k > 0 && t.width > bw; k--) t.setText(`${names.slice(0, k).join(', ')} +${names.length - k}`);
        return t;
      };
      items.push(list(cy - 16, info.beats.map(name), TCOL.ok), list(cy + 2, beatenBy.map(name), TCOL.alert));
      const dx = W - M - DW, dep = this.add.rectangle(dx, cy - 15, DW, 30, TCOL.edge, 1).setOrigin(0).setInteractive({ useHandCursor: true });
      dep.on('pointerup', () => { sfx('click'); this.closeUnits(); this.onCard(t); });
      items.push(dep, this.add.text(dx + DW / 2, cy, 'DEPLOY', termStyle(12, TCOL.bg)).setOrigin(0.5));
    });
    void GAP;
    this.armyPanel = this.screenPlace(items);
  }

  /** Scheda grande di un reparto sopra la tabella UNITS: foto a tutta altezza, cosa fa, numeri, chi batte e da chi è battuto. */
  private unitSheetBox: Phaser.GameObjects.Container | null = null;
  private unitSheet(t: UnitType) {
    this.unitSheetBox?.destroy();
    const st = this.run.state, info = unitInfo(t), B = BALANCE.units, { width, height } = view(this);
    const W = Math.min(900, width - 48), H = Math.min(520, height - this.topBottom - 40), x0 = (width - W) / 2, y0 = Math.max(this.topBottom + 10, (height - H) / 2);
    const IW = Math.round(W * 0.46), P = 26, tx = IW + P, tw = W - IW - 2 * P;
    const veil = this.add.rectangle(-x0, -y0, width, height, 0x020407, 0.7).setOrigin(0).setInteractive();
    const g = this.add.graphics().fillStyle(TCOL.bg, 0.99).fillRect(0, 0, W, H);
    const img = coverImage(this, `u-${t}`, 0, 0, IW, H, 0.3);
    const edge = fade(this, IW - 80, 0, 82, H, TCOL.bg, 0, 1, 'h');
    const items: Phaser.GameObjects.GameObject[] = [veil, g, img, edge];
    let y = P;
    const here = st.unitsOf(ME).filter((u) => u.type === t).length;
    items.push(this.add.text(tx, y, info.name.toUpperCase(), termStyle(28, TCOL.text)), this.add.text(tx, y + 38, here ? `${here} in the field` : 'none in the field', termStyle(12, here ? TCOL.ok : TCOL.dim)));
    y += 64;
    const d = this.add.text(tx, y, info.desc, { ...termStyle(13, TCOL.label), wordWrap: { width: tw }, lineSpacing: 3 });
    items.push(d);
    y += d.height + 18;
    const boost = st.opts.unitBoost?.[t];
    const rows: [string, string][] = [['health', String(Math.round(B[t].hp * st.opts.unitHpMult * (boost?.hp ?? 1)))], ['attack', String(Math.round(B[t].attack * (boost?.atk ?? 1)))],
      ['range', `${B[t].range} ${B[t].range === 1 ? 'tile' : 'tiles'}`], ['speed', `${((B[t].moveMs * B.paceMult) / 1000).toFixed(1)} s per tile`],
      ['cost', `${st.unitCost(ME, t)} troops, ${st.unitRes(t).n} ${RESOURCE_INFO[st.unitRes(t).res].name.toLowerCase()}`]];
    for (const [k, v] of rows) { items.push(this.add.text(tx, y, k.toUpperCase(), termStyle(11, TCOL.label)), this.add.text(tx + 110, y - 2, v, termStyle(15, TCOL.text))); y += 26; }
    y += 8;
    const name = (u: UnitType) => unitInfo(u).name, beatenBy = UNIT_TYPES.filter((u) => unitInfo(u).beats.includes(info.cls) && unitInfo(u).cls === u);
    items.push(this.add.text(tx, y, 'BEATS', termStyle(11, TCOL.label)), this.add.text(tx + 110, y - 2, info.beats.map(name).join(', ') || '—', { ...termStyle(14, TCOL.ok), wordWrap: { width: tw - 110 } }));
    y += 26;
    items.push(this.add.text(tx, y, 'BEATEN BY', termStyle(11, TCOL.label)), this.add.text(tx + 110, y - 2, beatenBy.map(name).join(', ') || '—', { ...termStyle(14, TCOL.alert), wordWrap: { width: tw - 110 } }));
    const close = () => { this.unitSheetBox?.destroy(); this.unitSheetBox = null; };
    const x = bigX(this.add.text(W - 14, 12, '✕', termStyle(18, TCOL.label)).setOrigin(1, 0).setInteractive({ useHandCursor: true }).on('pointerup', close));
    veil.on('pointerup', close);
    items.push(x, this.add.graphics().lineStyle(1, TCOL.edge, 0.8).strokeRect(0.5, 0.5, W - 1, H - 1)); // bordo sopra la foto
    this.unitSheetBox = this.add.container(x0, y0, items).setDepth(49);
  }

  /** Storia per i grafici dell'economia: un campione ogni `EconHistStepMs` di gioco, gli ultimi `EconHistMax`. */
  private econHist: EconSample[] = [];
  private econHistAt = -Infinity;
  private econStep = EconHistStepMs;
  private sampleEcon() {
    const st = this.run.state;
    if (st.gameTimeMs - this.econHistAt < this.econStep) return;
    this.econHistAt = st.gameTimeMs;
    const net = st.incomePerMin(), upkeep = st.upkeepPerMin(), mine = st.unitsOf(ME);
    const gross = { metallo: net.metallo + upkeep.metallo, benzina: net.benzina + upkeep.benzina, cibo: net.cibo + upkeep.cibo };
    this.econHist.push({ t: st.gameTimeMs, stock: { ...st.backpack }, net, gross, upkeep, troops: st.troops, growth: st.troopsPerSecond,
      squads: mine.reduce((n, u) => n + u.size, 0), units: mine.length, prov: st.player.provinces });
    if (this.econHist.length > EconHistMax) {
      this.econHist = this.econHist.filter((_, k) => k % 2 === 0 || k === this.econHist.length - 1);
      this.econStep *= 2;
    }
  }

  private toggleAudio() {
    if (this.audioPanel) {
      this.audioPanel.destroy();
      this.audioPanel = null;
      this.audioBtn.setOn(false);
      return;
    }
    const b = this.audioBtn, x = Math.min(b.x, view(this).width - PAD - 236);
    this.audioPanel = openAudioPanel(this, x, b.y + 44 + 8, 'term');
    this.audioBtn.setOn(true);
  }

  /** Medaglia: apre/chiude il pannello con province, classifica e fine campagna. */
  private toggleMedal() {
    if (this.medalPanel) { this.medalPanel.destroy(); this.medalPanel = null; this.medalBtn.setOn(false); return; }
    this.openMedal();
    this.medalBtn.setOn(true);
  }

  private medalKey = '';
  private medalKeyOf(): string {
    const st = this.run.state, { pos, gap } = st.rank(), left = Math.max(0, st.timeLeft);
    return `${st.player.provinces}|${pos}|${gap}|${mmss(left)}|${left <= BALANCE.campaign.warnMs}`;
  }

  private openMedal() {
    this.medalKey = this.medalKeyOf();
    this.medalPanel?.destroy();
    const st = this.run.state, { pos, gap } = st.rank(), n = st.player.provinces;
    const left = Math.max(0, st.timeLeft), warn = left <= BALANCE.campaign.warnMs;
    // tre righe con la loro icona: province, classifica (o obiettivo della guida), fine campagna
    const lines: [string, string, number][] = [
      ['ui-province', `${n} ${n === 1 ? 'province' : 'provinces'}`, TCOL.text],
      ['ui-trofeo', st.opts.mission ? st.opts.mission.goal.text : st.opts.tutorial ? `Goal ${BALANCE.tutorial.goalProvinces} provinces` : pos === 1 ? `1st in the ranking (+${gap})` : `${ord(pos)} in the ranking`, TCOL.text],
    ];
    if (st.opts.mission?.timeMs && !st.opts.tutorial) lines.push(['ui-tempo', `Mission ends in ${mmss(left)}`, warn ? PALETTE.ko : TCOL.text]);
    else if (!st.opts.tutorial && !st.opts.mission) lines.push(['ui-tempo', `Campaign ends in ${mmss(left)}`, warn ? PALETTE.ko : TCOL.text]);
    const W = 230, H = 22 + lines.length * 26 + 6;
    const bg = this.add.rectangle(0, 0, W, H, TCOL.bg, 0.95).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6);
    const items: Phaser.GameObjects.GameObject[] = [bg, termNotch(this, 8, 0, 'campaign').setOrigin(0, 0.5)];
    lines.forEach(([ic, l, col], k) => {
      const ly = 26 + k * 26;
      items.push(icon(this, ic, 22, ly, 14, col), this.add.text(38, ly, l, termStyle(13, col)).setOrigin(0, 0.5));
    });
    const b = this.medalBtn, x = Math.min(b.x, view(this).width - PAD - W);
    this.medalPanel = this.add.container(x, b.y + 44 + 8, items).setDepth(40);
  }

  private closeMenu() {
    this.menu?.destroy();
    this.menu = null;
    this.menuOf = null;
    this.run.setBuildPeek(false);
  }

  /** Tendina sotto il tasto: MAPPA (tre viste) o COSTRUISCI (edifici). */
  private toggleMenu(kind: 'mappa' | 'costruisci') {
    if (this.menuOf === kind) return this.closeMenu();
    this.closeMenu();
    if (kind === 'costruisci') this.run.setBuildPeek(true);
    const st = this.run.state, btn = kind === 'mappa' ? this.mapBtn : this.buildBtn;
    const W = kind === 'mappa' ? 180 : 250, RH = 34;
    type Row = { label: string; sub?: string; on: boolean; off: boolean; icon?: WorkId; li?: LineIcon; pick: () => void };
    const rows: Row[] = kind === 'mappa'
      // Structures tolta (Nico: doppione di COSTRUISCI); icona per vista
      ? (['politica', 'terreno', 'logistica'] as const).map((m) => ({
        label: { politica: 'Political', terreno: 'Terrain', logistica: 'Logistics' }[m], on: this.run.mapMode === m, off: false,
        li: ({ politica: 'flag', terreno: 'mountain', logistica: 'truck' } as const)[m], pick: () => this.setMapMode(m),
      }))
      : BUILDABLE.map((w) => {
        const D = BALANCE.works[w], locked = !!D.tech && !st.opts.techs.includes(D.tech);
        return {
          label: WORK_NAME[w], icon: w, on: false, off: locked,
          sub: locked ? `needs ${techInfo(D.tech).name}` : workCostText(st.workPrice(w), st.workCost(w)),
          pick: () => { if (locked) return this.toast(`Needs the research ${techInfo(D.tech).name}`, PALETTE.ko, 'ui-lucchetto'); this.run.setBuildMode(w); },
        };
      });
    const H = rows.length * RH + 8;
    const items: Phaser.GameObjects.GameObject[] = [this.add.rectangle(0, 0, W, H, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6)];
    const g = this.add.graphics();
    rows.forEach((r, i) => {
      const y = 4 + i * RH;
      const hit = this.add.rectangle(4, y, W - 8, RH - 2, r.on ? TCOL.hover : TCOL.bg).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => hit.setFillStyle(TCOL.hover)).on('pointerout', () => hit.setFillStyle(r.on ? TCOL.hover : TCOL.bg));
      hit.on('pointerup', () => { this.closeMenu(); r.pick(); buzz(10); sfx('click'); });
      items.push(hit);
      const tx = r.icon || r.li ? 34 : 14, col = r.off ? TCOL.dim : TCOL.text;
      if (r.li) items.push(lineIcon(this, r.li, 20, y + RH / 2 - 1, 15, col));
      if (r.icon) items.push(this.add.image(20, y + RH / 2 - 1, dotTexture(this, `ic-w-${r.icon}`)).setDisplaySize(20, 20).setTint(col)); // a puntini come la carta
      if (kind === 'mappa' && r.on) items.push(icon(this, 'ui-spunta', W - 20, y + RH / 2 - 1, 14, TCOL.ok));
      // viste della carta: tasto numerico come in COSTRUISCI (M apre, 1–3 sceglie)
      // tasto diretto della vista, funziona anche a menu chiuso (Nico, 5 dicembre 2026: "metti shortcuts per le mappe")
      if (kind === 'mappa') items.push(this.add.text(W - 40, y + RH / 2 - 1, ['Z', 'T', 'L'][i], termStyle(11, TCOL.bg)).setOrigin(0.5).setPadding(4, 1, 4, 1).setBackgroundColor(hex(TCOL.edge)));
      if (r.sub) {
        items.push(this.add.text(tx, y + 3, r.label, termStyle(13, col)), this.add.text(tx, y + 18, r.sub, termStyle(11, r.off ? TCOL.dim : TCOL.label)));
      } else items.push(this.add.text(tx, y + RH / 2 - 1, r.label, termStyle(13, col)).setOrigin(0, 0.5));
    });
    items.push(g);
    const { height } = view(this);
    // orizzontale: si apre a destra del tasto della colonna (Call of War); in verticale sotto il tasto
    const y0 = this.portrait ? Math.min(btn.y + 38, height - PAD - H) : Math.min(btn.y, height - PAD - H);
    this.menu = this.add.container(this.portrait ? btn.x + btn.width - W : btn.x + btn.width + 14, y0, items).setDepth(48);
    btn.hideTip(); // il nome del tasto non resta sopra il menu aperto
    this.menuOf = kind;
  }

  /** COSTRUISCI: se stai già costruendo lo spegne, altrimenti apre la tendina degli edifici (anche col tasto B). */
  toggleBuildMenu() {
    if (this.run.state.locked.has('build')) return; // tutorial: non ancora spiegato
    if (this.run.state.opts.tutorial) return;
    if (this.buildPanel) { this.closeBuildPanel(); return; }
    this.closePanels('build');
    if (this.provCard && this.selUnit < 0) this.hideProvince(); // come le altre schede: niente sotto
    this.openBuildPanel();
  }

  /**
   * Scheda BUILD (Nico, 9 dicembre 2026: "se apri build dovresti avere quanti edifici hai, dove sono, statistiche come
   * economia e armi"): stessa misura di ECONOMY e ARMY. In alto un riquadro per tipo (quante pronte, in cantiere, prezzo della
   * prossima, cosa fa), sotto l'elenco delle tue costruzioni con provincia, livello e stato (tocca una riga: la carta ci va).
   * Le costruzioni si scelgono dalla fila in basso a sinistra; con la scheda aperta anche coi numeri (B poi il numero).
   */
  private openBuildPanel() {
    this.buildPanel?.destroy();
    const st = this.run.state, P = st.map.provinces;
    this.run.setBuildPeek(true);
    const W = this.SCR_W, H = this.SCR_H, M = 18, GAP = 12;
    const g = this.add.graphics(), items: Phaser.GameObjects.GameObject[] = [], onTop: Phaser.GameObjects.GameObject[] = [];
    items.push(this.add.rectangle(0, 0, W, H, TCOL.bg, 0.97).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6), g,
      this.add.text(M, 25, 'BUILD', { ...termStyle(14, TCOL.text), fontStyle: '700' }).setOrigin(0, 0.5).setLetterSpacing(1.6),
      bigX(this.add.text(W - M, 16, '✕', termStyle(16, TCOL.label)).setOrigin(1, 0).setInteractive({ useHandCursor: true }).on('pointerup', () => this.toggleBuildMenu())));
    g.lineStyle(1, TCOL.edge, 0.3).lineBetween(M, 44, W - M, 44);
    // le tue province con una costruzione (pronta o in cantiere) o città
    type Row = { p: number; w: WorkId; lvl: number; left: number | null };
    const rows: Row[] = [];
    for (let p = 0; p < P.length; p++) {
      if (st.provOwner[p] !== ME) continue;
      const ready = st.workOf(p), job = st.workInProgress(p), up = st.upgradeInProgress(p);
      if (ready) rows.push({ p, w: ready, lvl: st.provLevel[p], left: up });
      else if (job) rows.push({ p, w: job.work, lvl: 0, left: job.leftMs });
      else if (st.isCity(p)) rows.push({ p, w: 'citta', lvl: 1, left: null });
    }
    // riquadri per tipo
    const n = BUILDABLE.length, BW = (W - 2 * M - GAP * (n - 1)) / n, BH = 170, by = 58;
    BUILDABLE.forEach((w, i) => {
      const D = BALANCE.works[w], locked = !!D.tech && !st.opts.techs.includes(D.tech), x = M + i * (BW + GAP);
      const wc = Phaser.Display.Color.HexStringToColor(WORK_VIEW[w]?.col ?? '#e9ebe6').color;
      const mine = rows.filter((r) => r.w === w), built = mine.filter((r) => r.lvl > 0).length, building = mine.length - built;
      g.fillStyle(TCOL.hover, 0.55).fillRect(x, by, BW, BH).lineStyle(1, TCOL.edge, 0.45).strokeRect(x, by, BW, BH);
      g.fillStyle(wc, locked ? 0.25 : 0.9).fillRect(x + 12, by + 12, 40, 40);
      onTop.push(this.add.image(x + 32, by + 32, `ic-ms-${w}`).setDisplaySize(36, 25).setTint(locked ? TCOL.dim : 0x0b1622)); // stesso simbolo della fila in basso
      if (!TOUCH) onTop.push(this.add.text(x + BW - 12, by + 12, `F${i + 1}`, { fontFamily: FONT_TECH, fontSize: '10px', fontStyle: '700', color: hex(TCOL.bg), resolution: UI() }).setOrigin(1, 0).setPadding(3, 1, 3, 1).setBackgroundColor(hex(TCOL.edge)));
      items.push(this.add.text(x + 62, by + 14, WORK_NAME[w], { ...termStyle(15, locked ? TCOL.dim : TCOL.text), fontStyle: '700' }).setWordWrapWidth(BW - 90).setMaxLines(1),
        this.add.text(x + 62, by + 34, locked ? 'locked' : building ? `${built} built, ${building} building` : `${built} built`, termStyle(12, built ? TCOL.ok : TCOL.label)));
      if (locked) items.push(this.add.text(x + 12, by + 66, `needs ${techInfo(D.tech).name}`, termStyle(12, TCOL.label)));
      else { items.push(this.add.text(x + 12, by + 66, 'next', termStyle(11, TCOL.dim))); this.costIcons(items, st.workCost(w), x + 46, by + 73, 13, false); }
      items.push(this.add.text(x + 12, by + 94, workDesc(w, ''), { ...termStyle(12, TCOL.label), wordWrap: { width: BW - 24 } }).setMaxLines(4).setLineSpacing(2));
    });
    // elenco: dove sono
    const ty = by + BH + 20, cols = [M, M + 330, M + 560, M + 680];
    items.push(this.add.text(M, ty, `YOUR BUILDINGS (${rows.length})`, { ...termStyle(12, TCOL.text), fontStyle: '700' }).setLetterSpacing(1.2));
    ['province', 'building', 'level', 'status'].forEach((h, k) => items.push(this.add.text(cols[k], ty + 24, h, termStyle(11, TCOL.dim))));
    const RH = 26, y0 = ty + 44, foot = 36, max = Math.max(1, Math.floor((H - foot - y0) / RH));
    if (!rows.length) items.push(this.add.text(M, y0 + 6, 'None yet. Pick a building in the row at the bottom left, then click one of your provinces.', termStyle(13, TCOL.label)));
    rows.sort((a, b) => BUILDABLE.indexOf(a.w) - BUILDABLE.indexOf(b.w) || b.lvl - a.lvl).slice(0, max).forEach((r, k) => {
      const y = y0 + k * RH, wc = Phaser.Display.Color.HexStringToColor(WORK_VIEW[r.w]?.col ?? '#e9ebe6').color;
      const hit = this.add.rectangle(M - 6, y, W - 2 * M + 12, RH - 2, k % 2 ? TCOL.bg : TCOL.hover, k % 2 ? 0.01 : 0.35).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => hit.setFillStyle(TCOL.hover, 0.8)).on('pointerout', () => hit.setFillStyle(k % 2 ? TCOL.bg : TCOL.hover, k % 2 ? 0.01 : 0.35))
        .on('pointerup', () => { sfx('click'); this.run.focusProv(r.p); });
      const nation = st.map.nations.find((nn) => nn.id === P[r.p].country)?.name ?? 'No man\'s land';
      items.push(hit, this.add.text(cols[0], y + RH / 2 - 1, `${nation}${st.capitalProv[ME] === r.p ? ', capital' : ''}`, termStyle(13, TCOL.text)).setOrigin(0, 0.5));
      g.fillStyle(wc, 0.9).fillRect(cols[1], y + RH / 2 - 6, 12, 12);
      items.push(this.add.text(cols[1] + 20, y + RH / 2 - 1, WORK_NAME[r.w], termStyle(13, TCOL.text)).setOrigin(0, 0.5),
        this.add.text(cols[2], y + RH / 2 - 1, r.lvl ? String(r.lvl) : '—', termStyle(13, TCOL.text)).setOrigin(0, 0.5),
        this.add.text(cols[3], y + RH / 2 - 1, r.left !== null ? `${r.lvl ? 'upgrading' : 'building'}, ${mmss(Math.max(0, r.left))}` : 'ready', termStyle(13, r.left !== null ? TCOL.accent : TCOL.ok)).setOrigin(0, 0.5));
    });
    if (rows.length > max) items.push(this.add.text(M, H - foot - 2, `and ${rows.length - max} more`, termStyle(11, TCOL.dim)).setOrigin(0, 1));
    items.push(...onTop, this.add.text(M, H - foot / 2, TOUCH ? 'Pick a building in the row at the bottom left, then tap your provinces.' : 'Pick a building in the row at the bottom left (or press its number now), then click your provinces. ESC or right-click to finish.', termStyle(12, TCOL.label)).setOrigin(0, 0.5));
    this.buildPanel = this.screenPlace(items);
    // la mano della regia indica la costruzione nella fila in basso
    this.buildRowPos = Object.fromEntries(this.buildRow.map((b) => [b.w, { x: b.c.x + HudScene.BT / 2, y: b.c.y + HudScene.BT / 2 }]));
    this.buildKey = this.buildKeyOf();
    this.buildBtn.setOn(true);
    this.layoutBuildRow();
  }

  // ---------- fila delle costruzioni (Nico, 9 dicembre 2026: "le truppe in basso a sinistra e un'altra linea con gli edifici") ----------
  private buildRow: { w: WorkId; c: Phaser.GameObjects.Container; frame: Phaser.GameObjects.Rectangle; key: Phaser.GameObjects.Text;
    band: Phaser.GameObjects.Rectangle; ic: Phaser.GameObjects.Image; wc: number; locked: boolean }[] = [];
  private buildTip: Phaser.GameObjects.Text | null = null;
  private static readonly BT = 56; // lato di una costruzione nella fila: come le carte delle truppe (Nico, 9 dicembre 2026)

  private makeBuildRow() {
    for (const b of this.buildRow) b.c.destroy();
    this.buildTip?.destroy();
    const T = HudScene.BT, st = this.run.state;
    this.buildTip = this.add.text(0, 0, '', { ...termStyle(12, TCOL.text), backgroundColor: hex(TCOL.bg), padding: { x: 6, y: 3 } }).setOrigin(0, 1).setDepth(32).setVisible(false);
    this.buildRow = BUILDABLE.map((w, i) => {
      const D = BALANCE.works[w], locked = !!D.tech && !st.opts.techs.includes(D.tech);
      const wc = Phaser.Display.Color.HexStringToColor(WORK_VIEW[w]?.col ?? '#e9ebe6').color;
      // blocco della stessa taglia delle truppe (Nico, 9 dicembre 2026); nero pieno con la fascia del colore sotto, niente velo
      // (Nico, 10 dicembre 2026: "togli la sfumatura, lasciali solo neri con la barra sotto"); tasti F1–F4 fissi (con 7 truppe
      // i numeri arrivavano a 11)
      // segno militare come il simbolo delle truppe (Nico, 10 dicembre 2026: "più come quelle delle truppe, icone
      // migliori, più accese quando possono essere costruite"): accesa e col filo del suo colore se te la puoi permettere
      const frame = this.add.rectangle(0, 0, T, T, 0x000000, 1).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.75).setInteractive({ useHandCursor: true });
      const band = this.add.rectangle(1, T - 6, T - 2, 5, wc, locked ? 0.3 : 1).setOrigin(0);
      // simboli militari veri (APP-6 / MIL-STD-2525, generati con milsymbol, licenza MIT), scelti da Nico sul foglio
      // docs/simboli-costruzioni.png (10 dicembre 2026: F1 fabbrica, F4 rifornimenti, R4 radar, C2 città); larghi quasi quanto il
      // blocco e con le loro proporzioni (prima piccoli: "schiacciati dentro")
      const ik = `ic-ms-${w}`, iw = T - 8, src = this.textures.get(ik).getSourceImage();
      const ic = this.add.image(T / 2, (T - 6) / 2, ik).setDisplaySize(iw, (iw * src.height) / src.width).setTint(locked ? TCOL.dim : 0xf2f5f7);
      const lock = locked ? [this.add.image(T - 11, 11, 'ic-ui-lucchetto').setDisplaySize(11, 11).setTint(TCOL.dim)] : [];
      const key = this.add.text(T - 2, -6, `F${i + 1}`, { fontFamily: FONT_TECH, fontSize: '9px', fontStyle: '700', color: hex(TCOL.bg), resolution: UI() })
        .setOrigin(1, 0).setPadding(3, 1, 3, 1).setBackgroundColor(hex(TCOL.edge));
      const c = this.add.container(0, 0, [frame, band, ic, ...lock, key]).setDepth(31);
      frame.on('pointerover', () => { frame.setFillStyle(TCOL.hover); this.buildTip!.setText(`${WORK_NAME[w]}${locked ? `, needs ${techInfo(D.tech).name}` : ''}`).setPosition(c.x, c.y - 4).setVisible(true); })
        .on('pointerout', () => { frame.setFillStyle(0x000000, 1); this.buildTip!.setVisible(false); })
        .on('pointerup', () => { this.buildTip!.setVisible(false); if (this.run.buildWorkId === w) { this.run.setBuildMode(null); return; } this.pickBuild(w); });
      return { w, c, frame, key, band, ic, wc, locked };
    });
    this.buildCanKey = '';
  }

  /** Accesa se si può costruire adesso (risorse e truppe bastano), spenta se no (4 volte al secondo, solo se cambia). */
  private refreshBuildRow() {
    const st = this.run.state;
    if (!st || !this.buildRow.length) return;
    const can = this.buildRow.map((b) => {
      if (b.locked) return false;
      const cost = st.workCost(b.w), bag = st.backpack;
      return st.troops >= st.workPrice(b.w) && RESOURCES.every((r) => (bag[r] ?? 0) >= (cost[r] ?? 0));
    });
    const key = can.map((v) => (v ? 1 : 0)).join('') + (this.run.buildWorkId ?? '');
    if (key === this.buildCanKey) return;
    this.buildCanKey = key;
    this.buildRow.forEach((b, k) => {
      if (b.locked) return;
      const on = can[k], sel = this.run.buildWorkId === b.w;
      b.ic.setTint(on ? 0xffffff : 0x5c6670);
      b.band.setFillStyle(b.wc, on ? 1 : 0.35);
      if (!sel) b.frame.setStrokeStyle(on ? 1.5 : 1, on ? b.wc : TCOL.edge, on ? 0.95 : 0.5);
    });
  }
  private buildCanKey = '';

  private layoutBuildRow() {
    const { height } = view(this), T = HudScene.BT;
    const on = !this.run.state.opts.tutorial && !this.run.state.locked.has('build');
    // orizzontale: nella stessa fila delle truppe, subito dopo (numeri che continuano); verticale: una fila sopra le carte
    const tops = [...this.cards, ...this.abilityCards].filter((c) => c.visible).map((c) => c.baseY);
    const y0 = (tops.length ? Math.min(...tops) : height - PAD - STATUS_H) - T - 12, row = height - PAD - STATUS_H - 56, n = this.cards.length;
    this.cardKeys.forEach((t, k) => t?.setVisible(!this.buildPanel && !this.portrait && !this.hiddenLocks.has('units') && !!this.cards[k]?.visible));
    this.buildRow.forEach((b, k) => {
      const sel = this.run.buildWorkId === b.w, lift = sel ? 8 : 0;
      if (this.portrait) b.c.setPosition(PAD + k * (T + 6), y0);
      else b.c.setPosition(PAD + (n + k) * 62, row - lift);
      b.c.setVisible(on && !(this.portrait && this.bottomOff)); // in verticale la scheda in basso le copre
      b.key.setVisible(!TOUCH && !this.portrait);
      b.frame.setStrokeStyle(sel ? 2 : 1, sel ? 0xffffff : TCOL.edge, sel ? 1 : 0.75);
    });
    this.buildCanKey = ''; // il filo acceso torna col prossimo controllo
    this.refreshBuildRow();
  }

  /** Costruzione scelta (carta o numero): la scheda si chiude e si piazza sulla carta. */
  private pickBuild(w: WorkId) {
    const D = BALANCE.works[w];
    buzz(10); sfx('click');
    if (D.tech && !this.run.state.opts.techs.includes(D.tech)) return this.toast(`Needs the research ${techInfo(D.tech).name}`, PALETTE.ko, 'ui-lucchetto');
    this.closeBuildPanel();
    this.run.setBuildMode(w);
  }

  private buildAcc = 0;
  private buildRowPos: Record<string, { x: number; y: number }> = {};
  private buildKey = '';
  private buildKeyOf(): string {
    const st = this.run.state, have = st.backpack;
    // anche le tue costruzioni e i secondi dei cantieri: la scheda è un elenco che cambia
    let mine = '';
    for (let p = 0; p < st.provOwner.length; p++) if (st.provOwner[p] === ME && (st.provWork[p] >= 0 || st.isCity(p))) mine += `${p}:${st.provWork[p]}:${st.provLevel[p]}:${Math.ceil(((st.workInProgress(p)?.leftMs ?? st.upgradeInProgress(p)) ?? 0) / 1000)};`;
    return BUILDABLE.map((w) => { const c = st.workCost(w); return RESOURCES.map((r) => `${c[r]}${have[r] < c[r] ? '!' : ''}`).join(','); }).join('|') + this.run.buildWorkId + mine;
  }

  /** Prezzo come icone delle risorse e numeri, da sinistra (o allineato a destra a `x`). Rosso dove non ti basta. */
  private costIcons(items: Phaser.GameObjects.GameObject[], cost: Bag, x: number, y: number, size: number, right: boolean) {
    const have = this.run.state.backpack, parts = RESOURCES.filter((r) => cost[r] > 0);
    if (!parts.length) { items.push(this.add.text(x, y, 'free', termStyle(size, TCOL.label)).setOrigin(right ? 1 : 0, 0.5)); return; }
    const made = parts.map((r) => ({ r, t: this.add.text(0, y, String(cost[r]), termStyle(size, have[r] < cost[r] ? TCOL.alert : TCOL.label)).setOrigin(0, 0.5) }));
    const iw = size + 6, gap = 12, total = made.reduce((s, m) => s + iw + m.t.width, 0) + gap * (made.length - 1);
    let cx = right ? x - total : x;
    for (const m of made) {
      items.push(resIcon(this, m.r, cx + size / 2, y, size + 2));
      m.t.setX(cx + iw);
      items.push(m.t);
      cx += iw + m.t.width + gap;
    }
  }

  /** Dove finisce, in basso a sinistra, la fila dei reparti (in orizzontale): la scheda della provincia e le coordinate dopo. */
  private bottomLeftX(): number {
    const builds = this.portrait ? 0 : this.buildRow.filter((b) => b.c.visible).length; // la fila delle costruzioni segue i reparti
    return Math.max(this.colRight, PAD + (this.cards.length + builds) * 62) + 12;
  }

  /** Bordo sinistro dei tasti in basso a destra (LINES, EXTRACT, pausa, velocità). */
  private bottomRightX(): number {
    const { width, height } = view(this);
    const bs = [this.pauseBtn, this.speedBtn, this.retreatBtn, this.linesBtn].filter((b) => b?.visible && b.y > height / 2);
    return bs.length ? Math.min(...bs.map((b) => b.x)) : width - PAD;
  }

  /** Tasto M: apre o chiude le viste della carta. */
  toggleMapMenu() {
    if (this.run.state.opts.tutorial) return;
    this.toggleMenu('mappa');
  }

  /** Tasto 1–3 con le viste della carta aperte: sceglie la vista (true = usato). */
  mapHotkey(n: number): boolean {
    if (this.menuOf !== 'mappa') return false;
    const m = (['politica', 'terreno', 'logistica'] as const)[n - 1];
    if (!m) return true;
    this.closeMenu();
    this.setMapMode(m);
    sfx('click');
    return true;
  }

  /** Tasto F1–F4: sceglie la costruzione (di nuovo: la lascia), con o senza COSTRUISCI aperto (true = usato). */
  buildFKey(i: number): boolean {
    const w = BUILDABLE[i];
    if (!w || this.portrait || this.run.state.opts.tutorial || this.run.state.locked.has('build')) return false;
    if (this.run.buildWorkId === w) this.run.setBuildMode(null); else this.pickBuild(w);
    this.layoutBuildRow();
    return true;
  }

  private closeBuildPanel() {
    if (!this.buildPanel) return;
    this.buildPanel.destroy();
    this.buildPanel = null;
    this.layoutBuildRow();
    this.run.setBuildPeek(false);
    // reparti ancora nascosti dalla missione restano nascosti; le scritte UNITS/ABILITIES non hanno più posto (comparivano in
    // alto a sinistra chiudendo BUILD, Nico 6 dicembre 2026)
    const units = !this.hiddenLocks.has('units');
    for (const c of [...this.cards, ...this.abilityCards]) c.setVisible(units);
    this.cardKeys.forEach((t) => t.setVisible(units && !this.portrait));
    this.dockG.setVisible(true);
    this.buildBtn.setOn(!!this.run.buildWorkId);
  }

  /** Elenco dei comandi (tasto H). */
  private toggleHelp() {
    if (this.help) {
      this.help.destroy();
      this.help = null;
      return;
    }
    const { width, height } = view(this);
    // comandi in quattro gruppi con la loro icona (prima: un muro di venti righe)
    const groups: [string, string, [string, string][]][] = [
      ['Map', 'ui-mappa', [
        ['Tap any province', 'its info; ATTACK WITH NEAREST UNITS sends your units to take it'],
        ['Tap one of your provinces', 'info and buildings'],
        ['Press and hold', 'info on who owns the province'],
        ['Right-drag, WASD or arrows', 'move the map (phone: drag with a finger)'],
        ['Wheel or pinch', 'zoom'],
        ['Mouse over a border province', 'assault forecast (with units selected: the route)'],
        ['Z, T, L', 'map views: political, terrain, logistics'],
      ]],
      ['Units', 'u-fanteria', [
        ['Unit card, then your territory', 'deploys the unit'],
        ['Click a unit', 'selects it'],
        ['Zoom in on a stack', 'the stack opens: click one unit to select only that one'],
        ['Shift + click', 'add or remove the unit from the group'],
        ['Left-drag', 'box: selects several units (Shift: add)'],
        ['Phone: hold the map, then drag', 'box: selects several units'],
        ['Right-click or tap the destination', 'sends the selected units'],
        ['G, then drag', 'attack line: the selected units deploy along the line'],
        ['C, X', 'merge, split the selected units (a group of units: in two halves)'],
        ['Ctrl or Shift + number, number', 'saves the group, recalls it (twice: the map goes there)'],
        ['Q, Tab, F', 'select all your units, jump to the next one, stop the selected units'],
        ['F1, F2, F3, F4', 'picks a building (again: drops it)'],
      ]],
      ['Abilities and buildings', 'ui-costruisci', [
        ['Ability card, then the map', 'air reconnaissance or bombardment'],
        ['BUILD or B, choose, then drag', 'the building on all your provinces you touch'],
      ]],
      ['Match', 'ui-pausa', [
        ['Space or P', 'strategic pause: taps prepare the plan'],
        ['H', 'these controls, Esc closes'],
      ]],
    ];
    const W = Math.min(680, width - 2 * PAD), kx = 18, vx = Math.min(300, W * 0.46);
    // righe che vanno a capo se serve: l'altezza del riquadro si calcola dopo
    const texts: Phaser.GameObjects.GameObject[] = [];
    let y = 34;
    for (const [name, ic, rows] of groups) {
      texts.push(icon(this, ic, kx + 8, y + 9, 16, TCOL.text), this.add.text(kx + 26, y + 9, name, termStyle(14, TCOL.text)).setOrigin(0, 0.5));
      y += 28;
      for (const [k, v] of rows) {
        const kt = this.add.text(kx, y, k, termStyle(12, TCOL.text)).setWordWrapWidth(vx - kx - 10); // il tasto: bianco
        const vt = this.add.text(vx, y, v, termStyle(12, TCOL.label)).setWordWrapWidth(W - vx - 14); // cosa fa: grigio
        texts.push(kt, vt);
        y += Math.max(kt.height, vt.height) + 6;
      }
      y += 14;
    }
    const H = y;
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, W, H, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6).setInteractive(),
      termNotch(this, 0, 0, 'controls'),
      ...texts,
    ];
    const close = icon(this, 'ui-chiudi', W - 20, 20, 14, TCOL.text);
    const hit = this.add.rectangle(W - 44, 0, 44, 40, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerup', () => this.toggleHelp());
    items.push(close, hit);
    // più alta dello schermo (telefono): si rimpicciola per starci tutta, prima le ultime righe uscivano in basso (15 dicembre 2026)
    const k = Math.min(1, (height - 2 * PAD) / H);
    this.help = this.add.container((width - W * k) / 2, Math.max(PAD, (height - H * k) / 2), items).setDepth(47).setScale(k);
  }

  private setSpeed(s: number) {
    this.run.setSpeed(s);
    this.speedBtn.setLabel(`x${s}`).setOn(s > 1);
  }

  /** Ritirata a doppio tocco: il primo arma, il secondo conferma. */
  private onRetreat() {
    if (this.ended) return;
    if (this.retreatArmed) {
      this.retreatArmed.remove();
      this.retreatArmed = null;
      this.run.ritirata();
      return;
    }
    const fee = Math.round(this.run.state.opts.exitFee * 100);
    this.retreatBtn.setLabel(fee ? `LEAVE −${fee}%?` : 'CONFIRM?').setOn(true); // uscire prima della fine costa
    this.retreatArmed = this.time.delayedCall(2500, () => {
      this.retreatArmed = null;
      this.retreatBtn.setLabel('EXTRACT').setOn(false);
    });
  }

  private tipBox: Phaser.GameObjects.Container | null = null;

  /** Scheda del reparto al passaggio sulla carta, alla Call of War: barre di vita, attacco, velocità e gittata, chi batte e
   *  chi teme, quanto costa (truppe + la sua risorsa). null = chiudi. */
  private unitTip(t: UnitType | null) {
    this.tipBox?.destroy();
    this.tipBox = null;
    const card = t ? this.cards.find((c) => c.type === t) : undefined;
    if (!t || !card) return;
    const st = this.run.state, U = BALANCE.units, info = unitInfo(t), u = U[t];
    const land = UNIT_TYPES.filter((k) => !unitInfo(k).naval);
    const max = (f: (k: UnitType) => number) => Math.max(...land.map(f));
    const W = 240, P = 14, items: Phaser.GameObjects.GameObject[] = [];
    const bg = this.add.graphics(), g = this.add.graphics(); // fondo sotto, barre sopra
    items.push(bg, g);
    let y = P;
    items.push(this.add.text(P, y, info.name, termStyle(16, TCOL.text)));
    y += 24;
    items.push(this.add.text(P, y, info.desc, { ...termStyle(11, TCOL.label), wordWrap: { width: W - 2 * P } }));
    y += (items[items.length - 1] as Phaser.GameObjects.Text).height + 10;
    const bars: [string, number, string][] = [
      ['Health', u.hp / max((k) => U[k].hp), String(u.hp)],
      ['Attack', u.attack / max((k) => U[k].attack), String(u.attack)],
      ['Speed', Math.min(...land.map((k) => U[k].moveMs)) / u.moveMs, `${((u.moveMs * U.paceMult) / 1000).toFixed(1)} s/tile`],
      ['Range', u.range / max((k) => U[k].range), `${u.range}`],
    ];
    // righe a puntini e barre a tacche come la scheda del reparto in Arsenale (Nico, 29 novembre 2026): vita verde, attacco azzurro
    const labs = bars.map(([k]) => this.add.text(P, 0, leader(k), termStyle(11, TCOL.label)));
    const bx = P + Math.max(...labs.map((l) => l.width)) + 8, bw = W - P - bx - 58;
    const tint: Record<string, number> = { Health: OPS.gain, Attack: 0x8fd3e8 };
    bars.forEach(([k, v, txt], i) => {
      items.push(labs[i].setY(y));
      pips(g, bx, y + 2, bw, 10, v, tint[k] ?? 0xc8ccce);
      items.push(this.add.text(W - P, y, txt, termStyle(11, TCOL.text)).setOrigin(1, 0));
      y += 18;
    });
    if (t === 'corazzati') {
      items.push(this.add.text(P, y, 'Fast on plains, slow in mountains', termStyle(11, TCOL.label)));
      y += 18;
    }
    y += 4;
    const names = (ids: UnitType[]) => ids.map((k) => unitInfo(k).name.toLowerCase()).join(', ') || '—';
    const beats = land.filter((k) => info.beats.includes(unitInfo(k).cls) && k === unitInfo(k).cls);
    const fears = land.filter((k) => unitInfo(k).beats.includes(info.cls) && k === unitInfo(k).cls);
    items.push(this.add.text(P, y, `Beats  ${names(beats)}`, { ...termStyle(11, TCOL.ok), wordWrap: { width: W - 2 * P } }));
    y += (items[items.length - 1] as Phaser.GameObjects.Text).height + 2;
    items.push(this.add.text(P, y, `Fears  ${names(fears)}`, { ...termStyle(11, TCOL.alert), wordWrap: { width: W - 2 * P } }));
    y += (items[items.length - 1] as Phaser.GameObjects.Text).height + 10;
    g.lineStyle(1, TCOL.edge, 0.4).lineBetween(P, y, W - P, y);
    y += 10;
    // costo: truppe + la sua risorsa, rosso se non basta
    const cost = st.unitCost(ME, t), r = st.unitRes(t);
    items.push(this.add.text(P, y, 'Cost', termStyle(11, TCOL.label)));
    const tc = this.add.text(P + 62, y, `${cost} troops`, termStyle(13, st.troops >= cost ? TCOL.text : TCOL.alert));
    items.push(tc);
    if (r.n) {
      const rx = tc.x + tc.width + 16;
      items.push(resIcon(this, r.res, rx + 7, y + 8, 14));
      items.push(this.add.text(rx + 18, y, `${r.n} ${RESOURCE_INFO[r.res].name.toLowerCase()}`, termStyle(13, st.backpack[r.res] >= r.n ? TCOL.text : TCOL.alert)));
    }
    y += 20 + P - 6;
    termBox(bg, 0, 0, W, y);
    // sopra la carta (le carte ora stanno in fila in basso: a fianco copriva le altre, Nico 7 dicembre 2026)
    const { width } = view(this);
    const x = Phaser.Math.Clamp(card.x, this.portrait ? PAD : this.colRight + 10, width - PAD - W), yy = Math.max(this.topBottom + 8, card.y - y - 10); // fuori dalla colonna dei tasti
    this.tipBox = this.add.container(x, yy, items).setDepth(45);
  }

  private onCard(t: UnitType) {
    const block = this.run.toggleCard(t);
    if (!block) return;
    const msg = ({ locked: 'Needs the Arsenal', cooldown: 'Card recharging', troops: 'Not enough troops', cap: 'Maximum units on the field', tile: '', city: 'Armies are raised in your cities', res: `Needs ${this.run.state.unitRes(t).n} ${RESOURCE_INFO[this.run.state.unitRes(t).res].name.toLowerCase()} in the pack` } as const)[block];
    const card = this.cards.find((c) => c.type === t)!;
    this.tweens.add({ targets: card, x: card.x + 4, duration: 50, yoyo: true, repeat: 2 });
    if (msg) this.toast(msg, PALETTE.ko, block === 'troops' ? 'res-truppe' : block === 'cooldown' ? 'ui-tempo' : block === 'res' ? `res-${this.run.state.unitRes(t).res}` : 'ui-lucchetto');
    if (block === 'troops') this.troopsTip();
  }

  /** Da dove vengono le truppe ("From where am I supposed to get troops", feedback del 12 dicembre 2026). */
  troopsTip() {
    this.onceTip('troops', 'Troops grow by themselves', 'Every province you hold adds troops each second, cities add more. Units cost troops: take land to raise bigger armies.');
  }

  private bigPrompt: Phaser.GameObjects.Container | null = null;

  /**
   * Suggerimento (Nico: "più chiari e meglio"): riquadro in alto al centro con cosa fare, perché, e un tasto che lo fa
   * subito; ✕ per chiudere, sparisce da solo dopo 14 s o quando premi il tasto.
   */
  tip(title: string, body: string, action: string, run: () => void) {
    this.tipCard?.destroy();
    // in verticale accanto alla colonna dei tasti e sotto la riga della pausa (copriva pausa e MAP, 15 dicembre 2026)
    const { width } = view(this), W = Math.min(420, width - 2 * PAD - (this.portrait ? 64 : 0)), P = 14, items: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    items.push(g, this.add.text(P, P, 'TIP', termStyle(11, TCOL.accent)), this.add.text(P, P + 16, title, termStyle(16, TCOL.text)));
    const b = this.add.text(P, P + 42, body, { ...termStyle(13, TCOL.label), wordWrap: { width: W - 2 * P } });
    items.push(b);
    let h = P + 42 + b.height + 12;
    const bw = 150, bh = 32, btn = this.add.rectangle(P, h, bw, bh, 0xffffff, 1).setOrigin(0).setInteractive({ useHandCursor: true });
    const bt = this.add.text(P + bw / 2, h + bh / 2, action, termStyle(13, 0x0a1018)).setOrigin(0.5);
    const close = bigX(this.add.text(W - P, P - 2, '✕', termStyle(16, TCOL.label)).setOrigin(1, 0).setInteractive({ useHandCursor: true }));
    items.push(btn, bt, close);
    h += bh + P;
    termBox(g, 0, 0, W, h);
    g.fillStyle(TCOL.accent, 1).fillRect(0, 0, 3, h);
    const box = this.add.container(this.portrait ? PAD : width / 2 - W / 2, this.topBottom + (this.portrait ? 60 : 10), items).setDepth(46);
    const done = () => { if (this.tipCard === box) { box.destroy(); this.tipCard = null; } };
    btn.on('pointerup', () => { sfx('click'); done(); run(); });
    close.on('pointerup', () => { sfx('close'); done(); });
    this.time.delayedCall(14_000, done);
    this.tipCard = box;
  }
  /** Consiglio quando ci si blocca, una volta sola per giocatore e fuori da tutorial e missioni (commenti dei giocatori, 15
   *  dicembre 2026: truppe, dove schierare, togliere le linee, "most of the game is extremely unclear"). */
  onceTip(id: string, title: string, body: string, action = 'GOT IT', run: () => void = () => undefined): boolean {
    const st = this.run.state;
    if (st.opts.tutorial || st.opts.mission || this.tipCard || this.advisorCard || this.ended) return false;
    const key = `aa-tip-${id}`;
    try { if (localStorage.getItem(key)) return false; localStorage.setItem(key, '1'); } catch { /* niente salvataggio: si mostra */ }
    this.tip(title, body, action, run);
    return true;
  }
  private tipCard: Phaser.GameObjects.Container | null = null;
  private hintsShown = 0;
  private introQueue: UnitType[] = [];
  private introCard: Phaser.GameObjects.Container | null = null;

  /** Missione: i consigli scritti nella missione (campaign.json), uno alla volta, ognuno quando arriva il suo momento: a tempo,
   *  al primo contatto coi reparti nemici, al primo assalto tuo, all'offensiva nemica annunciata. */
  private missionHints() {
    const st = this.run.state, H = st?.opts.mission?.hints;
    if (!H || this.hintsShown >= H.length || this.tipCard || this.introCard || this.advisorCard) return;
    const h = H[this.hintsShown];
    const ready = h.when === 'contact' ? st.units.some((e) => e.owner !== ME && st.atWar(ME, e.owner) && st.units.some((m) => m.owner === ME && hexDistance(m.tile, e.tile) <= 8))
      : h.when === 'siege' ? st.battles.some((b) => b.by === ME)
      : h.when === 'offensive' ? st.offensive?.phase === 'warn'
      : st.gameTimeMs >= (h.atMs ?? 0);
    if (!ready) return;
    this.hintsShown++;
    this.advisor(h.title, h.text, h.pose ?? (h.when === 'offensive' ? 'warn' : 'point'));
  }

  // ---------- regia della missione ----------
  private coach: Coach | null = null;
  private scriptQueue: BeatAction[] = []; // il generale e i titoli, uno alla volta
  private actRects: Partial<Record<'line' | 'zone' | 'nation' | 'split' | 'merge', Phaser.GameObjects.Rectangle>> = {};

  /** Gesto che la mano sta mostrando (per l'abbandono in PostHog). */
  coachStep(): string | null {
    return this.coach?.step ?? null;
  }

  /** Battuta della regia per l'HUD: il generale parla, i titoli delle fasi, la mano coi gesti. */
  onScript(act: BeatAction) {
    if (act.a === 'coach') this.coach?.set(act.do, act.at, (TOUCH && act.touch) || act.text || '');
    else if (act.a === 'say' || act.a === 'banner') this.scriptQueue.push(act);
    else if (act.a === 'fail') this.notify(act.text, PALETTE.ko);
  }

  /** Prossima battuta in coda, quando non c'è già una scheda aperta. */
  private scriptNext() {
    if (!this.scriptQueue.length || this.advisorCard || this.introCard || this.tipCard || this.ended) return;
    const act = this.scriptQueue.shift()!;
    if (act.a === 'say') this.advisor(act.title, (TOUCH && act.touch) || act.text, act.pose ?? 'point', act.who, act.low);
    else if (act.a === 'banner') this.phaseNote(act.title, act.sub ?? '');
  }

  /** Nuovi ordini di una fase: nei COMMS come gli altri annunci (Nico: "niente scritte grandi al centro"). */
  private phaseNote(title: string, sub: string) {
    this.chat(sub ? `${title.toUpperCase()}\n${sub}` : title.toUpperCase(), TCOL.accent);
    sfx('alert');
  }


  private advisorCard: Phaser.GameObjects.Container | null = null;
  private advisorResume = false;
  private advisorArgs: [string, string, AdvisorPose, string, boolean] | null = null; // per rifarlo se la finestra cambia misura
  private scan: Phaser.GameObjects.TileSprite | null = null;
  /** Skin Radar Terminal: righe orizzontali da schermo a tubo sopra la carta, sotto tutto l'HUD, e bordi scuri come un
   *  vecchio monitor (la foto di riferimento di Nico). */
  private scanlines() {
    this.scan = null;
    this.crt = null;
    this.coords = null;
    this.coordKey = '';
    const c = mapSkin()?.scan ?? 0x000000; // righe del tubo su ogni stile della carta (Nico, 4 dicembre 2026)
    if (!this.textures.exists('hud-scan')) {
      const t = this.textures.createCanvas('hud-scan', 1, 3)!, ctx = t.getContext();
      ctx.fillStyle = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},0.45)`; // righe del tubo ben visibili
      ctx.fillRect(0, 2, 1, 1);
      t.refresh();
    }
    if (!this.textures.exists('hud-crt')) {
      const t = this.textures.createCanvas('hud-crt', 256, 256)!, ctx = t.getContext();
      const gr = ctx.createRadialGradient(128, 128, 60, 128, 128, 182);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 256, 256);
      t.refresh();
    }
    const { width, height } = view(this);
    // righe del tubo tolte dalla carta (Nico, 7 dicembre 2026: "i pixel adesso sono rettangoli"): ogni riga tagliava i puntini
    // a metà; i puntini con le loro fessure fanno già da schermo
    this.scan = this.add.tileSprite(0, 0, width, height, 'hud-scan').setOrigin(0).setDepth(-100).setVisible(false);
    this.crt = this.add.image(0, 0, 'hud-crt').setOrigin(0).setDisplaySize(width, height).setDepth(-99);
    // tremolio leggero della luminosità, come un vecchio tubo catodico
    this.tweens.add({ targets: this.scan, alpha: { from: 0.85, to: 1 }, duration: 90, yoyo: true, repeat: -1, ease: 'Stepped' });
    // riga delle coordinate come in cima alla foto: latitudine e longitudine sotto il mouse e zoom, valori in ciano pieno
    // (solo Radar Terminal, come prima)
    if (mapSkin()?.scan === undefined) return;
    const lab = (s: string) => this.add.text(0, 0, s, termStyle(13, TCOL.label));
    const val = () => this.add.text(0, 0, '', termStyle(13, TCOL.bg)).setBackgroundColor(hex(TCOL.edge)).setPadding(4, 1, 4, 1);
    this.coordVals = [val(), val(), val()];
    this.coords = this.add.container(0, 0, [this.add.graphics(), lab('Lat'), this.coordVals[0], lab('Lon'), this.coordVals[1], lab('Zoom'), this.coordVals[2]]).setDepth(-50);
  }
  private crt: Phaser.GameObjects.Image | null = null;

  /** Dispositivo lento (RunScene): via nuvole e velo dei bordi, una volta per partita. */
  lighten() {
    if (this.light) return;
    this.light = true;
    for (const c of this.clouds) c.t.setVisible(false);
    this.crt?.setVisible(false);
  }
  private light = false;
  private coords: Phaser.GameObjects.Container | null = null;
  private clouds: { t: Phaser.GameObjects.TileSprite; vx: number; vy: number; par: number }[] = [];
  private camPrev = { x: 0, y: 0 };
  private coordVals: Phaser.GameObjects.Text[] = [];
  private coordKey = '';

  /** Radar Terminal: coordinate sotto il mouse e zoom nella riga in basso al centro (nascosta con la scheda della provincia). */
  private updateCoords() {
    const c = this.coords, cam = this.run.cameras?.main;
    if (!c || !cam) return;
    const p = this.input.activePointer, w = cam.getWorldPoint(p.x, p.y), [lon, lat] = this.run.worldToLonLat(w.x, w.y);
    const vals = [`${Math.abs(lat).toFixed(4).padStart(7, '0')} ${lat >= 0 ? 'N' : 'S'}`, `${Math.abs(lon).toFixed(4).padStart(8, '0')} ${lon >= 0 ? 'E' : 'W'}`, `x ${(cam.zoom / UI()).toFixed(1)}`];
    const key = vals.join('|');
    if (key !== this.coordKey) { this.coordKey = key; vals.forEach((v, i) => this.coordVals[i].setText(v)); this.placeCoords(); }
    c.setVisible(this.provCardP < 0 && this.selUnit < 0);
  }

  private placeCoords() {
    const c = this.coords;
    if (!c) return;
    let x = 0;
    const [bg, ...texts] = c.list as [Phaser.GameObjects.Graphics, ...Phaser.GameObjects.Text[]];
    texts.forEach((t, i) => { t.setPosition(x, 0); x += t.width + (i % 2 ? 16 : 6); });
    termBox(bg.clear(), -10, -6, x - 16 + 20, texts[1].height + 12); // riquadro: i nomi della carta sotto non si mescolano
    // nello spazio libero fra i reparti a sinistra e i tasti a destra
    const { height } = view(this), l = this.portrait ? this.leftPanel.x + 170 : this.bottomLeftX(), r = this.bottomRightX() - 12;
    c.setPosition(Math.round((l + r) / 2 - (x - 16) / 2), Math.round(height - PAD - safeInsets().bottom - 22));
  }


  /**
   * Il generale della campagna (Nico, 29 novembre 2026: "una figura di riferimento che esca con i pop-up, belli centrati nello
   * schermo"): scheda al centro con la sua foto a sinistra, chi parla, cosa fare e perché. Si legge a tempo fermo.
   */
  private advisor(title: string, body: string, pose: AdvisorPose, who = 'GENERAL VICTOR HALE', low = false) {
    this.advisorArgs = [title, body, pose, who, low];
    this.advisorCard?.destroy();
    const st = this.run.state;
    if (!this.advisorCard) this.advisorResume = !st.paused; // un consiglio dopo l'altro: conta come era prima del primo
    if (!st.paused) st.exec({ k: 'pause', on: true });
    const { width, height } = view(this), W = Math.min(660, width - 2 * PAD), IW = Math.round(W * 0.36), P = 22, tx = IW + P, tw = W - tx - P;
    const items: Phaser.GameObjects.GameObject[] = [];
    const veil = this.add.rectangle(0, 0, width, height, 0x05080c, 0.5).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    items.push(veil, g);
    let y = P;
    const whoT = this.add.text(tx, y, who.toUpperCase(), termStyle(11, TCOL.accent)).setLetterSpacing(1.6);
    y += 20;
    const head = this.add.text(tx, y, title, { ...termStyle(22, TCOL.text), wordWrap: { width: tw } });
    y += head.height + 10;
    const text = this.add.text(tx, y, body, { ...termStyle(14, TCOL.label), wordWrap: { width: tw }, lineSpacing: 4 });
    y += text.height + 18;
    const bw = 150, bh = 34, btn = this.add.rectangle(tx, y, bw, bh, 0xffffff, 1).setOrigin(0).setInteractive({ useHandCursor: true });
    const bt = this.add.text(tx + bw / 2, y + bh / 2, 'Got it', termStyle(13, 0x0a1018)).setOrigin(0.5);
    const H = Math.max(y + bh + P, Math.round(IW * 1.2)), dy = Math.round((H - (y + bh + P)) / 2); // testo al centro in altezza
    for (const o of [whoT, head, text, btn, bt]) o.y += dy;
    g.fillStyle(TCOL.bg, 1).fillRect(0, 0, W, H); // pieno: la carta sotto non deve trasparire
    termBox(g, 0, 0, W, H);
    // la foto sta dentro il filo del riquadro, e il filo si ridisegna sopra (Nico, 6 dicembre 2026: "l'immagine sembra messa sopra")
    const img = coverImage(this, `gen-${pose}`, 1, 1, IW - 1, H - 2, 0.2);
    const edge = fade(this, IW - 70, 1, 70, H - 2, TCOL.bg, 0, 1, 'h');
    g.fillStyle(TCOL.accent, 1).fillRect(0, 0, 3, H);
    const rim = this.add.graphics().lineStyle(1, TCOL.edge, 0.6).strokeRect(0.5, 0.5, W - 1, H - 1);
    items.push(img, edge, rim, whoT, head, text, btn, bt);
    // low: in basso, così il luogo che la camera mostra al centro resta in vista (tutorial della campagna, 3 dicembre 2026)
    const x0 = width / 2 - W / 2, y0 = low ? Math.max(this.topBottom + 10, height - H - 24) : Math.max(this.topBottom + 10, height / 2 - H / 2);
    veil.setPosition(-x0, -y0);
    const box = this.add.container(x0, y0, items).setDepth(48);
    box.setAlpha(0);
    this.tweens.add({ targets: box, alpha: 1, duration: 180 });
    const close = () => {
      if (this.advisorCard !== box) return;
      box.destroy();
      this.advisorCard = null;
      this.swallowUntil = this.time.now + 250; // lo stesso clic non arriva alla carta sotto (Got it selezionava le pedine)
      if (this.advisorResume && this.run.state.paused) this.run.state.exec({ k: 'pause', on: false });
    };
    btn.on('pointerup', () => { sfx('click'); close(); });
    this.advisorCard = box;
  }

  /** Missione che insegna un reparto: all'inizio la sua scheda (video, cos'è, chi batte, chi lo batte), a tempo fermo. */
  private unitIntro() {
    this.introCard?.destroy();
    this.introCard = null;
    const st = this.run.state, t = this.introQueue.shift();
    if (!t) { if (st.paused) st.exec({ k: 'pause', on: false }); return; }
    if (!st.paused) st.exec({ k: 'pause', on: true }); // si legge a tempo fermo
    const { width, height } = view(this), W = Math.min(520, width - 2 * PAD), P = 20, vw = W - 2 * P, vh = Math.round(vw * 9 / 16);
    const items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(g);
    const url = unitVideoUrl(t);
    items.push(url ? unitVideo(this, url, P, P, vw, vh) : this.add.image(P + vw / 2, P + vh / 2, `u-${t}`).setDisplaySize(vh, vh));
    let y = P + vh + 16;
    items.push(this.add.text(P, y, 'NEW UNIT', termStyle(11, TCOL.accent)).setLetterSpacing(1.6));
    y += 18;
    const name = this.add.text(P, y, unitInfo(t).name, termStyle(24, TCOL.text));
    items.push(name);
    y += name.height + 8;
    for (const l of unitLines(t)) {
      const tx = this.add.text(P, y, l, { ...termStyle(13, TCOL.label), wordWrap: { width: vw } });
      items.push(tx);
      y += tx.height + 6;
    }
    y += 8;
    const bw = 150, bh = 34, btn = this.add.rectangle(P, y, bw, bh, 0xffffff, 1).setOrigin(0).setInteractive({ useHandCursor: true });
    items.push(btn, this.add.text(P + bw / 2, y + bh / 2, 'Got it', termStyle(13, 0x0a1018)).setOrigin(0.5));
    btn.on('pointerup', () => { sfx('click'); this.unitIntro(); });
    const H = y + bh + P;
    termBox(g, 0, 0, W, H);
    g.fillStyle(TCOL.accent, 1).fillRect(0, 0, 3, H);
    this.introCard = this.add.container(width / 2 - W / 2, Math.max(this.topBottom + 10, height / 2 - H / 2), items).setDepth(47);
  }

  /** Istruzione grande al centro (sandbox: scegli dove partire); null = via. */
  centerPrompt(title: string | null, sub = '') {
    this.bigPrompt?.destroy();
    this.bigPrompt = null;
    if (!title) return;
    const { width, height } = view(this);
    // largo al massimo quanto lo schermo (telefono in verticale, 7 dicembre 2026: il titolo usciva dai bordi)
    const maxW = width - 2 * PAD - 32;
    const t = this.add.text(0, 0, title, termStyle(28, TCOL.text)).setOrigin(0.5, 0);
    if (t.width > maxW) t.setFontSize(Math.floor(28 * maxW / t.width));
    const d = this.add.text(0, t.height + 6, sub, termStyle(13, TCOL.label)).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(maxW);
    const w = Math.max(t.width, d.width) + 32, h = t.height + d.height + 36;
    const bg = this.add.rectangle(0, -14, w, h, TCOL.bg, 0.92).setOrigin(0.5, 0).setStrokeStyle(1, TCOL.edge, 0.6);
    this.bigPrompt = this.add.container(width / 2, height * 0.16, [bg, t, d]).setDepth(46);
    this.tweens.add({ targets: t, alpha: { from: 1, to: 0.55 }, duration: 900, yoyo: true, repeat: -1 });
  }

  /** Toglie il messaggio di contesto solo se è ancora quello (un altro arrivato nel frattempo resta). */
  clearHint(msg: string) {
    if (this.hint.text === msg) this.setHint(null);
  }

  /** Messaggio di contesto in alto al centro (null = nascondi). */
  /** Cartellino piccolo d'aiuto: tolto per sempre (Nico, 26 novembre 2026: "o quelli grandi per cose serie o niente").
   *  Le chiamate restano: il cartellino non si mostra mai. */
  setHint(_msg: string | null) {
    this.tweens.killTweensOf(this.hint);
    this.hint.setVisible(false);
  }

  private layout() {
    this.placeZoomBtns();
    const { width, height, portrait } = view(this);
    // il generale aperto si rifà alla misura nuova (prima restava fuori schermo, Nico 4 dicembre 2026)
    if (this.advisorCard?.active && this.advisorArgs) this.time.delayedCall(0, () => { if (this.advisorCard?.active && this.advisorArgs) this.advisor(...this.advisorArgs); });
    this.scan?.setSize(width, height);
    this.crt?.setDisplaySize(width, height);
    this.coordKey = ''; // la riga delle coordinate si rimette al prossimo fotogramma, coi tasti già al loro posto
    this.portrait = portrait;
    const P = this.leftPanel;
    const topPad = PAD + safeInsets().top; // notch/Dynamic Island: la barra in alto non ci deve finire sotto
    // potenze: l'elenco nell'angolo è tolto (Nico: non si capiva); le schede degli imperi si aprono toccando la mappa
    this.rightPanel.setVisible(false);
    this.symbols.setVisible(false);
    this.rows.forEach((r) => r.setVisible(false));
    this.notches[2].setVisible(false);
    this.troopsLbl.setVisible(false);
    const f = this.frames.clear().setVisible(true);
    const box = (x: number, y: number, w: number, h: number, label: Phaser.GameObjects.Text | null) => {
      f.fillStyle(TCOL.bg, 0.94).fillRect(x, y, w, h).lineStyle(1, TCOL.edge, 0.6).strokeRect(x, y, w, h);
      // etichetta dentro il riquadro, in alto a sinistra (Nico: sul bordo era centrata male)
      label?.setPosition(x + 10, y + 7).setOrigin(0, 0).setBackgroundColor('rgba(0,0,0,0)').setVisible(true);
    };
    if (portrait) {
      // verticale: una barra sola in alto (Nico, 7 dicembre 2026: "barra in alto compatta"): truppe, bottino e tempo in una
      // riga; economia, radar e audio scendono nella colonna dei tasti a destra
      const w = width - 2 * PAD, TH = 50;
      P.setPosition(PAD, topPad).setSize(w, TH);
      box(PAD, topPad, w, TH, null);
      this.notches[0].setVisible(false);
      this.resLabel.setVisible(false);
      this.notches[1].setVisible(false);
      this.troopIcon.setPosition(PAD + 10, topPad + 17); // sulla riga delle risorse
      this.troops.setScale(0.8).setOriginY(0.5).setPosition(PAD + 38, topPad + 18); // stessa riga di icona e risorse (Nico: non allineate)
      for (const b of [...this.viewBtns, this.unitsBtn]) b.setVisible(false); // la colonna c'è solo in orizzontale
      // tempo nella riga sotto, accanto alla pausa: in alto c'è posto per le tre risorse
      // senza pausa (missioni che non l'hanno ancora spiegata) il tempo va a filo del bordo destro
      this.medalBtn.setVisible(true).setPosition(width - PAD - (this.pauseBtn.visible ? 56 + 8 : 0) - this.medalBtn.width, topPad + TH + 8);
      this.timeText.setVisible(false);
      this.timeHit.setVisible(false);
      // colonna dei tasti a destra, un tasto ogni 60 punti (prima 38: i nomi sotto le icone finivano sotto il tasto dopo)
      const colX = width - PAD - 56, col = [this.mapBtn, this.buildBtn, this.researchBtn, this.econBtn, this.radarBtn].filter((b) => b.visible);
      col.forEach((b, k) => b.setPosition(colX, topPad + TH + 8 + 44 + 8 + k * 60));
      this.audioBtn.setVisible(true).setPosition(colX + 6, topPad + TH + 8 + 44 + 8 + col.length * 60);
      this.helpBtn.setPosition(colX + 11, this.audioBtn.y + 44 + 8);
      const rx0 = PAD + 132, rStep = (width - PAD - 8 - rx0) / 3;
      this.layoutResources(rx0, topPad + 17, rStep);
      this.topBottom = topPad + TH;
      this.symPos = this.rows.map(() => ({ x: 0, y: 0 }));
      this.unitPos = this.rows.map(() => null);
      const pb = height - PAD - STATUS_H; // fondo utile: sopra la barra di stato della carta
      this.speedBtn.setPosition(width - PAD - 56, pb - 44);
      this.pauseBtn.setPosition(width - PAD - 56, this.topBottom + 8); // in alto a destra: in basso ci sono le carte
      this.retreatBtn.setPosition(width - PAD - 124, pb - this.portraitCardH() - 8 - 44); // sulla riga delle leve, sopra le carte
      // a sinistra di EXTRACT se c'è posto, altrimenti sopra (finiva sotto l'ultima carta delle costruzioni, 15 dicembre 2026)
      const levY = pb - this.portraitCardH() - 8 - 44, linesX = width - PAD - 124 - 8 - this.linesBtn.width;
      const buildEnd = PAD + this.buildRow.length * (HudScene.BT + 6) - 6;
      if (linesX >= buildEnd + 8) this.linesBtn.setPosition(linesX, levY);
      else this.linesBtn.setPosition(width - PAD - this.linesBtn.width, levY - 8 - 44);
      this.seed.setPosition(width - PAD, pb - 2 * 44 - 8 - 6);
      this.objPos = { x: PAD, y: this.topBottom + 8 + 44 + 8, w: Math.min(300, width - 2 * PAD - 170) }; // sotto COMMS (prima ci finiva sotto)
      this.hint.setPosition(width / 2, this.topBottom + 132).setWordWrapWidth(width - 2 * PAD - 140);
      this.dockG.clear(); // in verticale niente riquadri attorno alle carte
      this.notches[3].setVisible(false);
      this.notches[4].setVisible(false);
    } else {
      // orizzontale: una sola barra compatta in alto a sinistra (esercito | fronte | bottino), tasti in alto a destra
      // riquadro territorio tolto (Nico): al suo posto, dopo il bottino, il tasto con la medaglia
      // (Nico, 28 novembre 2026: "metti ordine") esercito, bottino e tempo in una striscia sola, tutti alti uguali; l'audio sta
      // nelle impostazioni in alto a destra. Nella guida resta la medaglia
      // Layout di Call of War (Nico, 4 dicembre 2026: "copia letteralmente Call of War", guardato nel gioco vero:
      // concept-art/riferimenti/callofwar): una barra sottile a tutta larghezza in alto (profilo a sinistra, soldati e risorse al
      // centro con le entrate sotto, tempo, EXTRACT e impostazioni a destra), una colonna di tasti quadrati a sola icona sul
      // lato sinistro, i pannelli della provincia e del reparto in basso al centro
      const TB = STRIP_H, tut = this.run.state.opts.tutorial;
      f.fillStyle(TCOL.bg, 0.96).fillRect(0, 0, width, topPad + TB).lineStyle(1, TCOL.edge, 0.6).lineBetween(0, topPad + TB + 0.5, width, topPad + TB + 0.5);
      P.setPosition(0, 0).setSize(width, topPad + TB); // area dei tocchi della barra
      for (const n of [this.notches[0], this.notches[1]]) n.setVisible(false);
      this.resLabel.setVisible(false);
      // tutto sulla riga di mezzo della barra: icone, numeri, entrate, tempo e tasti (Nico: "niente è allineato")
      const midY = topPad + TB / 2, BH = 34, by0 = Math.round(midY - BH / 2);
      // a destra: impostazioni ed EXTRACT staccati dal bordo e dalla riga, poi il tempo
      this.settingsBtn.setPosition(width - PAD - 34, by0);
      if (!tut) this.audioBtn.setPosition(this.settingsBtn.x + 34 - 236, topPad); // il pannello dell'audio si apre sotto le impostazioni
      this.helpBtn.setPosition(this.settingsBtn.x - 8 - 34, by0);
      this.retreatBtn.setPosition(this.helpBtn.x - 10 - this.retreatBtn.width, by0);
      const tW = tut ? this.medalBtn.width : 96, bx = this.retreatBtn.x - 16 - tW;
      if (tut) {
        this.medalBtn.setVisible(true).setPosition(bx, midY - 22);
        this.timeText.setVisible(false);
        this.timeHit.setVisible(false);
      } else {
        this.timeText.setFontSize(20).setOrigin(0, 0.5).setPosition(bx, midY).setVisible(true);
        this.timeHit.setPosition(bx - 6, topPad).setSize(tW + 12, TB).setVisible(true);
        this.medalBtn.setVisible(false).setPosition(bx, topPad + TB - 44); // nascosto: il pannello si apre sotto la barra
      }
      this.audioBtn.setVisible(tut).setPosition(bx - 50, midY - 22);
      // a sinistra: soldati, poi le tre risorse; ognuna icona, numero e entrate al minuto sulla stessa riga
      const rW = 172, aW = 186; // celle uguali: icona e numero a sinistra, entrate allineate a destra (Nico, 7 dicembre 2026: "sbandata")
      this.troopIcon.setPosition(PAD + 6, midY);
      this.troops.setScale(0.72).setOriginY(0.5).setPosition(PAD + 32, midY + 2);
      RESOURCES.forEach((_r, k) => {
        const cx = PAD + aW + k * rW;
        f.lineStyle(1, TCOL.edge, 0.25).lineBetween(cx - 18, topPad + 10, cx - 18, topPad + TB - 10);
        this.resIcons[k].setPosition(cx + 8, midY);
        this.resTexts[k].setPosition(cx + 28, midY + 2); // staccato dall'icona; +2: le cifre a rullo stavano più in alto delle icone (Nico)
        this.incTexts[k].setOrigin(1, 0.5).setPosition(cx + rW - 40, midY);
      });
      this.alertAt = { x: PAD + aW + 3 * rW + 10, y: topPad + 6 };
      this.topBottom = topPad + TB;
      this.symPos = this.rows.map(() => ({ x: 0, y: 0 }));
      this.unitPos = this.rows.map(() => null);
      this.linesBtn.setVisible(false);
      // colonna al centro del lato sinistro: MAP (le tre viste in un menu, 1-2-3), BUILD, ARMY, ECONOMY, RADAR
      // (Nico, 4 dicembre 2026: "metti tutte le mappe in una")
      this.viewBtns.forEach((b) => b.setVisible(false));
      this.mapBtn.setVisible(!tut);
      const tools = [this.mapBtn, this.buildBtn, this.researchBtn, this.unitsBtn, this.econBtn, this.radarBtn].filter((b) => b.visible);
      const step = 62, top = this.topBottom + 12, bottom = height - PAD - STATUS_H - 56 - 16, colH = tools.length * step - 6;
      const colY = Math.max(top, Math.round((top + bottom) / 2 - colH / 2));
      tools.forEach((b, k) => b.setPosition(PAD, colY + k * step));
      this.colRight = PAD + 56;
      // COMMS a destra sotto la barra, staccato dai tasti
      this.chatTop = this.topBottom + 14;
      const by = height - PAD - STATUS_H - 44; // tempo in basso a destra: pausa e velocità
      this.speedBtn.setPosition(width - PAD - 56, by);
      this.pauseBtn.setPosition(width - PAD - 56 - 8 - 56, by);
      this.seed.setPosition(width - PAD, by - 6);
      this.objPos = { x: PAD, y: this.topBottom + 14, w: 300 }; // a filo del bordo sinistro (Nico, 6 dicembre 2026) // accanto alla colonna dei tasti; stretto: copre meno carta (Nico, 28 novembre 2026)
      this.hint.setPosition(width / 2, this.topBottom + 24).setWordWrapWidth(420); // al centro in alto: fuori dagli obiettivi (le scritte della guida)
      // i reparti stanno nella colonna: niente più riquadro in basso a sinistra
      this.dockG.clear();
      this.notches[3].setVisible(false);
      this.notches[4].setVisible(false);
    }
    for (const o of [this.stats, this.stormText, this.clockIcon]) o.setVisible(false); // ora nel pannello della medaglia
    if (this.medalPanel) this.openMedal();
    P.setFillStyle(TCOL.bg, 0);
    // la cornice disegnata del rettangolo segue la nuova misura
    P.setStrokeStyle(); // il disegno lo fanno i riquadri della pianta
    this.rightPanel.setStrokeStyle();
    if (portrait) this.rate.setOrigin(0, 0).setScale(0.85).setPosition(PAD + 10, topPad + 30); // sotto le truppe, alla riga delle entrate: la riga è stretta
    else this.rate.setOrigin(0, 0.5).setScale(1).setPosition(this.troops.x + this.troops.width * this.troops.scaleX + 8, this.troops.y - 2); // sulla riga di mezzo della barra
    this.food.setPosition(this.troops.x, this.troops.y + 36);
    this.fps?.setPosition(PAD, this.topBottom + 6);
    if (this.pauseFrame?.visible) {
      this.drawPauseFrame();
      this.pauseUi?.setPosition(width / 2, this.topBottom + 18);
    }
    this.aliveKey = ''; // forza il ridisegno dei simboli
    this.drawChat();
    // verticale: le carte si stringono per lasciare posto al tasto della velocità a destra
    const sc = portrait ? this.portraitCardScale() : this.dockGrid().sc, step = CARD_W * sc + 6;
    const cy = height - PAD - STATUS_H - CARD_H * sc, cx0 = PAD;
    const grid = portrait ? null : this.dockGrid();
    this.cards.forEach((c, k) => {
      if (!portrait) { // in basso a sinistra in fila, col numero del tasto (Nico, 4 dicembre 2026: "la fanteria eccetera 1, 2, 3 lì sotto in basso")
        const x = PAD + k * 62, y = height - PAD - STATUS_H - 56;
        c.baseX = x; c.baseY = y;
        c.setVisible(!this.buildPanel && !this.hiddenLocks.has('units')).setScale(56 / CARD_W).setPosition(x, y);
        this.cardKey(k, x + 56 - 2, y - 6);
        return;
      }
      this.cardKeys[k]?.setVisible(false);
      const x = grid ? PAD + DOCK_PAD + (k % grid.cols) * step : cx0 + k * step, y = grid ? grid.uY + DOCK_PAD + 18 + Math.floor(k / grid.cols) * step : cy;
      c.baseY = y;
      c.baseX = x;
      c.setScale(sc).setPosition(x, y);
    });
    // abilità: dopo le carte in orizzontale; in verticale a destra, sopra il tasto RITIRATA
    this.abilityCards.forEach((c, k) => {
      const x = grid ? PAD + DOCK_PAD + k * step : width - PAD - (k + 1) * step + 6;
      c.baseY = grid ? grid.aY + DOCK_PAD + 18 : this.portraitAbilityY();
      c.baseX = x;
      c.setScale(sc).setPosition(x, c.baseY);
    });
    this.layoutBuildRow();
  }

  /** Orizzontale: reparti su due file (colonne quante servono), abilità in una fila sopra; scala per non toccare la scheda al centro. */
  private dockGrid() {
    const { width, height } = view(this), bottom = height - PAD - STATUS_H;
    const cols = Math.max(1, Math.ceil(this.cards.length / 2)), na = this.abilityCards.length;
    const boxW = (n: number, sc: number) => n * (CARD_W * sc + 6) - 6 + 2 * DOCK_PAD;
    const boxH = (rows: number, sc: number) => (rows ? rows * (CARD_H * sc + 6) - 6 + 2 * DOCK_PAD + 22 : 0); // spazio in alto per l'etichetta dentro il riquadro
    const avail = (width - 470) / 2 - PAD - 8; // la scheda della provincia è larga al massimo 470, al centro
    const sc = Phaser.Math.Clamp(avail / Math.max(1, boxW(Math.max(cols, na), 1)), 0.6, 1);
    const uH = boxH(Math.min(2, this.cards.length), sc), uY = bottom - uH, aH = boxH(na ? 1 : 0, sc), aY = uY - ABIL_GAP - aH;
    return { sc, cols, uW: boxW(cols, sc), uY, uH, aW: boxW(na, sc), aY, aH };
  }

  /** Verticale: riga delle abilità, sopra RITIRATA (che sta sulla riga delle leve, sopra le carte). */
  private portraitCardScale(): number {
    const avail = view(this).width - 2 * PAD - 56 - 8; // a destra resta il tasto della velocità
    return Math.min(1, (avail / Math.max(1, this.cards.length) - 6) / CARD_W);
  }

  private portraitCardH(): number {
    return CARD_H * this.portraitCardScale();
  }

  private portraitAbilityY(): number {
    return view(this).height - PAD - STATUS_H - this.portraitCardH() - 8 - 44 - 8 - this.portraitCardH();
  }

  private layoutResources(x: number, y: number, step: number) {
    RESOURCES.forEach((_r, k) => {
      // colonna allineata a sinistra: icona e valore sulla riga, entrate al minuto sotto, dal bordo dell'icona (Nico: era in diagonale)
      const cx = x + k * step;
      this.resIcons[k].setPosition(cx + 8, y);
      this.resTexts[k].setPosition(cx + 20, y);
      this.incTexts[k].setOrigin(0, 0).setPosition(cx, y + 13);
    });
  }

  /** Scritta che sale da un punto della mappa, nitida. */
  floatAt(x: number, y: number, msg: string, color: number, delay = 0) {
    this.mapLabels.float(this.run, x, y, msg, color, delay);
  }

  // avvisi alla Hearts of Iron IV (Nico, 29 novembre 2026: "copia da Hearts of Iron, Call of War"): una fila di riquadri in
  // alto, accanto al tempo, che compaiono solo quando c'è un problema; il numero dice quanti, il tocco porta sul primo.
  private alertRow: Phaser.GameObjects.Container | null = null;
  private alertKey = '';
  private alertAt = { x: 0, y: 0 };
  private alertCycle = 0;

  private drawAlerts() {
    const st = this.run.state, C = BALANCE.unitOps.cut;
    if (st.opts.tutorial) return;
    const mine = st.units.filter((u) => u.owner === ME);
    const cut = mine.filter((u) => (u.cutMs ?? 0) > C.graceMs);
    const hit = st.battles.filter((b) => st.provOwner[b.p] === ME && b.by !== ME);
    const unpaid = RESOURCES.filter((r) => st.unpaid[r]);
    const list: { ic: LineIcon; n: number; color: number; tip: string; go: () => void }[] = [];
    if (cut.length) list.push({ ic: 'unlink', n: cut.length, color: TCOL.alert, tip: 'Cut off from supply: losing health, then they surrender', go: () => this.run.focusUnit(cut[this.alertCycle++ % cut.length].id) });
    if (hit.length) list.push({ ic: 'swords', n: hit.length, color: TCOL.alert, tip: 'Your provinces under assault', go: () => { const b = hit[this.alertCycle++ % hit.length]; this.run.centerOn(st.map.provinces[b.p].anchor); } });
    if (unpaid.length) list.push({ ic: 'coins', n: unpaid.length, color: TCOL.accent, tip: `Upkeep not paid: ${unpaid.map((r) => RESOURCE_INFO[r].name.toLowerCase()).join(', ')}. Units get less supply`, go: () => this.toggleEcon() });
    const key = list.map((a) => `${a.ic}${a.n}`).join('|') + `|${this.alertAt.x},${this.alertAt.y}`;
    if (key === this.alertKey) return;
    this.alertKey = key;
    this.alertRow?.destroy();
    this.alertRow = null;
    if (!list.length) return;
    const S = 40, items: Phaser.GameObjects.GameObject[] = [];
    list.forEach((a, k) => {
      const x = k * (S + 6), g = this.add.graphics();
      const paint = (on: boolean) => g.clear().fillStyle(TCOL.bg, 0.9).fillRect(x, 0, S, S).lineStyle(on ? 2 : 1.5, on ? 0xffffff : a.color, on ? 1 : 0.9).strokeRect(x + 1, 1, S - 2, S - 2);
      paint(false);
      const tip = this.add.text(x, S + 6, a.tip, termStyle(11, TCOL.text)).setBackgroundColor(hex(TCOL.bg)).setPadding(6, 3, 6, 3).setVisible(false);
      items.push(g, lineIcon(this, a.ic, x + S / 2, S / 2, 20, a.color),
        this.add.text(x + S - 3, S - 2, String(a.n), { ...termStyle(11, TCOL.text), fontStyle: '700' }).setOrigin(1, 1),
        this.add.rectangle(x, 0, S, S, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
          .on('pointerover', () => { paint(true); tip.setVisible(true); }).on('pointerout', () => { paint(false); tip.setVisible(false); })
          .on('pointerup', () => a.go()), tip);
    });
    this.alertRow = this.add.container(this.alertAt.x, this.alertAt.y, items).setDepth(30);
  }

  update(_t: number, delta: number) {
    if (this.researchPanel) this.drawResearch(); // tempo e risorse (si ridisegna solo se cambiano)
    const st = this.run.state;
    if (!st) return;
    this.applyLocks(st.locked);
    // multiplayer: la pausa (di chiunque) arriva coi turni: cornice e tasto la seguono. Prima restavano spenti e il tempo
    // sembrava fermo senza motivo (feedback del 15 dicembre 2026)
    if (st.humans.length > 1 && !this.ended && !st.over) {
      if (this.pauseWant === st.paused) this.pauseWant = null;
      if (this.pauseFrame.visible !== st.paused) this.showPause();
    }
    const cam = this.run.cameras?.main;
    for (const c of this.clouds) {
      c.t.tilePositionX += (c.vx * delta) / 1000;
      c.t.tilePositionY += (c.vy * delta) / 1000;
      if (cam) c.t.setTilePosition(c.t.tilePositionX + (cam.scrollX - this.camPrev.x) * cam.zoom * c.par / UI(), c.t.tilePositionY + (cam.scrollY - this.camPrev.y) * cam.zoom * c.par / UI());
    }
    if (cam) this.camPrev = { x: cam.scrollX, y: cam.scrollY };
    this.updateCoords();
    if ((this.incAcc -= delta) <= 0) {
      this.incAcc = 1000;
      const inc = st.incomePerMin(), spoils = st.spoilsPerMin();
      for (const r of RESOURCES) inc[r] += spoils[r]; // più il bottino dell'ultimo minuto: la cifra segue il contatore
      // entrata netta (mantenimento delle pedine compreso): in rosso se si consuma più di quanto si produce
      RESOURCES.forEach((r, k) => this.incTexts[k].setText(Math.abs(inc[r]) >= 0.05 ? `${inc[r] > 0 ? '+' : '−'}${rate(Math.abs(inc[r]))}/min` : '')
        .setColor(hex(inc[r] < 0 ? TCOL.alert : 0x7f888e))); // guadagno in grigio scuro, perdita in rosso
    }
    // cose che cambiano di rado: 4 volte al secondo, non a ogni fotogramma (Nico, 27 novembre 2026: "più fluido e meno
    // pesante"; l'interfaccia prendeva ~3 ms a fotogramma scorrendo pedine e fazioni)
    const slow = (this.slowAcc -= delta) <= 0, quick = (this.quickAcc -= delta) <= 0;
    if (slow) this.slowAcc = 250;
    if (quick) this.quickAcc = 100;
    if (quick) this.drawGroupBar();
    if (slow) this.drawAlerts();
    if (slow) this.refreshBuildRow();
    if (this.linesPanel && slow) this.drawLines();
    if (slow) this.drawObjectives();
    if (slow && this.introQueue.length && !this.introCard && !this.ended) this.unitIntro();
    if (slow) this.missionHints();
    if (slow) this.scriptNext();
    // consiglio generico della fabbrica solo fuori dalla campagna: le missioni hanno i loro (Nico, 1 dicembre 2026: "ti dice
    // open a factory nel primo livello dove non serve")
    // fermo dopo l'inizio: niente terra presa in 30 s di partita, si spiega come si prende
    if (!st.placing && st.gameTimeMs > 30_000 && !this.run.tookLand && !this.provCard) {
      this.onceTip('take-land', 'Take land with your units', 'Tap your unit, then tap a province next to it: the unit marches there and takes it. Or tap a province and press ATTACK WITH NEAREST UNITS.',
        'SELECT MY UNITS', () => this.run.selectAllUnits());
    }
    if (!this.buildHint && !st.opts.tutorial && !st.opts.mission && st.gameTimeMs > 40_000 && !this.tipCard) { // aspetta che l'altro consiglio si chiuda
      this.buildHint = true; // una volta per campagna, se non hai ancora costruito niente
      if (!st.worksStarted && !this.hint.visible && !this.provCard) {
        this.tip('Build a factory', `A factory makes a province produce ×${BALANCE.works.fabbrica.prodMult}. Open BUILD, pick Factory, then click your provinces.`,
          'OPEN BUILD', () => { if (!this.menu) this.toggleBuildMenu(); });
      }
    }
    if (!st.opts.tutorial) {
      // si ridisegna solo quando cambia il secondo (o il colore dell'ultimo minuto)
      const left = Math.max(0, st.timeLeft), warn = this.unlimited ? false : left <= BALANCE.campaign.warnMs, key = `${this.clockText()}|${warn ? 1 : 0}`;
      if (key !== this.clockKey) {
        this.clockKey = key;
        this.medalBtn.setLabel(this.clockText()).setLabelColor(warn ? PALETTE.ko : 0xf2f2f2);
        this.timeText.setText(this.clockText()).setColor(hex(warn ? PALETTE.ko : PALETTE.carta));
      }
    }
    // pannelli aperti: si ricostruiscono solo se cambia quello che mostrano (prima ogni secondo, anche in pausa)
    if (this.medalPanel && (this.medalAcc -= delta) <= 0) { this.medalAcc = 1000; if (this.medalKeyOf() !== this.medalKey) this.openMedal(); }
    this.sampleEcon();
    if (this.econPanel && (this.econAcc -= delta) <= 0) { this.econAcc = 1000; this.drawEcon(); }
    if (this.armyPanel && (this.armyAcc -= delta) <= 0) { this.armyAcc = 1000; this.drawArmy(); }
    if (this.profile && (this.profileAcc -= delta) <= 0) {
      this.profileAcc = 1000;
      if (this.profileKeyOf() !== this.profileKey) this.renderProfile();
    }
    if (this.buildPanel && (this.buildAcc -= delta) <= 0) { // prezzi che salgono e risorse che bastano o no (rosso)
      this.buildAcc = 500;
      if (this.buildKeyOf() !== this.buildKey) this.openBuildPanel();
    }
    if (this.provCard && (this.provCardAcc -= delta) <= 0) { // 2 volte al secondo: vita, cantiere, truppe
      this.provCardAcc = 500;
      // cantiere che avanza, truppe e zaino che cambiano: si ricostruisce solo se cambia qualcosa di mostrato (prestazioni)
      if (this.provCardKey() !== this.provKey) this.renderProvince();
    }
    this.mapLabels.update(this.run);
    const h = this.hint;
    this.hintBox.setVisible(h.visible).setAlpha(h.alpha).setPosition(h.x - h.width / 2, h.y).setSize(h.width, h.height);
    if (!this.ended) this.guide?.update();
    if (!this.ended) this.coach?.update();
    this.fps?.setText(`${Math.round(this.game.loop.actualFps)} fps`);
    // numeri che scorrono verso il valore nuovo, come un contatore (Nico: niente rimbalzo a ogni cambio)
    const roll = (cur: number, to: number) => (Math.abs(to - cur) < 1 ? to : cur + (to - cur) * Math.min(1, delta / 180));
    this.rollTroops = roll(this.rollTroops, Math.floor(st.troops));
    const t = Math.round(this.rollTroops);
    if (t !== this.shownTroops) {
      this.shownTroops = t;
      this.troops.setValue(t, short(t));
      // in verticale sta fisso sotto il numero (spostato a destra finiva sulle entrate del metallo)
      if (!this.portrait) this.rate.setX(this.troops.x + this.troops.width * this.troops.scaleX + 8); // larghezza in scala: senza finiva sul metallo
    }
    this.troops.tick(delta);
    for (const o of this.resTexts) o.tick(delta);
    RESOURCES.forEach((r, k) => {
      this.rollRes[k] = roll(this.rollRes[k] ?? st.backpack[r], st.backpack[r]);
      this.resTexts[k].setValue(Math.round(this.rollRes[k]), short(this.rollRes[k]));
    });
    if (!slow) { this.refreshCards(st, quick); return; }
    this.rate.setText(`+${rate(st.troopsPerSecond)}/s`);
    if (!st.opts.tutorial) {
      const fed = st.backpack.cibo > 0, F = BALANCE.food;
      const up = `+${Math.round((F.fedGrowth - 1) * 100)}%`, down = `−${Math.round((1 - F.hungryGrowth) * 100)}%`;
      // in verticale accanto c'è il tempo della campagna: testo corto
      this.food.setText(this.portrait ? (fed ? `fed ${up}` : `no food ${down}`) : fed ? `fed, growth ${up}` : `no food, growth ${down}`)
        .setColor(hex(fed ? PALETTE.radioattivo : PALETTE.ko));
    }
    // classifica per province: a fine campagna vince chi ne ha di più
    const { pos, gap } = st.rank();
    // posto in classifica per numero di province (a fine campagna vince chi ne ha di più), detto per esteso
    const M = st.opts.mission;
    const lead = M ? M.goal.text.toLowerCase() : st.opts.tutorial ? `goal ${BALANCE.tutorial.goalProvinces}` : pos === 1 ? `1st in the ranking (+${gap})` : `${ord(pos)} in the ranking`;
    this.stats.setText(`${st.player.provinces} ${st.player.provinces === 1 ? 'province' : 'provinces'}\n${lead}`);
    if (M && !st.opts.tutorial) {
      const left = Math.max(0, st.timeLeft);
      this.stormText.setText(M.timeMs ? `${M.goal.kind === 'hold' ? 'help arrives' : 'mission ends'} in ${mmss(left)}` : 'no time limit')
        .setColor(M.timeMs && left <= BALANCE.campaign.warnMs ? hex(PALETTE.ko) : hex(PALETTE.ocra));
    } else if (st.opts.tutorial) {
      this.stormText.setText(`first mission: ${BALANCE.tutorial.goalProvinces} provinces`).setColor(hex(PALETTE.radioattivo));
    } else {
      const left = Math.max(0, st.timeLeft);
      this.stormText.setText(`campaign ends in ${mmss(left)}`)
        .setColor(left <= BALANCE.campaign.warnMs ? hex(PALETTE.ko) : hex(PALETTE.ocra));
    }
    this.seed.setVisible(false); // codice della mappa: tolto (Nico: informazione inutile)

    const key = st.factions.map((f) => +f.alive).join('');
    if (key !== this.aliveKey) {
      this.aliveKey = key;
      const g = this.symbols.clear();
      this.rowIds.forEach((id, k) => { // le milizie non sono nell'elenco
        const f = st.factions[id], info = FACTION_INFO[id];
        const sp = this.symPos[k], up = this.unitPos[k];
        drawSymbol(g, info.symbol, sp.x, sp.y, 6, f.alive ? info.fill : 0x555555, PALETTE.carta);
        const dom = BALANCE.aiUnits.dominant[id] as UnitType | '';
        if (dom && f.alive && up) drawUnitIcon(g, dom, up.x, up.y, 6, PALETTE.ocra);
      });
    }
    this.rowIds.forEach((id, k) => {
      const f = st.factions[id];
      this.rows[k].setText(f.alive ? `${FACTION_INFO[id].short} ${f.provinces}` : `${FACTION_INFO[id].short} ✝`).setAlpha(f.alive ? 1 : 0.4);
    });
    this.refreshCards(st, true);
  }

  private slowAcc = 0;
  private quickAcc = 0;

  /** Carte delle pedine e delle abilità: ricarica, disponibilità, scelta (10 volte al secondo). */
  private refreshCards(st: RunState, now: boolean) {
    if (!now) return;
    const sel = this.run.selectedCard;
    for (const c of this.cards) {
      const cd = Math.max(0, st.cooldowns[ME][c.type] - st.gameTimeMs) / BALANCE.units.cooldownMs;
      const block = st.deployBlock(ME, c.type), rc = st.unitRes(c.type);
      c.refresh(cd, block === null || block === 'cooldown', sel === c.type, st.troops >= st.unitCost(ME, c.type), st.backpack[rc.res] >= rc.n);
    }
    for (const c of this.abilityCards) {
      const A = BALANCE.abilities[c.ability];
      const cd = Math.max(0, st.abilityReadyAt[c.ability] - st.gameTimeMs) / (A.cooldownMs * st.opts.abilityCdMult);
      c.refresh(Math.min(1, cd), this.run.selectedAbility === c.ability);
    }
  }

  /** Provincia tutta tua: stendardo con truppe e bottino. */
  /** Offensiva nemica: preavviso, inizio, esito. */
  onOffensive(faction: number, phase: 'warn' | 'start' | 'end', lost = 0) {
    const who = FACTION_INFO[faction]?.name ?? 'The enemy';
    if (phase === 'warn') this.toast(`${who} is preparing an offensive\nReinforce the border: engineers and troops in reserve`, PALETTE.allerta, 'ui-offensiva');
    else if (phase === 'start') this.banner(`${who.toUpperCase()} OFFENSIVE`, PALETTE.ko, 'They are attacking your border');
    else this.toast(lost ? `Offensive over\nLost ${Math.round((lost / Math.max(1, lost + this.run.state.player.tiles)) * 100)}% of the territory` : 'Offensive repelled', lost > 40 ? PALETTE.ko : PALETTE.ocra, lost ? 'ui-guerra' : 'ui-difesa');
  }

  /** Diplomazia: dichiarazioni, paci, alleanze, rifiuti, doni. */
  onDiplomacy(f: number, what: DiploWhat, byPlayer: boolean, amount = 0) {
    const who = FACTION_INFO[f]?.name ?? 'The enemy';
    if (what === 'war' && !byPlayer) {
      this.banner(`${who.toUpperCase()} DECLARES WAR ON YOU`, PALETTE.ko, 'The borders are no longer safe');
      buzz([40, 30, 40]);
    } else if (what === 'war') this.toast(`War on ${who}`, PALETTE.ko, 'ui-guerra');
    else if (what === 'peace') this.toast(`Peace with ${who}`, PALETTE.ocra, 'ui-pace');
    else if (what === 'alliance') this.banner(`ALLIANCE WITH ${who.toUpperCase()}`, PALETTE.radioattivo, 'You will not attack each other, you share sight');
    else if (what === 'broken') this.toast(`Alliance with ${who} broken`, PALETTE.allerta, 'ui-alleanza');
    else if (what === 'refused') this.toast(`${who} refuses`, PALETTE.ko, 'ui-chiudi');
    else if (what === 'tribute') this.toast(`Tribute from ${who}\n+${amount} resources`, PALETTE.ocra, 'res-metallo');
    else if (what === 'gift') { // quanto è cambiato davvero: in guerra la pace, in pace l'opinione
      const st = this.run.state, op = Math.round(st.opinion[f]);
      this.toast(st.relation[f] === 'guerra' ? `Gift to ${who}\nPeace chance now ${Math.round(st.peaceOdds(f).p * 100)}%` : `Gift to ${who}\nOpinion now ${op > 0 ? '+' : ''}${op}`, PALETTE.radioattivo, 'ui-alleanza');
    }
    if (this.profileF === f) this.renderProfile();
  }

  /** Hai perso province (al massimo un avviso ogni 10 s, col conto). */
  onProvinceLost(by: number, n: number) {
    this.toast(`${FACTION_INFO[by]?.name ?? 'The enemy'} took ${n === 1 ? 'one of your provinces' : `${n} of your provinces`}`, PALETTE.ko, 'ui-province');
  }

  /** Un nemico assalta una tua provincia: c'è tempo per rinforzarsi (truppe in cassa, bunker, pedine). */
  onDefending(by: number) {
    this.toast(`${FACTION_INFO[by]?.name ?? 'The enemy'} is assaulting one of your provinces\nYou have a few seconds: keep troops in reserve`, PALETTE.ko, 'ui-attacco');
  }

  /** La capitale è caduta: i rifornimenti ripartono dalla nuova. */
  onCapital() {
    this.banner('CAPITAL MOVED', PALETTE.allerta, 'Logistics restart from the new capital');
  }

  /** Accerchiamento: una sacca si arrende. */
  onEncircled(by: number, from: number, n: number) {
    if (by === ME) this.banner(`ENCIRCLEMENT: +${n} ${n === 1 ? 'PROVINCE' : 'PROVINCES'}`, PALETTE.radioattivo, 'The pocket surrenders');
    else if (from === ME) this.toast(`Pocket lost\n${n} ${n === 1 ? 'province' : 'provinces'} to ${FACTION_INFO[by]?.name ?? '?'}`, PALETTE.ko, 'ui-province');
  }

  // ---------- scheda di un impero ----------

  /** Insegna di fazione toccata sulla mappa (punti CSS), −1 se nessuna. */
  tagAt(x: number, y: number): number {
    return this.mapLabels.tagAt(x, y);
  }

  showProfile(f: number) {
    if (f <= 0 || !FACTION_INFO[f]) return;
    this.profileF = f;
    this.hideProvince();
    this.renderProfile();
  }

  hideProfile() {
    this.profile?.destroy();
    this.profile = null;
    this.profileF = -1;
  }

  /** Profilo alla HOI4: chi sono, quanto pesano, che rapporti avete e cosa puoi fare (al massimo quattro scelte). */
  private profileKey = '';
  private profileKeyOf(): string {
    const st = this.run.state, f = this.profileF, fac = st.factions[f];
    if (!fac) return '';
    const ratio = st.strengthOf(f) / Math.max(1, st.strengthOf(ME)), force = ratio > 1.25 ? 2 : ratio < 0.8 ? 0 : 1;
    const odds = st.relation[f] === 'guerra' ? st.peaceOdds(f).p : st.allyOdds(f).p; // la probabilità sui tasti si aggiorna
    const gift = Math.floor(Math.max(BALANCE.diplomacy.donateMin, st.troops * BALANCE.diplomacy.donateShare));
    return `${f}|${fac.alive}|${fac.provinces}|${Math.round(fac.troops / 10)}|${force}|${st.relation[f]}|${Math.round(st.opinion[f])}|${gift}|${Math.round(odds * 100)}|${st.lootGift(f)}|${view(this).width}|${view(this).height}`;
  }

  private renderProfile() {
    this.profileKey = this.profileKeyOf();
    const st = this.run.state, f = this.profileF, info = FACTION_INFO[f], fac = st.factions[f];
    this.profile?.destroy();
    this.profile = null;
    if (!info || !fac) return;
    const { width, height } = view(this);
    const W = Math.min(380, width - 2 * PAD);
    let H = 376;
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, W, H, TCOL.bg, 0.97).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6),
      termNotch(this, 0, 0, info.kind === 'bot' ? 'Militia' : 'Empire'),
    ];
    // ritratto del capo (generato con Draw Things): il capo della sua potenza, o il capitano per le milizie
    const PW = 74, PH = 98, TX = 14 + PW + 14;
    items.push(coverImage(this, info.kind === 'bot' || !info.civ ? 'leader-milizia' : `leader-${info.civ}`, 14, 16, PW, PH, 0.25),
      this.add.rectangle(14, 16, PW, PH, 0, 0).setOrigin(0).setStrokeStyle(1, info.fill, 0.9));
    const g = this.add.graphics();
    drawSymbol(g, info.symbol, 14 + PW - 9, 16 + PH - 9, 7, info.fill, PALETTE.carta);
    items.push(g, this.add.text(TX, 14, info.name, termStyle(16, PALETTE.carta)).setWordWrapWidth(W - TX - 40));
    const close = icon(this, 'ui-chiudi', W - 20, 22, 16, TCOL.label).setInteractive({ useHandCursor: true });
    close.on('pointerup', () => this.hideProfile());
    items.push(close);
    const civ = info.civ ? (civText as Record<string, { name: string; regime: string; classe: string }>)[info.civ] : null;
    const kind = info.kind === 'bot' ? 'Provincial militia, defends its area'
      : `Empire, ${civ?.name ?? ''}, ${civ?.regime.toLowerCase() ?? ''}`;
    items.push(this.add.text(TX, 38, kind, termStyle(11, TCOL.label, false)).setWordWrapWidth(W - TX - 14));
    if (civ) items.push(this.add.text(TX, 56, civ.classe, termStyle(11, TCOL.label, false)).setWordWrapWidth(W - TX - 14));
    // peso militare
    const ratio = st.strengthOf(fac.id) / Math.max(1, st.strengthOf(ME)); // riserva, reparti in campo e territorio
    const force = !fac.alive ? 'eliminated' : ratio > 1.25 ? 'stronger than you' : ratio < 0.8 ? 'weaker than you' : 'as strong as you';
    const troops = fac.alive ? `≈${Math.max(10, Math.round(fac.troops / 10) * 10)}` : '0';
    items.push(icon(this, 'ui-province', TX + 7, 92, 14, TCOL.label), this.add.text(TX + 18, 92, `${fac.provinces}`, termStyle(13, PALETTE.carta)).setOrigin(0, 0.5),
      icon(this, 'u-fanteria', TX + 64, 92, 15, TCOL.label), this.add.text(TX + 76, 92, troops, termStyle(13, PALETTE.carta)).setOrigin(0, 0.5),
      this.add.text(TX, 104, force, termStyle(11, ratio > 1.25 && fac.alive ? TCOL.alert : TCOL.label, false)));
    // rapporto e opinione
    const rel = st.relation[f], op = Math.round(st.opinion[f]);
    const relTxt = rel === 'guerra' ? 'At war' : rel === 'alleanza' ? 'Allies' : 'At peace';
    const relCol = rel === 'guerra' ? PALETTE.ko : rel === 'alleanza' ? PALETTE.radioattivo : PALETTE.ocra;
    items.push(icon(this, rel === 'guerra' ? 'ui-guerra' : rel === 'alleanza' ? 'ui-alleanza' : 'ui-pace', 24, 130, 20, relCol),
      this.add.text(40, 130, relTxt, termStyle(15, relCol)).setOrigin(0, 0.5));
    const bx = 130, bw = W - bx - 16, by = 126;
    // a tacche dal centro (Nico, 29 novembre 2026, scheda del reparto in Arsenale): verdi a destra se ti stimano, rosse a sinistra
    const bar = this.add.graphics(), half = Math.max(3, Math.round(bw / 20)), pw = bw / 2 / half, mid = bx + bw / 2;
    const on = op === 0 ? 0 : Math.max(1, Math.round(Math.min(1, Math.abs(op) / 100) * half));
    for (let k = 0; k < half; k++) {
      const r0 = Math.round(mid + k * pw), r1 = Math.round(mid + (k + 1) * pw), l0 = Math.round(mid - (k + 1) * pw), l1 = Math.round(mid - k * pw);
      pipCell(bar, r0 + 1, by, r1 - r0, 8, op > 0 && k < on ? PALETTE.radioattivo : -1);
      pipCell(bar, l0, by, l1 - l0, 8, op < 0 && k < on ? PALETTE.ko : -1);
    }
    bar.lineStyle(1, PALETTE.carta, 0.6).lineBetween(Math.round(mid) + 0.5, by - 3, Math.round(mid) + 0.5, by + 11);
    items.push(bar, this.add.text(bx, by + 12, `opinion ${op > 0 ? '+' : ''}${op}`, termStyle(10, PALETTE.tenue, false)));
    // azioni
    const acts: { label: string; icon: string; color: number; run: () => void }[] = [];
    const D = BALANCE.diplomacy;
    const gift = Math.floor(Math.max(D.donateMin, st.troops * D.donateShare));
    const why = (r: string) => this.toast(r.charAt(0).toUpperCase() + r.slice(1), PALETTE.ko, 'ui-chiudi');
    if (fac.alive) {
      // trattativa (Nico, 29 novembre 2026: "un sistema migliore per contrattare"): la probabilità che accettino sta sul tasto,
      // e si può aggiungere un'offerta di risorse (pagata solo se accettano)
      const pct = (p: number) => `${Math.round(p * 100)}%`, offer = st.lootGift(f);
      const res = (r: unknown) => { if (r === 'cooldown') why('wait before proposing again'); else if (r === 'pack') why(`not enough resources: the offer is ${offer}`); };
      if (rel === 'guerra') {
        acts.push({ label: `Propose peace, ${pct(st.peaceOdds(f).p)}`, icon: 'ui-pace', color: PALETTE.ocra, run: () => res(st.exec({ k: 'peace', f })) });
        acts.push({ label: `Peace + ${offer} res, ${pct(st.peaceOdds(f, true).p)}`, icon: 'st-deposito', color: PALETTE.ocra, run: () => res(st.exec({ k: 'peace', f, pay: true })) });
      } else {
        acts.push({ label: 'Declare war', icon: 'ui-guerra', color: PALETTE.ko, run: () => { if (!st.exec({ k: 'war', f })) why('truce in progress'); } });
      }
      if (rel === 'pace' && info.kind === 'empire') {
        const low = st.opinion[f] < D.allyOpinion;
        const ally = (pay: boolean) => { const r = st.exec({ k: 'alliance', f, pay }); if (r === 'opinion') why(`needs opinion +${D.allyOpinion}: send a gift`); else res(r); };
        acts.push({ label: low ? `Alliance: needs +${D.allyOpinion}` : `Propose alliance, ${pct(st.allyOdds(f).p)}`, icon: 'ui-alleanza', color: PALETTE.radioattivo, run: () => ally(false) });
        if (!low) acts.push({ label: `Alliance + ${offer} res, ${pct(st.allyOdds(f, true).p)}`, icon: 'st-deposito', color: PALETTE.radioattivo, run: () => ally(true) });
      }
      if (rel === 'alleanza') acts.push({ label: 'Break alliance', icon: 'ui-chiudi', color: PALETTE.allerta, run: () => st.exec({ k: 'breakAlliance', f }) });
      acts.push({ label: `Give ${gift} troops`, icon: 'u-fanteria', color: PALETTE.carta, run: () => { if (!st.exec({ k: 'giveTroops', f })) why('not enough troops'); } });
      if (info.kind === 'bot') {
        acts.push({ label: 'Demand tribute', icon: 'ui-trofeo', color: PALETTE.ocra, run: () => {
          if (st.diploBlock(f) === 'cooldown') return why('wait before proposing again');
          st.exec({ k: 'tribute', f });
        } });
      } else {
        acts.push({ label: `Give ${st.lootGift(f)} resources`, icon: 'st-deposito', color: PALETTE.carta, run: () => { if (!st.exec({ k: 'giveLoot', f })) why('pack too empty'); } });
      }
    }
    // perché accetterebbero o no: i motivi che pesano di più, in chiaro sotto l'opinione
    const odds = !fac.alive ? null : rel === 'guerra' ? st.peaceOdds(f) : rel === 'pace' && info.kind === 'empire' ? st.allyOdds(f) : null;
    if (odds) {
      const parts = odds.why.filter(([, v]) => Math.abs(v) >= 0.02).map(([k, v]) => `${k} ${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`);
      items.push(this.add.text(14, 156, parts.length ? `They weigh: ${parts.join(', ')}` : 'They weigh: nothing yet, send a gift or win battles', termStyle(10, TCOL.label, false)).setWordWrapWidth(W - 28));
    }
    const cw = (W - 28 - 8) / 2, ch = 40;
    acts.slice(0, 6).forEach((a, k) => {
      const x = 14 + (k % 2) * (cw + 8), y = 184 + Math.floor(k / 2) * (ch + 8);
      const r = this.add.rectangle(x, y, cw, ch, TCOL.bg).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6).setInteractive({ useHandCursor: true });
      r.on('pointerover', () => r.setFillStyle(TCOL.hover)).on('pointerout', () => r.setFillStyle(TCOL.bg));
      r.on('pointerup', () => { a.run(); buzz(10); sfx('click'); this.renderProfile(); });
      items.push(r, icon(this, a.icon, x + 18, y + ch / 2, 16, a.color), this.add.text(x + 32, y + ch / 2, a.label, termStyle(12, a.color)).setOrigin(0, 0.5));
    });
    // alta quanto i tasti che ha (2, 4 o 6)
    H = 184 + Math.ceil(Math.min(6, acts.length) / 2) * 48 + 44;
    (items[0] as Phaser.GameObjects.Rectangle).setSize(W, H);
    items.push(this.add.text(14, H - 34, 'At peace you do not attack each other. Press and hold a province to open its info.', termStyle(9, PALETTE.tenue, false)).setWordWrapWidth(W - 28));
    this.profile = this.add.container((width - W) / 2, Math.max(PAD, (height - H) / 2), items).setDepth(46);
  }

  onEliminated(faction: number, by: number, loot: Bag) {
    if (faction === ME) return;
    if (by !== ME && FACTION_INFO[faction]?.kind === 'bot') return; // milizie spazzate via altrove: niente avvisi
    const who = FACTION_INFO[faction].name;
    const got = bagTotal(loot);
    const msg = by === ME
      ? `${who} eliminated${got ? `\n+${got} resources from their spoils` : ''}`
      : `${who} wiped out\nBy ${FACTION_INFO[by]?.name ?? 'no one'}`;
    if (by === ME) this.toast(msg, PALETTE.radioattivo, 'ui-trofeo');
    else this.news(msg, PALETTE.ocra); // notizie dal mondo: nella chat
  }

  /** Ultimo minuto di campagna. */
  onTimer() {
    this.toast('Last minute\nWhen time runs out, whoever has the most provinces wins', PALETTE.allerta, 'ui-tempo');
  }

  /** Bigliettino dalla mappa (gruppi, muro, comandi delle pedine). */
  notify(msg: string, color: number) {
    this.toast(msg.charAt(0).toUpperCase() + msg.slice(1), color);
  }

  /** Coalizione degli imperi contro di te: si forma o si scioglie. */
  onCoalition(phase: 'form' | 'end', members: number[]) {
    if (phase === 'form') {
      this.banner('COALITION AGAINST YOU', PALETTE.ko, `${members.map((m) => FACTION_INFO[m]?.name ?? '?').join(', ')} stop fighting each other`);
      buzz([40, 30, 40]);
    } else this.toast('Coalition dissolved\nYour lead has shrunk, the empires are rivals again', PALETTE.ocra, 'ui-alleanza');
  }

  /** Un impero bombarda una tua provincia di confine. */
  onEnemyStrike(by: number) {
    this.toast(`Bombardment from ${FACTION_INFO[by]?.name ?? 'an enemy'} incoming\nMove your units: anti-aircraft stops it`, PALETTE.ko, 'a-bombardamento');
  }

  /** Tasto COSTRUISCI acceso (con l'edificio scelto) o spento. */

  setBuildOn(w: WorkId | null) {
    this.buildBtn.setOn(!!w || !!this.buildPanel); // resta BUILD: l'edificio scelto si vede nel pannello (Nico)
    this.layoutBuildRow();
    // la legenda delle costruzioni sta nel pannello COSTRUISCI (in basso a sinistra), che si ridisegna con la scelta
    if (this.buildPanel) this.openBuildPanel();
    else if (this.run.mapMode !== 'strutture') {
      this.legend?.destroy();
      this.legend = w ? this.worksLegend() : this.run.mapMode === 'terreno' ? this.terrainLegend() : null;
    }
  }

  /** Previsione dell'assalto accanto alla provincia sotto il mouse (punti CSS). */
  showForecast(p: number, x: number, y: number) {
    const st = this.run.state, f = st.forecast(p), o = st.provOwner[p];
    const key = `${p}|${f.cost}|${f.odds}|${Math.round(x)}|${Math.round(y)}`;
    if (key === this.forecastKey) return;
    this.forecastKey = key;
    this.forecast?.destroy();
    const col = { sicura: PALETTE.radioattivo, probabile: PALETTE.radioattivo, incerta: PALETTE.allerta, difficile: PALETTE.ko }[f.odds];
    const head = o === NEUTRAL ? `TAKE: ${f.cost} troops, now` : `ASSAULT: ${f.cost} troops, ${Math.ceil(f.ms / 1000)} s`;
    const odds = !f.can ? `needs ${f.cost + 1} troops (you have ${Math.floor(st.troops)})` : `outcome: ${ODDS[f.odds]}`;
    const t1 = this.add.text(8, 6, head, termStyle(11, TCOL.text)), t2 = this.add.text(8, 22, odds, termStyle(11, col));
    const w = Math.max(t1.width, t2.width) + 16, h = 42;
    const bg = this.add.rectangle(0, 0, w, h, TCOL.bg, 0.94).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6);
    const { width } = view(this);
    this.forecast = this.add.container(Math.min(x + 18, width - w - PAD), y - h - 10, [bg, t1, t2]).setDepth(44);
  }

  hideForecast() {
    if (!this.forecast) return;
    this.forecast.destroy();
    this.forecast = null;
    this.forecastKey = '';
  }

  /** Bigliettini impilati nell'angolo in alto a destra, sotto le potenze (il più nuovo in cima); in verticale al centro. */
  /** Mantenimento: manca una risorsa per le pedine. */
  onUpkeep(res: Resource) {
    this.toast(`Out of ${RESOURCE_INFO[res].name.toLowerCase()}\nUnits that use it are wearing down`, PALETTE.ko, `res-${res}`);
  }

  /** Nome dell'obiettivo come si legge nell'HUD. */
  private objTitle(o: Objective): string {
    const t = o.target;
    switch (o.kind) {
      case 'provinces': return `Hold ${t} provinces`;
      case 'cities': return t === 1 ? 'Take a city' : `Take ${t} cities`;
      case 'capitals': return `Take ${t} national capitals`;
      case 'empireProv': return `Take ${t} provinces from the empires`;
      case 'repelled': return 'Repel an enemy offensive';
      case 'rank': return 'Be 1st in the ranking';
      case 'dominate': return 'DOMINION: twice the provinces of the strongest empire';
      default: return o.kind;
    }
  }

  /**
   * Obiettivi della campagna (Nico, 25 novembre 2026: "inizio più vivo, obiettivi e svolte"): tre alla volta con l'avanzamento e il
   * premio; in cima, dal minuto 6, il dominio che chiude la campagna se tenuto un minuto. Si ridisegna solo quando cambia qualcosa.
   */
  private drawObjectives() {
    const st = this.run.state;
    if (!st || st.opts.tutorial) return;
    const now = st.gameTimeMs, list = st.objectives;
    const M = st.opts.mission;
    const right = (o: Objective) => (M ? this.missionRight(o) : o.decisive ? `${o.progress}/${o.target} s` : `${o.progress}/${o.target}`);
    const sub = (o: Objective) => (M ? (o.star ? (o.failed ? 'bonus missed' : 'bonus objective') : o.failed ? 'not held: take it back' : 'main objective')
      : o.decisive ? (o.holdSince !== undefined ? 'hold it: the campaign ends in victory' : 'ends the campaign in victory')
      : `+${o.troops} troops, +${o.loot} spoils${o.deadline ? `, ${mmss(Math.max(0, o.deadline - now))} left` : ''}`);
    const colOf = (o: Objective) => (o.failed ? TCOL.dim : o.decisive ? PALETTE.allerta : TCOL.text);
    const subCol = (o: Objective) => (o.deadline && o.deadline - now < 30_000 ? TCOL.alert : 0x7f888e);
    // il riquadro si rifà solo se cambiano gli obiettivi o il posto; secondi, numeri e tacche si aggiornano dentro (audit del 10
    // dicembre 2026: ricostruito ogni secondo con una dozzina di scritte nuove, ~4 ms a volta)
    const key = list.map((o) => `${o.id}:${o.failed ? 1 : 0}:${colOf(o)}:${o.text ?? this.objTitle(o)}`).join('|') + `|${this.objPos.x},${this.objPos.y},${this.objPos.w}`;
    if (key === this.objKey && this.objBox) {
      const g = this.objPips!;
      g.clear();
      list.forEach((o, i) => {
        const ref = this.objRefs[i];
        if (!ref) return;
        const col = colOf(o);
        ref.r.setText(right(o));
        ref.sb.setText(sub(o));
        const sc = subCol(o);
        if (sc !== ref.c) { ref.c = sc; ref.sb.setColor(hex(sc)); } // setColor ridisegna la scritta anche se uguale
        pips(g, 10, ref.py, this.objPos.w - 20, 6, o.progress / Math.max(1, o.target), col);
      });
      return;
    }
    this.objKey = key;
    this.objBox?.destroy();
    this.objRefs = [];
    if (!list.length) { this.objBox = null; return; }
    const { x, y, w } = this.objPos, items: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    this.objPips = g;
    items.push(g, this.add.text(10, 7, M ? M.title : 'Objectives', termLabel(11)));
    let yy = 28;
    for (const o of list) {
      const col = colOf(o);
      const r = this.add.text(w - 10, yy, right(o), termStyle(12, col)).setOrigin(1, 0);
      const t = this.add.text(10, yy, o.text ?? this.objTitle(o), termStyle(12, col)).setWordWrapWidth(w - 30 - r.width);
      // missione: obiettivo principale e stelle in più (perse in grigio)
      const sb = this.add.text(10, t.y + t.height + 1, sub(o), termStyle(10, subCol(o), false));
      // avanzamento a tacche, come la scheda del reparto in Arsenale (Nico, 29 novembre 2026)
      const py = sb.y + sb.height + 3;
      pips(g, 10, py, w - 20, 6, o.progress / Math.max(1, o.target), col);
      this.objRefs.push({ r, sb, py, c: subCol(o) });
      items.push(t, r, sb);
      yy = sb.y + sb.height + 14;
    }
    // lo sfondo va sotto le scritte e le barrette
    const bg = this.add.graphics().fillStyle(TCOL.bg, 0.94).fillRect(0, 0, w, yy).lineStyle(1, TCOL.edge, 0.6).strokeRect(0, 0, w, yy);
    items.unshift(bg);
    this.objBox = this.add.container(x, y, items).setDepth(20);
  }
  private objRefs: { r: Phaser.GameObjects.Text; sb: Phaser.GameObjects.Text; py: number; c: number }[] = [];
  private objPips: Phaser.GameObjects.Graphics | null = null;

  /** Missione: il numero a destra dell'obiettivo (tempo che resta, pozzi, perdite). */
  private missionRight(o: Objective): string {
    const st = this.run.state, M = st.opts.mission!;
    if (o.star) return o.kind === 'time' ? mmss(o.progress * 1000) : o.kind === 'keep' ? (o.progress ? 'held' : 'lost') : o.kind === 'losses' ? `${o.progress} of ${o.target}` : `${o.progress}/${o.target}`;
    if (M.goal.kind === 'hold' && M.timeMs) return mmss(Math.max(0, st.timeLeft));
    if (M.goal.kind === 'wells' && o.target !== (M.goal.n ?? 1)) return `${o.progress}/${o.target} s`;
    return `${o.progress}/${o.target}`;
  }

  /** Obiettivo completato, mancato o nuovo (solo la svolta del dominio si annuncia). */
  onObjective(phase: 'new' | 'done' | 'failed', o: Objective) {
    this.objKey = '';
    if (phase === 'done' && !o.decisive) this.toast(`OBJECTIVE COMPLETE\n${this.objTitle(o)}, +${o.troops} troops`, PALETTE.radioattivo, 'ui-trofeo');
    else if (phase === 'failed') this.toast(`Objective missed\n${this.objTitle(o)}`, PALETTE.ko, 'ui-tempo');
    else if (phase === 'new' && o.decisive) this.toast('NEW OBJECTIVE: DOMINION\nTwice the provinces of the strongest empire for a minute: you win now', PALETTE.allerta, 'ui-trofeo');
  }

  // ---------- comunicazioni (Nico: "in una chat che si può aprire e chiudere") ----------
  private chatLog: { at: string; msg: string; color: number }[] = [];
  private chatOpen = false;
  private chatUnread = 0;
  private chatUi: Phaser.GameObjects.Container | null = null;
  private chatRect = { x: 0, y: 0, w: 0, h: 0 };

  /** Messaggio nella chat delle comunicazioni (si legge aprendola; chiusa conta i non letti). */
  private chat(msg: string, color: number) {
    const st = this.run.state;
    this.chatLog.unshift({ at: st ? mmss(st.gameTimeMs) : '', msg, color });
    this.chatLog.length = Math.min(this.chatLog.length, 40);
    if (!this.chatOpen) this.chatUnread++;
    this.drawChat();
  }

  /** Tasto COMMS in alto a destra e, se aperta, la lista dei messaggi (i più nuovi in cima). */
  private chatTop = 0; // orizzontale: dove comincia COMMS, sotto l'ultimo strumento della colonna
  private drawChat() {
    this.chatUi?.destroy();
    const { width } = view(this);
    // orizzontale: stretto, in alto accanto a MAPPA (Nico: "molto più piccolo, sopra, non coperto dalle cose della mappa")
    // (Nico, 28 novembre 2026: "metti ordine") in colonna sotto COSTRUISCI, larga come i tasti; aperta si allarga a sinistra
    const span = width - PAD - this.retreatBtn.x, W = this.portrait ? width - 2 * PAD - (this.pauseBtn.visible ? 64 : 0) - this.medalBtn.width - 8 : Math.max(span, this.chatOpen ? 280 : 150), x0 = this.portrait ? PAD : width - PAD - W, y0 = this.portrait ? this.topBottom + 8 : this.chatTop; // largo come EXTRACT + impostazioni, stessi bordi (Nico)
    const items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(g);
    const label = `COMMS${this.chatUnread ? ` (${this.chatUnread} new)` : ''}`;
    // in verticale alto come il tempo e la pausa accanto (prima 34 contro 44: la riga era storta)
    const HH = this.portrait ? 44 : 34;
    const head = this.add.text(12, HH / 2, label, termStyle(13, this.chatUnread ? TCOL.accent : TCOL.text)).setOrigin(0, 0.5);
    const arrow = this.add.text(W - 12, HH / 2, this.chatOpen ? '▴' : '▾', termStyle(13, TCOL.label)).setOrigin(1, 0.5);
    items.push(head, arrow);
    let h = HH;
    if (this.chatOpen) {
      if (!this.chatLog.length) { items.push(this.add.text(12, h, 'No messages yet', termStyle(11, TCOL.dim))); h += 22; }
      for (const m of this.chatLog.slice(0, 9)) {
        const [title, ...rest] = m.msg.split('\n');
        const t = this.add.text(56, h, title, { ...termStyle(13, m.color === PALETTE.ko ? TCOL.alert : TCOL.text), wordWrap: { width: W - 68 } });
        items.push(this.add.text(12, h + 1, m.at, termStyle(11, TCOL.dim)), t);
        h += t.height + 2;
        if (rest.length) {
          const d = this.add.text(56, h, rest.join(' '), { ...termStyle(11, TCOL.label), wordWrap: { width: W - 68 } });
          items.push(d);
          h += d.height;
        }
        h += 8;
      }
    }
    termBox(g, 0, 0, W, h);
    const hit = this.add.rectangle(0, 0, W, HH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => { this.chatOpen = !this.chatOpen; if (this.chatOpen) this.chatUnread = 0; sfx('click'); this.drawChat(); this.layoutNotes(); });
    items.push(hit);
    this.chatUi = this.add.container(x0, y0, items).setDepth(44);
    this.chatRect = { x: x0, y: y0, w: W, h };
  }

  /** Mondo e notizie: solo nella chat (niente bigliettino). */
  private news(msg: string, color: number) {
    this.chat(msg, color);
  }

  private toast(msg: string, color: number, _ic = '') {
    // tutte le notifiche solo nei COMMS (Nico, 26 novembre 2026: niente bigliettini che escono sulla mappa)
    this.chat(msg, color);
  }

  private layoutNotes() {
    let y = Math.max(this.topBottom + (this.portrait ? 64 : 90), this.chatRect.y + this.chatRect.h + 10); // sotto la chat
    this.notes = this.notes.slice(0, 4); // al massimo quattro alla volta: i più vecchi spariscono
    for (const n of this.notes) {
      if (!n.active) continue;
      this.tweens.add({ targets: n, y, duration: 160 });
      y += n.height + 12;
    }
  }

  /** Campagna senza fine (sandbox senza limite): il tasto del tempo conta quello trascorso. */
  private get unlimited(): boolean {
    return this.run.state.endMs > 24 * 3_600_000;
  }

  private clockText(): string {
    const st = this.run.state;
    return this.unlimited ? mmss(st.gameTimeMs) : mmss(Math.max(0, st.timeLeft));
  }

  /** Nuovo rapporto: non si apre da solo, il tasto RADAR ne conta uno in più. */
  onReport() {
    this.refreshRadar();
  }

  /** Numero dei rapporti da leggere sul tasto RADAR (acceso se ce n'è almeno uno). */
  private refreshRadar() {
    const n = this.run.state.eventInbox.length;
    this.radarBtn.setLabel(n ? `Radar ${n}` : 'Radar').setLabelColor(n ? TCOL.accent : TCOL.dim);
  }

  /** Apre il rapporto più recente; toccando fuori si chiude e resta nel RADAR. */
  private openReport() {
    const st = this.run.state, ev = st.eventInbox[0];
    if (!ev || this.eventCard) return;
    this.eventCard = new EventCard(this, ev, (c) => st.canChoose(c), (side) => {
      const msg = st.exec({ k: 'event', side, i: st.eventInbox.indexOf(ev) });
      analytics.design(['evento', ev.id, side]);
      this.eventCard = null;
      if (typeof msg === 'string' && msg) this.toast(msg, PALETTE.carta);
      this.refreshRadar();
    }, () => { this.eventCard = null; });
  }

  tutorialSignal(kind: GuideSignal) {
    this.guide?.signal(kind);
  }

  /** Città presa: provincia annessa (toast) o capitale caduta (cartello). Le IA si annunciano solo per le capitali. */
  onProvince(by: number, capital: boolean, nation: string, bonus: number) {
    if (by === ME) {
      if (capital) this.banner(`${nation.toUpperCase()} FALLS`, PALETTE.ocra, `Capital taken${bonus ? `, +${bonus} troops` : ''}`);
    }
    // (capitali prese tra imperi IA: niente notizia, con 45 imperi riempivano i COMMS e gli avvisi contro di te sparivano)
  }

  onMilestone(n: number) {
    const names: Record<number, string> = { 8: 'bridgehead', 15: 'regional dominion', 30: 'continental power', 60: 'hegemony', 120: 'the world holds its breath' };
    this.banner(`${n} PROVINCES`, PALETTE.ocra, names[n] ?? '');
  }

  /** Cartello grande e breve al centro: per i momenti epici. */
  /** I cartelli escono uno alla volta: se due arrivano insieme il secondo aspetta il suo turno. */
  private banner(title: string, color: number, sub: string) {
    // niente scritte grandi al centro (Nico: "anche le scritte grandi"): il messaggio va nei COMMS
    this.chat(sub ? `${title}\n${sub.charAt(0).toUpperCase() + sub.slice(1)}` : title, color);
  }

  /** Cartello di fine run, mostrato prima della schermata finale. */
  showEnd(outcome: Outcome, reason?: VictoryReason) {
    this.ended = true;
    this.guide?.destroy();
    this.guide = null;
    const { width, height } = view(this);
    if (outcome === 'victory') {
      // coriandoli di carta e ocra
      const conf = this.add.particles(width / 2, -10, 'dot', {
        x: { min: -width / 2, max: width / 2 }, speedY: { min: 120, max: 260 }, speedX: { min: -60, max: 60 },
        lifespan: 2200, scale: { min: 0.8, max: 1.6 }, tint: [PALETTE.ocra, PALETTE.carta, PALETTE.radioattivo, PALETTE.ruggine],
        quantity: 4, frequency: 30, duration: 900,
      }).setDepth(41);
      this.time.delayedCall(2600, () => conf.destroy());
    }
    const title = {
      victory: reason === 'time' ? 'THE FIELD IS YOURS' : reason === 'tutorial' ? 'FIRST VICTORY!' : reason === 'dominance' ? 'DOMINION!' : 'EMPIRE!',
      retreat: 'RETREAT',
      eliminated: 'ELIMINATED',
      timeout: 'END OF OPERATIONS',
    }[outcome];
    const color = outcome === 'victory' ? PALETTE.radioattivo : outcome === 'retreat' ? PALETTE.ocra : PALETTE.ko;
    const t = this.add.text(width / 2, height / 2, title, termStyle(40, color)).setOrigin(0.5)
      .setScale(1.8).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
  }

  onConquest(loot: number) {
    if (this.hint.visible && !this.run.selectedCard && !this.guide) {
      this.tweens.add({ targets: this.hint, alpha: 0, duration: 300, onComplete: () => this.hint.setVisible(false) });
    }
    void loot; // (niente più rimbalzo dei numeri: scorrono da soli)
  }

  /** true se il punto (schermo) cade su un elemento dell'HUD. */
  /**
   * PAUSA STRATEGICA (alla HOI4): il tempo si ferma ma si comanda lo stesso. Tocchi e trascinamenti sulla mappa
   * preparano il piano (province in coda), pedine, abilità e navi prendono ordini; tutto parte alla ripresa.
   */
  togglePause() {
    if (this.run.state.locked.has('pause')) return; // tutorial: non ancora spiegato
    const st = this.run.state;
    if (this.ended || st.over) return;
    // multiplayer: l'ordine arriva fra due turni, `st.paused` cambia dopo; conta quello che si è chiesto (prima due tocchi
    // di fila mandavano due volte "pausa" e il tempo restava fermo)
    const on = !(this.pauseWant ?? st.paused);
    if (on) this.pausePressed++;
    st.exec({ k: 'pause', on });
    if (st.humans.length > 1) { this.pauseWant = on; return; } // cornice e tasto quando la pausa arriva davvero (update)
    this.showPause();
  }

  /** Multiplayer: pausa chiesta e non ancora arrivata. */
  private pauseWant: boolean | null = null;

  /** Cornice, tasto e cartello della pausa secondo lo stato vero. */
  private showPause() {
    const st = this.run.state;
    this.pauseBtn.setIcon(st.paused ? 'ic-ui-play' : 'ic-ui-pausa').setOn(st.paused);
    this.pauseUi?.destroy();
    this.pauseUi = null;
    this.pauseFrame.setVisible(st.paused);
    if (!st.paused) {
      if (st.plan.length) this.toast(`Plan under way\n${st.plan.length} provinces`, PALETTE.radioattivo, 'ui-play');
      return;
    }
    this.hint.setVisible(false);
    const { width } = view(this);
    const title = this.add.text(0, 0, '❚❚  STRATEGIC PAUSE', termStyle(17, PALETTE.ocra)).setOrigin(0.5, 0);
    const sub = this.add.text(0, 26, 'time is stopped, move your units', termStyle(11, PALETTE.carta, false))
      .setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(Math.min(460, width - 40));
    const w = Math.max(title.width, sub.width) + 28;
    const bg = this.add.rectangle(0, -8, w, sub.y + sub.height + 16, TCOL.bg, 0.94).setOrigin(0.5, 0).setStrokeStyle(1, TCOL.edge, 0.6);
    // verticale: sotto la riga di COMMS, tempo e pausa (prima ci finiva sopra)
    this.pauseUi = this.add.container(this.portrait ? (width - 64) / 2 : width / 2, this.topBottom + (this.portrait ? 64 : 18), [bg, title, sub]).setDepth(40);
    this.tweens.add({ targets: title, alpha: 0.55, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.drawPauseFrame();
  }

  /** Cornice dorata attorno allo schermo: si vede subito che il tempo è fermo. */
  private drawPauseFrame() {
    const { width, height } = view(this);
    const g = this.pauseFrame.clear();
    g.lineStyle(3, PALETTE.ocra, 0.85).strokeRect(1.5, 1.5, width - 3, height - 3); // niente angoli in più (Nico, 6 dicembre 2026)
  }

  /** Selezione alla Call of War: provincia (qualsiasi) o pedina; `open` mostra subito le costruzioni di una tua provincia. */
  showProvince(p: number, open = true) {
    this.provCardP = p;
    this.selUnit = -1;
    this.provOpen = open;
    this.provCardAcc = 500;
    this.renderProvince();
  }

  showUnit(id: number) {
    this.provCardP = -1;
    this.selUnit = id;
    this.provCardAcc = 500;
    this.renderProvince();
  }

  /** Rotella sopra la scheda in basso: scorre la lista delle pedine e non zooma la carta. */
  wheelOnCard(dy: number): boolean {
    if (this.researchPanel) { const p = this.input.activePointer, z = this.cameras.main.zoom; if (this.researchPanel.getBounds().contains(p.x / z, p.y / z)) return true; } // la ricerca scorre da sé
    const c = this.provCard;
    if (!c || !this.input.hitTestPointer(this.input.activePointer).some((o) => c.exists(o))) return false;
    if (this.unitListOpen && this.unitListMax > 0) {
      const t = Phaser.Math.Clamp(this.unitListTop + Math.sign(dy) * 3, 0, this.unitListMax);
      if (t !== this.unitListTop) { this.unitListTop = t; this.renderProvince(); }
    }
    return true;
  }

  /** Chiude la scheda in basso se mostra una pedina (dopo un ordine o una deselezione). */
  hideUnit() {
    if (this.selUnit >= 0) this.hideProvince();
  }

  hideProvince() {
    this.provCard?.destroy();
    this.provCard = null;
    this.provCardP = -1;
    this.selUnit = -1;
    this.setBottomVisible(true);
  }

  /** Con la tabella aperta in fondo (alla Call of War) le carte e le leve si fanno da parte; in verticale anche i tasti. */
  private bottomOff = false; // scheda in basso aperta (in verticale): le file sotto sono nascoste
  private setBottomVisible(on: boolean) {
    // orizzontale: i reparti stanno a sinistra e la scheda al centro, non si coprono (Nico): restano sempre
    if (!this.portrait) return;
    this.bottomOff = !on;
    const list: (Phaser.GameObjects.Components.Visible | null | undefined)[] = [...this.cards, ...this.abilityCards];
    list.push(this.retreatBtn, this.speedBtn, this.seed);
    for (const o of list) o?.setVisible(on);
    // anche costruzioni e tasto delle linee: spuntavano da sotto la scheda (15 dicembre 2026)
    this.linesBtn.setVisible(on && !this.run.state.opts.tutorial);
    this.layoutBuildRow();
  }

  refreshProvince() {
    if (this.provCardP >= 0 || this.selUnit >= 0) this.renderProvince();
  }

  /**
   * Tabella in basso alla Call of War: intestazione (padrone, nazione, terreno), una riga di dati a celle e le azioni.
   * Le tue province aprono anche le sette costruzioni.
   */
  /** Impronta di quello che la scheda in basso mostra: uguale = niente da ridisegnare. */
  /** Vita che sale (1), scende (−1) o ferma (0), confrontata con un secondo e mezzo fa. */
  private hpTrendOf(group: Unit[]): number {
    const hp = group.reduce((n, u) => n + u.hp, 0), now = this.time.now, key = group.map((u) => u.id).join(','), prev = this.hpTrend.get(key);
    let trend = prev?.trend ?? 0;
    if (!prev || now - prev.at > 1500) { trend = prev ? Math.sign(Math.round(hp - prev.hp)) : 0; this.hpTrend.set(key, { hp, at: now, trend }); }
    if (this.hpTrend.size > 50) this.hpTrend.clear();
    return trend;
  }

  /** Velocità vera adesso (secondi per casella: terreno, gruppetto, ammasso, mare) e chi la decide: nel gruppo la più lenta. */
  private speedOf(group: Unit[]): { s: string; by: Unit } {
    const st = this.run.state;
    let by = group[0], ms = 0;
    for (const u of group) { const m = st.stepMs(u); if (m > ms) { ms = m; by = u; } }
    return { s: `${(ms / 1000).toFixed(1)} s/tile`, by };
  }

  private provCardKey(): string {
    const st = this.run.state, p = this.provCardP;
    const { width } = view(this);
    const k: unknown[] = [p, this.selUnit, this.provOpen, width, this.portrait, st.over];
    const unit = this.selUnit >= 0 ? st.units.find((u) => u.id === this.selUnit) : undefined;
    if (unit) {
      const group = unit.owner === ME ? this.run.selectedUnits() : [], sel = this.run.selectedUnits();
      k.push(Math.ceil(unit.hp), Math.round(unit.maxHp), unit.size, unit.stance, unit.front, Math.round(unit.supply * 100), unit.inCombat,
        st.battles.some((b) => b.unit === unit.id), unit.path.length > 0, group.length, group.every((u) => u.stance === 'attacca'),
        Math.ceil(group.reduce((n, u) => n + u.hp, 0)), this.hpTrendOf(sel.length > 1 ? sel : [unit]), // vita del gruppo e freccia della vita
        this.speedOf(sel.length > 1 ? sel : [unit]).s, this.run.activeTool, st.locked.has('orders'), this.run.selectionIsGroup()); // ordini sbloccati dalla missione: i tasti compaiono subito
      // (prima c'era il tempo: la scheda si ricostruiva da zero ogni 1,5 s anche in pausa, e la memoria si riempiva)
    } else if (this.selUnit < 0 && p >= 0) {
      const o = st.provOwner[p], prog = o === ME ? st.workInProgress(p) : null, b = st.battleAt(p);
      const fc = o === NEUTRAL && st.isFrontierProv(p) ? st.forecast(p) : null;
      const cost = o === ME ? 0 : st.provCost(ME, p);
      k.push(o, st.seesProv(p), o > ME ? st.relation[o] : '', st.provDefense(p), st.provPerMin(p).toFixed(1), st.workOf(p),
        prog ? mmss(prog.leftMs) : '', Math.round(st.supply[p] * 100), st.capitalProv[ME], cost, st.troops > cost,
        fc ? `${fc.can}${fc.odds}` : '', b ? `${Math.ceil((b.endMs - st.gameTimeMs) / 1000)}${b.by}${b.troops}` : '', st.isFrontierProv(p), st.atWar(ME, o));
      if (o === ME) for (const w of WORKS) k.push(st.workBlock(p, w), st.workPrice(w, ME, p), ...Object.values(st.workCost(w, p)));
      k.push(st.provLevel[p], Math.ceil((st.upgradeInProgress(p) ?? 0) / 1000));
    }
    return k.join('|');
  }

  private cardTexts: TextT[] = [];
  private renderProvince() {
    keepTexts(this.provCard, this.cardTexts);
    pooledTexts(this, this.cardTexts, () => this.renderProvinceInner());
  }

  private renderProvinceInner() {
    const st = this.run.state, p = this.provCardP;
    this.provKey = this.provCardKey();
    this.provCard?.destroy();
    this.provCard = null;
    if (st.over || (p < 0 && this.selUnit < 0)) return void this.hideProvince();
    const unit = this.selUnit >= 0 ? st.units.find((u) => u.id === this.selUnit) : undefined;
    if (this.selUnit >= 0 && !unit) return void this.hideProvince(); // la pedina non c'è più
    const { width, height } = view(this);
    // larga quanto serve (Nico: occupava troppo): pedina 460 per i cinque comandi, tua provincia 470 (tre risorse)
    const free = this.portrait ? width - 2 * PAD : this.bottomRightX() - 12 - this.bottomLeftX();
    const W = Math.min(unit ? 740 : st.provOwner[p] === ME ? 470 : 460, width - 2 * PAD - (this.portrait ? 0 : 252), Math.max(460, free)); // pedina: larga e bassa
    const own = !unit && st.provOwner[p] === ME;
    const ready = own ? st.workOf(p) : null, prog = own ? st.workInProgress(p) : null;

    // Gerarchia (Nico: "100 cose tutte attaccate, stesso font, stesse grandezze"): titolo 16 bianco → riga grigia 11 di chi/cosa →
    // dati principali grandi (16) → dati secondari (13) → azioni. Etichette sempre 11 grigie, margini a passi di 8.
    const M = 16, inner = W - 2 * M;
    const items: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    let y = 14;
    const title = (text: string, sub: string, icon?: (x: number, y: number) => void, wrap = inner - 40) => {
      const tx = icon ? M + 22 : M;
      icon?.(M + 8, y + 9);
      items.push(this.add.text(tx, y, text, termStyle(18, TCOL.text)).setWordWrapWidth(wrap).setMaxLines(1));
      y += 24;
      items.push(this.add.text(tx, y, sub, termStyle(12, TCOL.label)).setWordWrapWidth(inner - 22).setMaxLines(1));
      y += 22;
    };
    // riga di dati: etichetta piccola sopra, valore sotto (grande per i principali)
    // icona accanto al valore: texture (ico-*) o icona della risorsa
    type Stat = { k: string; v: string; c?: number; icon?: string; res?: Resource };
    const stats = (list: Stat[], big: boolean, oneRow = false) => {
      if (!list.length) return;
      const per = oneRow ? list.length : Math.min(list.length, big ? 3 : inner >= 420 ? 4 : 3), cw = inner / per, rowH = big ? 48 : 42;
      list.forEach((s, i) => {
        const x = M + (i % per) * cw, yy = y + Math.floor(i / per) * rowH;
        const vy = yy + 16, vh = big ? 11 : 9, ix = s.icon || s.res ? 20 : 0;
        if (s.icon) items.push(this.add.image(x, vy + vh, s.icon).setDisplaySize(15, 15).setOrigin(0, 0.5).setTint(TCOL.label));
        if (s.res) items.push(resIcon(this, s.res, x + 8, vy + vh, 16));
        items.push(this.add.text(x, yy, s.k, termStyle(12, TCOL.label)).setWordWrapWidth(cw - 8).setMaxLines(1),
          this.add.text(x + ix, vy, s.v, termStyle(big ? 18 : 14, s.c ?? TCOL.text)).setWordWrapWidth(cw - 8 - ix).setMaxLines(1));
      });
      y += Math.ceil(list.length / per) * rowH;
    };
    const rule = () => { g.lineStyle(1, TCOL.edge, 0.35).lineBetween(M, y + 0.5, W - M, y + 0.5); y += 12; };
    const GAP = 8;

    const sel = unit && unit.owner === ME ? this.run.selectedUnits() : [];
    if (unit) {
      // scheda della pedina bassa e orizzontale alla Call of War (Nico: "copre troppo"): chi è a sinistra, dati in colonne,
      // comandi a icona a destra. Con più pedine scelte, i totali del gruppo
      const group = sel.length > 1 ? sel : [unit], mine = unit.owner === ME, F = FACTION_INFO[unit.owner], info = unitInfo(unit.type);
      const reparti = group.reduce((n, u) => n + u.size, 0), hp = group.reduce((n, u) => n + u.hp, 0), max = group.reduce((n, u) => n + u.maxHp, 0);
      const atk = group.reduce((n, u) => n + BALANCE.units[u.type].attack * u.size, 0), pct = hp / Math.max(1, max);
      const sup = Math.min(...group.map((u) => u.supply));
      const fighting = group.filter((u) => u.inCombat).length, moving = group.filter((u) => u.path.length).length;
      const sieging = group.some((u) => st.battles.some((b) => b.unit === u.id));
      // vita che sale o scende (Nico): confronto con un secondo e mezzo fa
      const trend = this.hpTrendOf(group);
      const arrow = trend > 0 ? ' ▲' : trend < 0 ? ' ▼' : ' ■';
      const name = group.length > 1 ? `Group ×${reparti}` : `${info.name}${unit.size > 1 ? ` ×${unit.size}` : ''}`;
      // velocità sempre in vista (Nico, 26 novembre 2026: "cosa determina la velocità del gruppo, fai vedere sempre la
      // velocità"): un gruppo va al passo della sua pedina più lenta, e lo si scrive
      const spd = this.speedOf(group);
      // la velocità per prima (Nico, 28 novembre 2026: "non mi hai ancora messo la velocità"): in fondo la riga si tagliava
      const subTxt = group.length > 1 ? `speed ${spd.s}, ${group.length} units` : `speed ${spd.s}, ${mine ? 'your unit' : `${F?.name ?? 'enemy'} unit`}`;
      items.push(icon(this, group.length > 1 ? 'ui-gruppo' : `u-${unit.type}`, M + 9, 26, 20, F?.fill ?? TCOL.text),
        this.add.text(M + 24, 11, name, termStyle(17, TCOL.text)).setWordWrapWidth(150).setMaxLines(1));
      const sub = this.add.text(M + 24, 34, subTxt, termStyle(12, TCOL.label)).setWordWrapWidth(150).setMaxLines(1);
      items.push(sub);
      const cols: { k: string; v: string; c?: number }[] = [
        { k: 'health', v: `${Math.ceil(hp)}/${Math.round(max)}${arrow}`, c: pct > 0.5 ? TCOL.ok : pct > 0.25 ? TCOL.accent : TCOL.alert },
        { k: 'attack', v: String(atk) },
        { k: 'supply', v: `${Math.round(sup * 100)}%`, c: sup >= BALANCE.unitOps.healMinSupply ? TCOL.ok : sup >= BALANCE.unitOps.attritionBelow ? TCOL.accent : TCOL.alert },
        { k: 'status', v: fighting ? 'fighting' : sieging ? 'siege' : moving ? 'marching' : 'halted', c: fighting ? TCOL.alert : TCOL.text },
        group.length > 1
          ? { k: 'speed', v: spd.s }
          : { k: 'beats', v: info.beats.map((b) => unitInfo(b).short.toLowerCase()).join(', ') || '—' },
      ];
      // stretta (telefono): i dati vanno sotto il nome, su tutta la larghezza (prima uscivano dalla scheda a destra)
      const narrow = W < 600, cx0 = narrow ? M : M + 184, cw = narrow ? inner / cols.length : 92, cy0 = narrow ? 56 : 12;
      cols.forEach((c, i) => items.push(this.add.text(cx0 + i * cw, cy0, c.k, termStyle(11, TCOL.label)),
        this.add.text(cx0 + i * cw, cy0 + 18, c.v, termStyle(14, c.c ?? TCOL.text)).setWordWrapWidth(cw - 6).setMaxLines(1)));
      if (mine) {
        // comandi d'attacco sopra la scheda, fuori dal testo (Nico, 27 novembre 2026: "spostale sopra la scheda in modo da vedere
        // cosa c'è scritto sotto"); la lista non è più fra loro: si apre con la freccina sul bordo della scheda
        // (Nico, 28 novembre 2026: "rendi più chiaro") tasti con la scritta e la lettera della tastiera, non solo l'icona
        const acts: [string, string, string, 'line' | 'zone' | 'nation' | 'split' | 'merge', LineIcon][] = [['Line', 'G', 'Line (G): drag across the map to draw a front line', 'line', 'frontLine'],
          ['Regions', 'O', 'Regions (O): drag over the provinces to take', 'zone', 'landPlot'], [narrow ? 'Nation' : 'Attack nation', 'N', 'Attack nation (N): click a nation', 'nation', 'crosshair']];
        if (st.locked.has('orders')) acts.length = 0; // tutorial: comandi non ancora spiegati
        // dividere e unire (feedback dei giocatori, 8 dicembre 2026: c'erano solo nell'elenco dei comandi, senza tasto)
        acts.push(['Split', 'X', 'Split (X): a stack in two, or a group of units in two halves', 'split', 'unlink'],
          ['Merge', 'C', 'Merge (C): join the selected units of the same type into one stack', 'merge', 'plus']);
        const S = 32;
        let xr = W, yy = -S - 6;
        [...acts].reverse().forEach(([name, key, label, kind, ico]) => {
          const tName = this.add.text(0, 0, name.toUpperCase(), termStyle(11, TCOL.text)).setLetterSpacing(1.2), tKey = this.add.text(0, 0, TOUCH ? '' : key, termStyle(10, TCOL.label)); // col dito niente lettere dei tasti
          const bw = 30 + tName.width + 10 + (TOUCH ? 0 : tKey.width + 10);
          if (xr - bw < 0) { xr = W; yy -= S + 6; } // scheda stretta: una fila in più sopra
          const x = xr - bw; // da destra, in fila col bordo della scheda
          xr = x - 6;
          const r = this.add.rectangle(x, yy, bw, S, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.9).setInteractive({ useHandCursor: true });
          this.actRects[kind] = r; // la mano della regia indica questo tasto
          tName.setPosition(x + 30, yy + S / 2).setOrigin(0, 0.5);
          tKey.setPosition(x + bw - 9, yy + S / 2).setOrigin(1, 0.5);
          r.on('pointerover', () => { r.setFillStyle(TCOL.hover); sub.setText(label).setColor(hex(TCOL.text)); })
            .on('pointerout', () => { r.setFillStyle(TCOL.bg); sub.setText(subTxt).setColor(hex(TCOL.label)); });
          r.on('pointerup', () => { buzz(10); sfx('click'); this.run.unitAction(kind); });
          // strumento in uso (Nico, 26 novembre 2026: "quando lo selezioni non cambia molto"): tasto pieno e la sua istruzione
          // sotto il nome finché aspetta il clic sulla carta; azzurro come le selezioni sulla carta
          const on = this.run.activeTool === kind;
          if (on) { r.setFillStyle(0x8fd6ff, 1).setStrokeStyle(2, 0xffffff, 1); r.removeAllListeners('pointerout').removeAllListeners('pointerover'); sub.setText(label).setColor(hex(TCOL.text)); tName.setColor(hex(0x0a0d10)); tKey.setColor(hex(0x0a0d10)); }
          items.push(r, lineIcon(this, ico, x + 16, yy + S / 2, 16, on ? 0x0a0d10 : TCOL.text), tName, tKey);
        });
        // + GROUP nella fila dei comandi, a sinistra di LINE (Nico, 6 dicembre 2026: prima stava da solo accanto alla colonna)
        if (!st.locked.has('group')) {
          const tG = this.add.text(0, 0, this.run.selectionIsGroup() ? 'UNGROUP' : '+ GROUP', termStyle(11, TCOL.text)).setLetterSpacing(1.2);
          const bw = tG.width + 20;
          if (xr - bw < 0) { xr = W; yy -= S + 6; } // come gli altri: sulla fila in corso (finiva sopra SPLIT, 15 dicembre 2026)
          const x = xr - bw;
          const r = this.add.rectangle(x, yy, bw, S, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.9).setInteractive({ useHandCursor: true });
          r.on('pointerover', () => r.setFillStyle(TCOL.hover)).on('pointerout', () => r.setFillStyle(TCOL.bg));
          r.on('pointerup', () => { sfx('order'); this.run.makeGroup(); });
          tG.setPosition(x + bw / 2, yy + S / 2).setOrigin(0.5);
          items.push(r, tG);
        }
        // freccina sul bordo alto, a sinistra: apre e chiude la lista delle pedine
        const tw = 44, th = 16, tab = this.add.rectangle(M, -th, tw, th, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6) // a sinistra: a destra ci sono i comandi
          .setInteractive({ useHandCursor: true });
        tab.on('pointerover', () => tab.setFillStyle(TCOL.hover)).on('pointerout', () => tab.setFillStyle(TCOL.bg));
        tab.on('pointerup', () => { buzz(10); sfx('click'); this.unitListOpen = !this.unitListOpen; this.provKey = ''; this.renderProvince(); });
        items.push(tab, lineIcon(this, this.unitListOpen ? 'chevronDown' : 'chevronUp', M + tw / 2, -th / 2, 14, TCOL.text));
      }
      y = narrow ? 100 : 52;
      // elenco delle pedine del gruppo (Nico, 27 novembre 2026: "voglio vedere tutto"): ogni pedina con tutti i suoi dati;
      // una riga si tocca e la carta va sulla pedina. Più righe di quante ne stanno: la rotella scorre la lista
      if (mine && this.unitListOpen) {
        y += 6;
        g.lineStyle(1, TCOL.edge, 0.35).lineBetween(M, y, W - M, y);
        y += 6;
        const nations = new Map(st.map.nations.map((n) => [n.id, n.name]));
        const C = [{ k: 'unit', x: 22 }, { k: 'health', x: 170 }, { k: 'attack', x: 290 }, { k: 'supply', x: 350 }, { k: 'speed', x: 410 }, { k: 'status', x: 490 }, { k: 'where', x: 570 }];
        for (const c of C) items.push(this.add.text(M + c.x, y, c.k, termStyle(10, TCOL.dim)));
        y += 16;
        const all = [...group].sort((a, b) => a.type.localeCompare(b.type) || b.size - a.size || a.id - b.id);
        const RH = 19, fit = Math.max(4, Math.floor(height * 0.45 / RH)); // al massimo metà schermo: la carta resta visibile
        this.unitListTop = Math.max(0, Math.min(this.unitListTop, all.length - fit));
        const rows = all.slice(this.unitListTop, this.unitListTop + fit);
        for (const u of rows) {
          const pu = u.hp / u.maxHp, st2 = u.inCombat ? 'fighting' : st.battles.some((b) => b.unit === u.id) ? 'siege' : u.path.length ? 'marching' : 'halted';
          const prov = st.map.provinces[st.map.tiles[u.tile]?.province ?? -1];
          const dest = u.path.length ? st.map.provinces[st.map.tiles[u.path[u.path.length - 1]]?.province ?? -1] : null;
          const where = `${prov ? nations.get(prov.country) ?? 'sea' : 'sea'}${dest && dest.country !== prov?.country ? ` › ${nations.get(dest.country) ?? 'sea'}` : ''}`;
          const main = u.id === unit.id;
          const hit = this.add.rectangle(M, y - 2, inner, RH, main ? TCOL.hover : TCOL.bg, main ? 1 : 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
          hit.on('pointerover', () => hit.setFillStyle(TCOL.hover, 1)).on('pointerout', () => hit.setFillStyle(main ? TCOL.hover : TCOL.bg, main ? 1 : 0.001));
          hit.on('pointerup', () => { sfx('click'); this.run.focusUnit(u.id); });
          items.push(hit, icon(this, `u-${u.type}`, M + 8, y + 8, 14, TCOL.text),
            this.add.text(M + 22, y, `${unitInfo(u.type).name}${u.size > 1 ? ` ×${u.size}` : ''}`, termStyle(12, TCOL.text)),
            this.add.text(M + 216, y, `${Math.ceil(u.hp)}/${Math.round(u.maxHp)}`, termStyle(12, pu > 0.5 ? TCOL.ok : pu > 0.25 ? TCOL.accent : TCOL.alert)),
            this.add.text(M + 290, y, String(BALANCE.units[u.type].attack * u.size), termStyle(12, TCOL.text)),
            this.add.text(M + 350, y, `${Math.round(u.supply * 100)}%`, termStyle(12, u.supply >= BALANCE.unitOps.healMinSupply ? TCOL.ok : TCOL.accent)),
            this.add.text(M + 410, y, `${(st.stepMs(u) / 1000).toFixed(1)} s/tile`, termStyle(12, TCOL.text)),
            this.add.text(M + 490, y, st2, termStyle(12, u.inCombat ? TCOL.alert : TCOL.label)),
            this.add.text(M + 570, y, where, termStyle(12, TCOL.label)).setWordWrapWidth(inner - 570).setMaxLines(1));
          // barretta della vita
          g.fillStyle(0x000000, 0.6).fillRect(M + 170, y + 6, 40, 4).fillStyle(pu > 0.5 ? TCOL.ok : pu > 0.25 ? TCOL.accent : TCOL.alert, 1).fillRect(M + 170, y + 6, 40 * pu, 4);
          y += RH;
        }
        if (all.length > rows.length) {
          items.push(this.add.text(M + 22, y, `${this.unitListTop + 1}–${this.unitListTop + rows.length} of ${all.length}, scroll for more`, termStyle(11, TCOL.dim)));
          y += 18;
          this.unitListMax = all.length - fit;
        } else this.unitListMax = 0;
      }
    } else {
      const prov = st.map.provinces[p], o = st.provOwner[p], T = BALANCE.terrain[prov.terrain];
      const seen = o === ME || st.seesProv(p);
      const nation = st.map.nations.find((n) => n.id === prov.country)?.name ?? 'No man\'s land';
      const terrainName = { pianura: 'plains', colline: 'hills', montagne: 'mountains', deserto: 'desert' }[prov.terrain];
      const resName = RESOURCE_INFO[T.res].name.toLowerCase();
      const F = o >= 0 ? FACTION_INFO[o] : null;
      const ownerName = !seen && o !== ME ? 'unknown owner' : o === ME ? (st.capitalProv[ME] === p ? 'your capital' : 'your province') : F ? F.name : 'free land';
      const rel = o > ME && seen ? st.relation[o] : null;
      const relTxt = rel ? (rel === 'guerra' ? ', at war' : rel === 'alleanza' ? ', allies' : ', at peace') : '';
      // assalto in corso nella riga sotto il titolo (niente righe in più: la scheda resta bassa)
      const bt = !own ? st.battleAt(p) : null;
      const battleTxt = bt ? `, assault ${Math.max(0, Math.ceil((bt.endMs - st.gameTimeMs) / 1000))} s` : '';
      const dep = st.deposit(p), depTxt = dep ? `, ${RESOURCE_INFO[dep].name.toLowerCase()} deposit` : ''; // province diverse (Nico)
      title(nation, `${terrainName}${st.isCity(p) ? ', city' : ''}${depTxt}, ${ownerName}${relTxt}${battleTxt}`, undefined, o > ME && seen ? inner - 250 : inner - 40); // niente simbolo davanti (Nico): titolo e riga allineati a sinistra
      // scheda della potenza: link piccolo nell'intestazione, accanto alla ✕
      if (o > ME && seen) {
        // scritta chiara e più grande (Nico, 28 novembre 2026: "non ti esce il coso per vedere come siete messi tra di voi")
        const link = this.add.text(W - M - 28, 14, 'RELATIONS ›', termStyle(13, TCOL.text)).setOrigin(1, 0).setInteractive({ useHandCursor: true });
        link.on('pointerover', () => link.setColor(hex(0x8fd6ff))).on('pointerout', () => link.setColor(hex(TCOL.text)));
        link.on('pointerup', () => this.showProfile(o));
        items.push(link);
        // come siete messi, subito accanto (Nico, 28 novembre 2026): rosso guerra, giallo pace, verde alleati
        const [rt, rc] = rel === 'guerra' ? ['AT WAR', 0xe0523f] : rel === 'alleanza' ? ['ALLIES', 0x6fd08a] : ['AT PEACE', 0xe2c35a];
        const right = link.x - link.width - 16, rl = this.add.text(right - 8, 14, rt, termStyle(13, rc)).setOrigin(1, 0);
        const box = this.add.rectangle(right - 8 - rl.width - 22, 12, rl.width + 30, rl.height + 4, rc, 0.16).setOrigin(0).setStrokeStyle(1, rc, 0.7);
        items.push(box, this.add.circle(box.x + 10, 14 + rl.height / 2, 4, rc), rl);
      }
      const work = ready ? WORK_NAME[ready] : prog ? `building ${mmss(prog.leftMs)}` : (() => { const w = st.workOf(p); return w ? WORK_NAME[w] : 'none'; })();
      if (o === ME) {
        // tutte e tre le risorse della provincia (Nico): la prima è quella del terreno
        const bag = st.provBag(p), order = [T.res, ...RESOURCES.filter((r) => r !== T.res)];
        stats([
          ...order.map((r) => ({ k: `${RESOURCE_INFO[r].name.toLowerCase()} /min`, v: bag[r].toFixed(1), res: r })),
          { k: 'supply', v: `${Math.round(st.supply[p] * 100)}%`, icon: 'ico-logistica',
            c: st.supply[p] >= 0.95 ? TCOL.ok : st.supply[p] >= 0.6 ? TCOL.accent : TCOL.alert },
          { k: 'defence', v: String(st.provDefense(p)), icon: 'ico-difesa' },
        ], true);
      } else {
        // una riga sola (Nico: "appiattiscila"); la costruzione solo se c'è
        const w = st.workOf(p);
        stats([
          { k: 'to take it', v: 'units', c: TCOL.text, icon: 'ico-truppe' }, // Nico: la terra si prende solo coi reparti, niente acquisto in truppe
          { k: 'defence', v: seen || o === NEUTRAL ? String(st.provDefense(p)) : '?', icon: 'ico-difesa' },
          { k: `${resName} per min`, v: st.provPerMin(p).toFixed(1), res: T.res },
          ...(w ? [{ k: 'building', v: WORK_NAME[w] }] : []),
        ], true, true);
        // attacco con un tocco (Nico, 7 dicembre 2026, telefono): i tuoi reparti più vicini vanno sulla provincia
        if ((o === NEUTRAL || st.atWar(ME, o)) && st.unitsOf(ME).length) {
          rule();
          const bh = 44, bg = this.add.rectangle(M, y, inner, bh, 0xf2f5f7, 1).setOrigin(0).setInteractive({ useHandCursor: true });
          bg.on('pointerup', () => {
            const n = this.run.attackWithNearest(p);
            if (!n) this.toast('No unit can get there', PALETTE.ko);
            else { sfx('click'); this.hideProvince(); }
          });
          items.push(bg, this.add.text(M + inner / 2, y + bh / 2, 'ATTACK WITH NEAREST UNITS', { ...termStyle(14, 0x0b1622), fontStyle: '700' }).setOrigin(0.5));
          y += bh + 10;
        }
      }
      // tua provincia: si costruisce dal tasto COSTRUISCI in alto (Nico: il tasto qui non serviva più); la costruzione solo se c'è
      if (own) {
        if (ready || prog) {
          rule();
          // icona della costruzione accanto al nome (sulla carta si vede solo toccando la provincia o in COSTRUISCI)
          const wk = ready ?? prog!.work, col = ready ? TCOL.text : TCOL.accent;
          items.push(icon(this, `w-${wk}`, M + 11, y + 8, 18, col));
          const max = ready ? BALANCE.works[ready].maxLevel ?? 1 : 1, upMs = st.upgradeInProgress(p);
          const lvl = max > 1 ? `, level ${st.provLevel[p]}/${max}${upMs !== null ? `, upgrading ${mmss(upMs)}` : ''}` : '';
          const t = this.add.text(M + 30, y, ready ? `${WORK_NAME[ready]}${lvl}, ${workDesc(ready, resName)}` : `${work}, ${WORK_NAME[prog!.work]}`, termStyle(13, col)).setWordWrapWidth(inner - 30);
          items.push(t);
          y += Math.max(t.height, 18) + 8;
        }
      }
    }
    const H = Math.ceil(y + M - GAP);
    // in fondo allo schermo come in Call of War: in orizzontale a sinistra (a destra restano RITIRATA, pausa e velocità)
    // centrata in basso (Nico) nello spazio fra i reparti a sinistra e LINES/EXTRACT a destra: prima copriva LINES
    const lo = this.portrait ? PAD : this.bottomLeftX();
    const hi = this.portrait ? width - PAD : this.bottomRightX() - 12;
    const fits = this.portrait || W <= hi - lo;
    // non ci sta fra reparti, costruzioni e tasti (Nico, 10 dicembre 2026: "va sopra tutto il resto"): sale sopra la fila in basso
    const bottom = fits ? height - PAD - STATUS_H : height - PAD - STATUS_H - 56 - 12;
    const left = fits ? (this.portrait ? (width - W) / 2 : lo + (hi - lo - W) / 2) : Math.min(Math.max(this.colRight + 12, (width - W) / 2), width - PAD - W);
    this.setBottomVisible(false);
    const close = bigX(this.add.text(W - M, 14, '✕', termStyle(16, TCOL.label)).setOrigin(1, 0).setInteractive({ useHandCursor: true }));
    close.on('pointerup', () => this.hideProvince());
    const bgRect = this.add.rectangle(0, 0, W, H, TCOL.bg, 0.96).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.6).setInteractive(); // il tocco non passa alla carta
    this.provCard = this.add.container(left, bottom - H, [bgRect, ...items, g, close]).setDepth(45);
    this.hint.setVisible(false);
  }

  /**
   * Barra dei gruppi (armate alla HOI4): una scheda per gruppo (numero, pedine, cosa fanno), si tocca per selezionarlo
   * (due volte: la carta lo inquadra); + GRUPPO fa un gruppo delle pedine selezionate. Ctrl/Maiusc + numero fa lo stesso.
   */
  private drawGroupBar() {
    if (this.run.state.opts.tutorial) return;
    const list = this.run.groupList(), sel = this.run.selectedCount;
    const key = `${list.map((g) => `${g.n}:${g.count}:${g.state}:${g.selected ? 1 : 0}`).join(',')}|${sel > 0 ? 1 : 0}|${this.econBtn.x}|${this.econBtn.y}`;
    if (key === this.groupBarKey) return;
    this.groupBarKey = key;
    this.groupBar?.destroy();
    const { width } = view(this), portrait = view(this).portrait;
    const x0 = portrait ? PAD : this.econBtn.x + this.econBtn.width + 6, y0 = portrait ? this.topBottom + 8 : this.econBtn.y;
    const H = 44, CW = 70, items: Phaser.GameObjects.GameObject[] = [], g = this.add.graphics();
    items.push(g);
    let x = 0;
    const STATE_COL: Record<string, number> = { offensiva: TCOL.accent, combatte: TCOL.alert, 'in line': TCOL.ok, fronte: TCOL.ok, 'marching': TCOL.text, fermo: TCOL.label };
    for (const gr of list) {
      if (x0 + x + CW > width - PAD - 140) break; // non sopra i tasti a destra
      termBox(g, x, 0, CW, H, 0.92);
      if (gr.selected) g.lineStyle(2, TCOL.text, 1).strokeRect(x + 1, 1, CW - 2, H - 2);
      const hit = this.add.rectangle(x, 0, CW, H, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
      const n = gr.n;
      hit.on('pointerup', () => { sfx('select'); this.run.selectGroup(n); });
      items.push(hit,
        this.add.text(x + 8, 5, ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n], termStyle(16, TCOL.text)),
        this.add.text(x + CW - 7, 7, `×${gr.count}`, termStyle(11, TCOL.label)).setOrigin(1, 0),
        this.add.text(x + 8, H - 6, gr.state, termStyle(11, STATE_COL[gr.state] ?? TCOL.label)).setOrigin(0, 1));
      x += CW + 6;
    }
    // + GRUPPO ora sta nella fila dei comandi sopra la scheda del reparto (Nico, 6 dicembre 2026)
    this.groupBar = this.add.container(x0, y0, items).setDepth(20);
    this.groupBarRect = { x: x0, y: y0, w: x, h: H };
  }

  private toggleLines() {
    if (this.run.state.locked.has('lines')) return; // tutorial: non ancora spiegato
    if (this.linesPanel) { this.closeUnits(); return; }
    this.openUnits('lines');
  }

  /**
   * Pannello LINES sopra il tasto: una riga per linea (colore, reparti, contro chi) con i comandi. Senza linee spiega
   * come farne una. Si ridisegna solo quando le linee cambiano.
   */
  private drawLines() {
    const list = this.run.lineList(), atk = this.run.nationAttacks(), zones = this.run.zoneList(), sel = this.run.selectedCount;
    const key = `${list.map((l) => `${l.n}:${l.count}:${l.vs}`).join(',')}|${atk.map((a) => `${a.f}:${a.count}`).join(',')}|${zones.map((z) => `${z.id}:${z.count}:${z.left}`).join(',')}|${sel > 0 ? 1 : 0}`;
    if (key === this.linesKey && this.linesPanel) return;
    this.linesKey = key;
    this.linesPanel?.destroy();
    // tasti a icona (Nico: "tutti con le icone, spiegare bene cosa sono"): sotto, una riga dice cosa fa quello sotto il mouse
    type Act = 'select' | 'add' | 'attack' | 'redraw' | 'delete' | 'stop';
    const INFO: Record<Act, { ic: LineIcon; t: string }> = {
      select: { ic: 'pointer', t: 'Select: picks the units of this group' },
      add: { ic: 'plus', t: 'Add: puts the selected units on this line' },
      attack: { ic: 'arrow', t: 'Attack: drag an arrow, the whole line advances' },
      redraw: { ic: 'pencil', t: 'Redraw: draw this line again on the border' },
      delete: { ic: 'close', t: 'Remove: deletes the line, units stay where they are' },
      stop: { ic: 'stop', t: 'Stop: the attack ends, units hold where they are' },
    };
    const LINE_ACTS: Act[] = ['select', 'add', 'redraw', 'delete'], ATK_ACTS: Act[] = ['select', 'stop'];
    // nella schermata unica, stessa misura di ARMY ed ECONOMY
    const W = this.SCR_W, RH = 48, M = 18, BW = 36, TOP = 60, H = this.SCR_H;
    const g = this.add.graphics(), items: Phaser.GameObjects.GameObject[] = [];
    const DEF = 'Hover a button to see what it does';
    const info = this.add.text(M, H - 12, DEF, termStyle(11, TCOL.dim)).setOrigin(0, 1);
    items.push(g, info);
    this.screenTab = 'lines';
    this.screenHead(items);
    g.lineStyle(1, TCOL.edge, 0.3).lineBetween(M, 48, W - M, 48);
    if (!list.length && !atk.length && !zones.length) items.push(this.add.text(M, TOP + 4, 'No lines yet. Select units, press G and drag along your border.', termStyle(12, TCOL.dim)));
    const row = (r: number, color: number, title: string, sub: string, acts: Act[], run: (a: Act) => void) => {
      const y = TOP + r * RH;
      g.fillStyle(color, 1).fillRect(M, y + 8, 6, RH - 16);
      items.push(this.add.text(M + 14, y + 8, title, termStyle(14, TCOL.text)),
        this.add.text(M + 14, y + RH - 8, sub, termStyle(11, TCOL.label)).setOrigin(0, 1));
      let x = W - M;
      for (const a of [...acts].reverse()) {
        x -= BW;
        const off = a === 'add' && !sel, col = off ? TCOL.dim : a === 'delete' || a === 'stop' ? TCOL.alert : TCOL.text;
        termBox(g, x, y + 6, BW, RH - 12, 0.92);
        items.push(lineIcon(this, INFO[a].ic, x + BW / 2, y + RH / 2, 15, col));
        const hit = this.add.rectangle(x, y + 6, BW, RH - 12, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: !off });
        hit.on('pointerover', () => info.setText(INFO[a].t).setColor(hex(TCOL.text))).on('pointerout', () => info.setText(DEF).setColor(hex(TCOL.dim)));
        hit.on('pointerup', () => { sfx('select'); run(a); this.linesKey = ''; });
        items.push(hit);
        x -= 4;
      }
    };
    list.forEach((l, r) => row(r, l.color, `LINE ${l.n} ×${l.count}`, l.vs ? `vs ${l.vs}` : '', LINE_ACTS, (a) => this.run.lineAction(l.n, a as 'select' | 'add' | 'attack' | 'redraw' | 'delete')));
    atk.forEach((o, k) => row(list.length + k, o.color, `ATTACK ${o.name.toUpperCase()} ×${o.count}`, 'until the nation falls', ATK_ACTS, (a) => this.run.attackAction(o.f, a === 'stop' ? 'stop' : 'select')));
    // regioni scelte (Nico, 27 novembre 2026: "deve essere nelle linee, ci deve essere un gruppo")
    zones.forEach((z, k) => row(list.length + atk.length + k, z.color, `REGIONS ×${z.count}`, `${z.left} provinces left`, ATK_ACTS, (a) => this.run.zoneAction(z.id, a === 'stop' ? 'stop' : 'select')));
    this.linesPanel = this.screenPlace(items);
  }

  private hiddenLocks = new Set<string>();

  /** Tutorial della campagna: i pezzi non ancora spiegati restano nascosti; quando la regia li sblocca ricompaiono. */
  private applyLocks(locked: Set<string>) {
    if (!locked.size && !this.hiddenLocks.size) return;
    const parts: Record<string, (Phaser.GameObjects.Components.Visible | undefined)[]> = {
      // in orizzontale LINES e la scritta UNITS non hanno posto (stanno nella schermata ARMY): sbloccate ricomparivano in alto a
      // sinistra, nella loro posizione di partenza (Nico, 6 dicembre 2026: "tasti che appaiono a caso")
      economy: [this.econBtn], build: [this.buildBtn], lines: this.portrait ? [this.linesBtn] : [], extract: [this.retreatBtn], pause: [this.pauseBtn],
      speed: [this.speedBtn], map: [this.mapBtn], units: [...this.cards, ...(this.portrait ? [] : this.cardKeys)],
    };
    let changed = false;
    for (const [k, objs] of Object.entries(parts)) {
      if (locked.has(k)) { if (!this.hiddenLocks.has(k)) changed = true; objs.forEach((o) => o?.setVisible(false)); this.hiddenLocks.add(k); }
      else if (this.hiddenLocks.delete(k)) { changed = true; objs.forEach((o) => o?.setVisible(true)); }
    }
    // in verticale la colonna dei tasti e la riga di COMMS si ricompongono senza buchi
    if (changed && this.portrait) this.layout();
  }

  private swallowUntil = 0; // appena chiusa una scheda del generale: il clic resta all'interfaccia

  hitUi(x: number, y: number, layoutOnly = false): boolean {
    if (!layoutOnly && (this.ended || this.eventCard || this.time.now < this.swallowUntil)) return true;
    if (layoutOnly && y > this.hint.y - 4 && y < this.hint.y + 60 && Math.abs(x - this.hint.x) < 200) return true; // etichetta della guida
    const inRect = (r: Phaser.GameObjects.Rectangle | undefined, ox = 0, oy = 0) => {
      if (!r) return false; // pannello vuoto: prima ogni clic andava in errore (Sentry, 7 dicembre 2026)
      const rx = ox + r.x - r.width * r.originX, ry = oy + r.y - r.height * r.originY;
      return x >= rx && x <= rx + r.width && y >= ry && y <= ry + r.height;
    };
    // il pannello degli imperi è nascosto ma resta grande: contava lo stesso e sul telefono una fetta di carta non prendeva i
    // tocchi (15 dicembre 2026)
    if (inRect(this.leftPanel) || (this.rightPanel.visible && inRect(this.rightPanel))) return true;
    if (this.tipCard?.getBounds().contains(x, y)) return true; // suggerimento
    if (this.advisorCard) return true; // il generale: a tempo fermo, finché non chiudi
    const cr = this.chatRect;
    if (cr.w && x >= cr.x && x <= cr.x + cr.w && y >= cr.y && y <= cr.y + cr.h) return true; // chat delle comunicazioni
    const gb = this.groupBarRect;
    if (this.groupBar && x >= gb.x && x <= gb.x + gb.w && y >= gb.y && y <= gb.y + gb.h) return true; // barra dei gruppi
    if (this.linesPanel && inRect(this.linesPanel.list[0] as Phaser.GameObjects.Rectangle, this.linesPanel.x, this.linesPanel.y)) return true;
    if (this.buildPanel && inRect(this.buildPanel.list[0] as Phaser.GameObjects.Rectangle, this.buildPanel.x, this.buildPanel.y)) return true;
    if (this.econPanel && inRect(this.econPanel.list[0] as Phaser.GameObjects.Rectangle, this.econPanel.x, this.econPanel.y)) return true;
    if (this.armyPanel && inRect(this.armyPanel.list[0] as Phaser.GameObjects.Rectangle, this.armyPanel.x, this.armyPanel.y)) return true;
    if (this.pauseUi && inRect(this.pauseUi.list[0] as Phaser.GameObjects.Rectangle, this.pauseUi.x, this.pauseUi.y)) return true;
    if (this.provCard && inRect(this.provCard.list[0] as Phaser.GameObjects.Rectangle, this.provCard.x, this.provCard.y)) return true;
    if (this.profile && inRect(this.profile.list[0] as Phaser.GameObjects.Rectangle, this.profile.x, this.profile.y)) return true;
    if (this.help && inRect(this.help.list[0] as Phaser.GameObjects.Rectangle, this.help.x, this.help.y)) return true;
    for (const b of this.buildRow) if (b.c.visible && inRect(b.frame, b.c.x, b.c.y)) return true;
    if (this.menu && inRect(this.menu.list[0] as Phaser.GameObjects.Rectangle, this.menu.x, this.menu.y)) return true;
    if (this.medalPanel && inRect(this.medalPanel.list[0] as Phaser.GameObjects.Rectangle, this.medalPanel.x, this.medalPanel.y)) return true;
    if (this.audioPanel && inRect(this.audioPanel.list[0] as Phaser.GameObjects.Rectangle, this.audioPanel.x, this.audioPanel.y)) return true;
    if (this.researchPanel) { const b = this.researchPanel.getBounds(); if (b.contains(x, y)) return true; }
    const btns = [this.speedBtn, this.pauseBtn, this.retreatBtn, this.mapBtn, this.buildBtn, this.researchBtn, ...this.zoomBtns, this.medalBtn, this.audioBtn, this.radarBtn, this.econBtn, this.profileBtn, this.settingsBtn, this.helpBtn, ...this.cards, ...this.abilityCards].filter((b) => b !== null);
    return btns.some((b) => b.visible && b.contains(x, y));
  }
}
