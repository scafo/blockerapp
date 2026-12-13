import { openAudioPanel } from '../ui/audioPanel';
import { REGIONS, type MapId } from '../map/region';
import { music } from '../audio/music';
import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { PALETTE, hex } from '../config/palette';
import buildingText from '../data/buildings.json';
import {
  BUILDINGS, EXPEDITIONS, activeCiv, buildBlock, canAfford, civChoice, collectExpedition, expeditionCost, unlockedUnits,
  enableTestMode, expeditionTimeSec, sandboxOptions, SANDBOX_DOCTRINES, SANDBOX_LEVELS, type SandboxConfig, type SandboxDoctrine, fmtTime, nextLevel, playerPower, settle, startBuild, startExpedition, stashCap,
  SUPPLIES, buySupply, rush, rushable, rushCost, trade, missionLoad,
} from '../game/camp';
import { CHAPTERS, MISSIONS, missionOpen, nextMission, type MissionDef } from '../game/mission';
import shopText from '../data/shop.json';
import storeJson from '../data/store.json';
// estetica oggi vuota: il tipo delle carte resta quello di prima (un elenco vuoto nel JSON diventa never[])
type Cosmetic = { id: string; title: string; image: string; line: string; price: string };
const storeText = storeJson as Omit<typeof storeJson, 'cosmetics'> & { cosmetics: Cosmetic[] };
import { CIV_IDS, civInfo, civUnlocked } from '../game/civs';
import { CIV_STYLE } from '../game/factions';
import { settleResearch, techInfo } from '../game/tech';
import { mapSkinId, setMapSkin, type MapSkinId } from '../render/mapTheme';
import { RegistryRadar, type RadarEntry } from '../render/registryRadar';
import { ArchiveMap } from '../render/archiveMap';
import { unitInfo } from '../game/units';
import type { CivId, UnitType } from '../config/balance';
import { RESOURCES, RESOURCE_INFO, type Bag } from '../game/resources';
import type { Resource } from '../config/balance';
import { randomSeed } from '../map/rng';
import { loadProfile, resetProfile, saveProfile, type BuildingId, type ExpeditionKind, type Profile } from '../save/storage';
import { analytics } from '../analytics/analytics';
import { askName } from '../ui/nameInput';
import { askField } from '../ui/askField';
import { LUME_PACKS, PREMIUM, rushLume, type PackId, type RushKind } from '../config/premium';
import { Capacitor } from '@capacitor/core';
import { applyGrant, buyPack, confirmClaimed, fetchWallet, gemsOn, oauthProviders, premiumOn, sendCode, signInWith, signOut, signedEmail, spend, verifyCode, type SpendReq } from '../online/premium';
import { recoverStake, sandboxOptions as sandboxOpts, scenarioOptions, type RunOptions as RunOptionsMP } from '../game/camp';
import { SCENARIOS, scenarioById, scenarioCounts } from '../game/scenarios';
import { loadWorld, preloadWorld } from '../map/worldAsset';
import { netOnline, openRoom, type Member, type NetMsg, type Transport } from '../net/transport';
import { Button } from '../ui/Button';
import { buzz } from '../ui/haptics';
import { TOUCH, safeInsets, uiCamera, view } from '../ui/screen';
import { cloudSignedOut, cloudSync } from '../online/cloudSave';
import { acceptFriend, createClan, setClanEmblem, dropInvite, isOnline, joinClan, leaveClan, loadChat, loadClans, loadFriends, loadMembers, removeFriend, requestFriend, searchPlayers, sendChat, sendInvite, startSocial, tagged, watchChat, watchInvites, type ClanRow, type Friends, type Message, type PlayerRow } from '../online/social';
import { isStoreApp } from '../platform';
import { LAZY_PHONE, civImage, coverImage, ensureImages, fade, preloadImages } from '../ui/images';
import { OPS, body, caps, glass, heading, icon, keyCap, label, panel, pips, resIcon, resPhoto, rule, tech, value } from '../ui/ops';
import { NAV_H, NavBar, type NavTab } from '../ui/navBar';
import { lineIcon, type LineIcon } from '../ui/lineIcons';
import { type RoomId, type RoomState } from '../ui/roomArt';
import { inAppBrowser } from '../ui/phoneGate';

const PAD = 12;
const ROOM_CODE = 8; // lettere del codice di una stanza multiplayer
// Partita Rapida: mondo, 20 minuti, facile, reparti base (stesse regole per tutti nella stanza pubblica)
const QUICK_SANDBOX: SandboxConfig = { troops: 500, resources: 200, front: 0, minutes: 20, civ: 'republica', units: ['fanteria', 'ricognitori', 'artiglieria'], level: 0, speed: 1, doctrine: 'none', map: 'world' };
/** Sede di un clan sulla carta del mondo della Sala Radar (Nico, 9 dicembre 2026: "in clans fai una mappa del mondo"): una
 *  città vera, scelta dal suo id (solo per disegnarlo). */
const CLAN_CITIES: [number, number][] = [[-74, 40.7], [-118.2, 34], [-87.6, 41.9], [-79.4, 43.7], [-99.1, 19.4], [-46.6, -23.5], [-58.4, -34.6],
  [-77, -12], [-74.1, 4.7], [-0.13, 51.5], [2.35, 48.86], [13.4, 52.5], [12.5, 41.9], [-3.7, 40.4], [21, 52.23], [18.07, 59.33], [37.6, 55.75],
  [28.98, 41.01], [31.2, 30], [3.4, 6.5], [36.8, -1.3], [28, -26.2], [18.4, -33.9], [55.3, 25.2], [51.4, 35.7], [72.9, 19.1], [77.2, 28.6],
  [90.4, 23.8], [100.5, 13.75], [106.8, -6.2], [103.8, 1.35], [116.4, 39.9], [121.5, 31.2], [127, 37.5], [139.7, 35.7], [151.2, -33.9],
  [144.9, -37.8], [174.8, -36.8], [-123.1, 49.3], [-149.9, 61.2], [-70.6, -33.4], [44.5, 40.2], [69.2, 41.3], [-43.2, -22.9], [-96.8, 32.8]];
/** Città dei clan in ordine di classifica: ognuno parte dalla città del suo id e, se è presa, troppo vicina a un'altra o sotto le
 *  colonne della pagina (`ok`), prende la prossima. */
function clanSpots(ids: string[], ok: (lon: number, lat: number) => boolean): { lon: number; lat: number }[] {
  const used = new Set<number>(), N = CLAN_CITIES.length, free = (j: number) => !used.has(j) && ok(...CLAN_CITIES[j]);
  return ids.map((id) => {
    let h = 0;
    for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) | 0;
    // libera, visibile e lontana almeno 22 gradi dalle sedi già prese (le scritte non si coprono); se non ce n'è, solo libera
    const far = (j: number) => [...used].every((u) => Math.hypot(CLAN_CITIES[u][0] - CLAN_CITIES[j][0], CLAN_CITIES[u][1] - CLAN_CITIES[j][1]) >= 22);
    let k = Math.abs(h) % N;
    for (let n = 0; n < N && !(free(k) && far(k)); n++) k = (k + 1) % N;
    for (let n = 0; n < N && !free(k); n++) k = (k + 1) % N;
    for (let n = 0; n < N && used.has(k); n++) k = (k + 1) % N;
    used.add(k);
    const [lon, lat] = CLAN_CITIES[k];
    return { lon, lat };
  });
}
/** 8 lettere casuali vere (audit 1 dicembre 2026: con 5 un estraneo poteva indovinare la stanza ed entrare). */
function newRoomCode(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ', rnd = crypto.getRandomValues(new Uint32Array(ROOM_CODE));
  let code = '';
  for (const n of rnd) code += abc[n % abc.length];
  return code;
}
const IN = 20; // margine interno dei pannelli delle pagine
// margine sotto le pagine (Nico, 4 dicembre 2026: "tocca quasi sotto per nessun motivo, tipo nel market"): prima PAD, 12
const PAGE_BM = 28;
const PAGE_HEAD = 80; // testata delle pagine sotto la barra fissa (← Base e titolo); prima 112 (Nico, 4 dicembre 2026: "la barra di sopra occupa veramente tanto spazio")
/** Testo lungo: rimpicciolito per stare nella larghezza (mai tagliato). */
const fit = <T extends Phaser.GameObjects.Text>(t: T, w: number): T => t.setScale(Math.min(1, w / Math.max(1, t.width)));
// pianta della base (riferimento di Nico: planimetria tecnica su ardesia)
// risorse mostrate l'ultima volta che la base era aperta: al rientro da una campagna i numeri scorrono fino ai nuovi
let shownStash: number[] | null = null;
const maxLvl = (id: BuildingId) => BALANCE.camp.buildings[id].length;
const INK = PALETTE.carta; // testi chiari sul fondo scuro

// 'gioca' = la partita (fronte e GIOCA), 'profilo' = comandante, potenza e registro, 'test' = modalità test
/** Dati d'ingresso: pagina da aprire subito (dalla schermata d'entrata). */
export interface CampData {
  open?: 'gioca' | 'estrazione' | 'ricerca' | 'arsenale' | 'mercato' | 'profilo' | 'sandbox' | 'multi' | 'social' | 'clans' | 'comando';
  // finestra ridimensionata: si riapre la stessa pagina (e l'albero se era aperto) invece di tornare alla base (Nico, 2 dicembre
  // 2026: "il layout si deve adattare se muovo o ridimensiono la pagina")
  keep?: string; tree?: 'ricerca' | 'arsenale';
  /** codice di una stanza dal link d'invito: si entra subito */
  room?: string;
}

type Spot = BuildingId | 'spedizione' | 'gioca' | 'test' | 'mercato' | 'profilo' | 'sandbox' | 'multi';
type MapSpot = BuildingId | 'spedizione'; // le stanze della base
// base in sezione: il Comando grande, le altre stanze accanto
// (Mercato, Alloggi e Archivio tolti dalla griglia: niente livelli, le loro funzioni stanno nelle sezioni. Nico, 23 novembre 2026)
// (poi anche Arsenale e Deposito: l'Arsenale sta nella sua sezione, il Deposito nel Mercato. Nico, 23 novembre 2026)
const SIDE_ROOMS: MapSpot[] = ['radar']; // Laboratorio in Ricerca, Arsenale nell'Arsenale, Deposito ed Estrazione nel Mercato
// icona di ogni pagina (generate con Draw Things)
const STATION_ICON: Record<Spot, string> = {
  comando: 'st-comando', laboratorio: 'st-laboratorio', radar: 'st-radar', arsenale: 'st-arsenale', deposito: 'st-deposito',
  spedizione: 'st-estrazione', mercato: 'st-mercato', gioca: 'st-operazioni', profilo: 'ui-info', test: 'ui-info', sandbox: 'st-operazioni', multi: 'st-operazioni',
};
// nome sulla targa della stanza nella base (le pagine usano il nome intero)
const CELL: Record<MapSpot, string> = {
  comando: 'Command Center', laboratorio: 'Laboratory', radar: 'Radar Room', arsenale: 'Arsenal', deposito: 'Depot',
  spedizione: 'Extraction',
};
// foto di ogni stanza (generate in locale con Draw Things): nella base e come fondo della sua pagina
const ROOM_IMG: Record<Spot, string> = {
  comando: 'room-comando', laboratorio: 'room-laboratorio', radar: 'room-radar', arsenale: 'room-arsenale', deposito: 'room-deposito',
  spedizione: 'bg-estrazione', mercato: 'room-mercato', gioca: 'room-fronte', profilo: 'room-comando', test: 'room-comando', sandbox: 'room-fronte', multi: 'room-fronte',
};
// foto di giorno (Gemini, 29 novembre 2026: "non sempre tempesta e cupe"): fondo delle pagine e stanza grande della base;
// le carte della base restano di notte
const DAY_IMG: Partial<Record<Spot, string>> = {
  comando: 'room-comando-day', radar: 'room-radar-day', laboratorio: 'room-lab-day', arsenale: 'room-arsenale-day', mercato: 'room-mercato-day',
  sandbox: 'card-sandbox', multi: 'card-multi',
};
// icona dei titoletti nelle pagine di gioco (Sandbox, Multiplayer)
const SECTION_ICON: Record<string, LineIcon> = { 'Starting troops': 'user', 'Starting resources (each)': 'coins', 'Map': 'map', 'Difficulty': 'crosshair', 'Duration': 'clock', 'Power': 'flag', 'Troop level': 'chart', 'Doctrine': 'spline', 'Game speed': 'arrow', 'AI empires': 'waypoints', 'Militias': 'swords', 'AI difficulty': 'crosshair' };
const KIND_NAME: Record<MissionDef['kind'], string> = { conquista: 'Conquest', difesa: 'Defence', sfondamento: 'Breakthrough', sacca: 'Encirclement', raid: 'Raid', frammento: 'Fragment', assedio: 'Siege' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
/** Testo di un livello → [nome, effetto]: "Rapporti dal campo: eventi…" → ["Rapporti dal campo", "eventi…"]. */
const levelParts = (txt: string): [string, string] => {
  const t = txt.replace(/^Armamenti: /, ''), c = t.indexOf(':'), d = t.indexOf(', ');
  if (c > 0) return [t.slice(0, c), t.slice(c + 1).trim()];
  if (d > 0) return [t.slice(0, d), t.slice(d + 2)];
  return [t, ''];
};
// pagine delle stanze: titolo e pianta da disegnare
const PAGE: Record<Spot, { name: string; room: RoomId | null }> = {
  comando: { name: 'Command Center', room: 'comando' },
  laboratorio: { name: 'Laboratory', room: 'laboratorio' },
  radar: { name: 'Radar Room', room: 'radar' },
  arsenale: { name: 'Arsenal', room: 'arsenale' },
  deposito: { name: 'Depot', room: 'deposito' },
  spedizione: { name: 'Extraction Teams', room: 'spedizione' },
  mercato: { name: 'Market', room: 'mercato' },
  gioca: { name: '', room: 'fronte' }, // la partita: niente titolo, il fronte è il titolo
  profilo: { name: '', room: 'comando' }, // il Profilo ha la sua testata
  test: { name: 'Test mode', room: null },
  sandbox: { name: 'Sandbox', room: 'fronte' },
  multi: { name: 'Multiplayer', room: 'fronte' },
};

/** Accampamento (home): piccolo all'inizio, cresce con edifici, tende e spedizioni. */
/** Chiave dell'offerta del giorno nel profilo: lo stesso giorno UTC del server (api/spend.ts). */
const offerKey = (id: string) => `offer:${id}:${new Date().toISOString().slice(0, 10)}`;

export class CampScene extends Phaser.Scene {
  profile!: Profile; // condiviso con l'albero della ricerca (TreeScene)
  private clock: Phaser.GameObjects.Text | null = null;
  private portrait = false;
  private safe = { top: 0, right: 0, bottom: 0, left: 0 }; // notch e barra dei gesti (punti)
  private spots = new Map<Spot, { x: number; y: number; g: Phaser.GameObjects.Graphics; deco: Phaser.GameObjects.GameObject[]; label: Phaser.GameObjects.Text; w: number; h: number; left: number; top: number; img?: Phaser.GameObjects.Image }>();
  private stashTexts: Phaser.GameObjects.Text[] = [];
  private stashBars: Phaser.GameObjects.Rectangle[] = [];
  private counting: boolean[] = [];
  private stashBarW = 0;
  private capText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private timerTexts = new Map<Spot, Phaser.GameObjects.Text>();
  private panel: Phaser.GameObjects.Container | null = null;
  private page: Phaser.GameObjects.Container | null = null; // pagina a tutto schermo della stanza (testata e pianta)
  // Sala Radar: Amici = i riquadri 3D con le foto che scorrono, uno per amico; Clan = la carta d'Europa in 3D con un punto per
  // clan (si liberano uscendo: hanno il loro contesto WebGL). `hot` = la voce sotto il mouse, `focus` = la riga indicata nella lista
  private radar: { view: RegistryRadar | ArchiveMap; tex: Phaser.Textures.CanvasTexture; x: number; y: number; w: number; h: number; cap: Phaser.GameObjects.Text;
    shown: RadarEntry | null; hot: () => RadarEntry | null; focus: (id: string | null) => void } | null = null;
  private sandbox: SandboxConfig = { troops: 500, resources: 200, front: 0, minutes: 30, civ: 'republica', units: ['fanteria', 'ricognitori', 'artiglieria'], level: 0, speed: 1, doctrine: 'none', map: 'world' }; // scelte della sandbox
  private pageKey = '';
  private expKind: ExpeditionKind = 'breve'; // missione scelta nell'Estrazione
  private panelSpot: Spot | null = null;
  private refreshAcc = 0;
  private panelKey = '';
  private lastToast: Phaser.GameObjects.Container | null = null;
  private burst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private nav!: NavBar;
  private pickMission: string | null = null; // missione toccata in Operazioni (anche chiusa, in anteprima)
  private chapterSlide = 0; // verso dello scorrimento quando si cambia capitolo con le frecce
  private backTo: NavTab | null = null; // sezione da cui si è aperta la pagina: "←" torna lì (Nico: niente ritorni a caso)
  private navBtns: { btn: { setOn: (on: boolean) => void; setVisible: (v: boolean) => void }; on: () => boolean }[] = [];
  private lume = { email: null as string | null, balance: null as number | null, busy: false }; // Lume (acquisti con soldi veri)

  constructor() {
    super('Camp');
  }

  preload() {
    preloadImages(this); // foto dei menu tolte durante la partita: tornano qui (solo quelle mancanti)
    // su una connessione lenta lo scaricamento dura secondi: senza scritta lo schermo restava nero (Nico, 4 dicembre 2026:
    // "a volte tocchi mercato e si apre una pagina nera"); la stessa scritta del primo avvio (index.html)
    if (!this.load.list.size) return;
    uiCamera(this); // coordinate in punti CSS già qui (create la rimette uguale)
    const { height } = view(this);
    const msg = this.add.text(24, height - 22, 'LOADING', { fontFamily: '"Helvetica Neue", Arial, sans-serif', fontSize: '13px', fontStyle: '600', color: '#9fb4c4' })
      .setOrigin(0, 1).setLetterSpacing(3);
    const show = (v: number) => msg.setText(`LOADING ${Math.round(v * 100)}%`);
    this.load.on('progress', show);
    this.load.once('complete', () => { this.load.off('progress', show); msg.destroy(); });
  }

  create(data?: CampData) {
    analytics.setMode(null); // fuori dalla partita
    // mai sopra una campagna in corso (Nico, 29 novembre 2026: la home compariva sopra la partita)
    if (this.scene.isActive('Run')) { this.scene.stop(); return; }
    uiCamera(this);
    // la scena si riusa (ritorno dalla campagna, ridimensionamento): gli oggetti della visita prima sono distrutti e scriverci
    // fermava la base a metà (pagina nera, 4 dicembre 2026)
    this.capText = this.statusText = this.heroName = this.heroSub = this.worksTime = null;
    this.panel = this.page = this.worksBox = this.lastToast = this.sheet = null;
    this.heroImg = null;
    this.worksBar = null;
    this.audioPanel = null;
    this.radar = null;
    this.events.once('shutdown', () => this.dropRadar());
    this.events.once('shutdown', () => this.scene.stop('Tree')); // l'albero vive sopra la base: se la base si chiude (campagna, home) si chiude anche lui
    this.events.once('shutdown', () => { if (this.mp && !this.mp.started) this.mp.tr.close(); this.mp = null; }); // stanza lasciata senza partire // il registro 3D ha il suo contesto WebGL: si libera uscendo
    music.setMode('hq'); // musica della base: calma
    this.profile = loadProfile();
    // campagna lasciata a metà (app chiusa): la puntata rientra come in una ritirata
    const back = recoverStake(this.profile);
    if (back) {
      saveProfile(this.profile);
      this.time.delayedCall(900, () => this.toast(`CAMPAIGN INTERRUPTED: the stake comes back: +${back} resources (retreat fee)`, PALETTE.allerta));
    }
    // dopo la run guidata: il nome del comandante (una volta sola, si cambia toccandolo)
    if (this.profile.runs >= 1 && !this.profile.name && !this.profile.nameAsked) this.time.delayedCall(600, () => this.editName(true));
    this.spots = new Map();
    this.timerTexts = new Map();
    this.panel = null;
    this.page = null;
    this.pageKey = ''; // la scena riparte (es. finestra ridimensionata): la pagina va ridisegnata
    this.panelSpot = null;
    this.backTo = null;
    const { width, height } = view(this);
    // verticale: edifici su due file (dietro sull'orizzonte, davanti in basso), campo al centro
    this.portrait = height > width;

    this.safe = safeInsets();
    this.drawBackdrop();
    this.drawHud();
    this.burst = this.add.particles(0, 0, 'dot', {
      speed: { min: 60, max: 180 }, lifespan: 600, scale: { start: 1, end: 0 }, emitting: false,
    }).setDepth(30);

    this.settleAll(true);
    this.introSpots();
    // tastiera (PC): INVIO = GIOCA, ESC = chiude la scheda aperta
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.scene.isActive('Tree') || document.getElementById('name-ask')) return; // non da Ricerca/Arsenale
      if (!this.panel) this.onPlay();
      else if (this.panelSpot === 'gioca') this.playNow?.(); // in Operazioni Invio fa partire la campagna (il tasto lo mostra)
    });
    this.input.keyboard?.on('keydown-ESC', () => { if (this.sheet) this.sheetClose?.(); else this.closePanel(); });
    const onResize = () => {
      const tree = this.scene.isActive('Tree') ? (this.scene.get('Tree') as unknown as { mode: 'ricerca' | 'arsenale' }).mode : undefined;
      this.scene.restart({ keep: this.panelSpot ?? undefined, tree } as CampData);
    };
    this.scale.once('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize)); // chiusa la base, il ridimensionamento non la riapre sopra la partita
    // alcune WebView (app iOS) al primissimo avvio leggono il notch come 0: un ricontrollo rapido corregge il layout
    this.time.delayedCall(300, () => { if (safeInsets().top !== this.safe.top) this.scene.restart(); });
    if (premiumOn) this.startLume();
    // amici e clan: "visto ora" ogni minuto e avviso degli inviti alle partite
    startSocial();
    void watchInvites(this.onInvite);
    this.events.once('shutdown', () => watchChat(null, () => undefined));
    // voce scelta nella schermata d'entrata: si apre la sua pagina subito, nello stesso fotogramma (Nico, 1 dicembre 2026: prima
    // si vedeva la base e poi il mercato sopra)
    const open = data?.open;
    if (open) (() => {
      if (open === 'estrazione') { this.backTo = 'base'; this.openPanel('spedizione'); } // l'Estrazione parte dal Centro di Comando
      else if (open === 'profilo') this.openPanel('profilo');
      else if (open === 'sandbox') this.openPanel('sandbox');
      else if (open === 'social' || open === 'clans') this.onTab(open === 'social' ? 'friends' : 'clans'); // tasto Social e voci della home
      else if (open === 'comando') this.onTab('base');
      else if (open === 'ricerca' || open === 'arsenale') this.openTree(open);
      else if (open === 'multi') {
        if (data?.room?.length === ROOM_CODE) this.joinRoom(data.room, false);
        else this.openPanel('multi');
      } else this.onTab(open);
      const pn = this.panel as Phaser.GameObjects.Container | null; // (TypeScript lo crede ancora null da sopra)
      if (pn) { this.tweens.killTweensOf(pn); pn.setAlpha(1).setY(0); } // niente dissolvenza sopra la base
    })();
    // ripartita per il ridimensionamento: la pagina e l'albero di prima, subito
    if (data?.keep) {
      this.openPanel(data.keep as Spot);
      const pn = this.panel as Phaser.GameObjects.Container | null;
      if (pn) { this.tweens.killTweensOf(pn); pn.setAlpha(1).setY(0); }
    }
    if (data?.tree) this.openTree(data.tree);
  }

  /** Lume all'avvio: saldo e consegne in sospeso; al ritorno da Stripe (?lume=ok) aspetta l'accredito del webhook. */
  private startLume() {
    const q = new URLSearchParams(location.search), back = q.get('lume');
    if (back) {
      q.delete('lume');
      history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : '') + location.hash);
    }
    if (back) analytics.design(['store', back === 'ok' ? 'paid' : 'cancel']); // imbuto d'acquisto (ricerca 13 dicembre 2026): ritorno da Stripe
    if (back === 'annullato') this.time.delayedCall(700, () => this.toast('Payment cancelled\nNothing was charged.', PALETTE.allerta));
    const before = this.lume.balance;
    void this.syncLume().then(async () => {
      if (back !== 'ok') return;
      // il webhook di Stripe può arrivare qualche secondo dopo il ritorno: ricontrolla per ~20 s
      // senza Gemme (9 dicembre 2026) l'unico acquisto è la Cassa: si aspetta il suo badge invece del saldo
      const arrived = () => gemsOn ? (this.lume.balance ?? 0) > (before ?? 0) : (this.profile.cosmetics ?? []).includes('supporter');
      for (let i = 0; i < 10 && this.scene.isActive() && !arrived(); i++) {
        await new Promise((r) => setTimeout(r, 2000));
        await this.syncLume();
      }
      if (this.scene.isActive()) this.toast(gemsOn ? `Payment received\nBalance: ${this.lume.balance ?? 0} Gems.` : 'Payment received\nThank you for supporting Archeon.', PALETTE.radioattivo);
    });
  }

  /** Rilegge saldo e consegne dal server, applica le consegne al profilo, salva, poi le segna come ritirate. */
  private async syncLume() {
    const email = await signedEmail();
    if (!this.scene.isActive()) return; // pagina chiusa mentre si aspettava il server: i suoi testi non esistono più (Sentry, 9 dicembre 2026)
    this.lume.email = email;
    if (!this.lume.email) { this.lume.balance = null; this.nav.setLume(null); return this.refreshShop(); }
    const r = await fetchWallet();
    if (!this.scene.isActive()) return;
    if (!r.ok) return this.refreshShop();
    if (this.lume.balance !== null && r.data.lume > this.lume.balance) this.rewardFly('lume', r.data.lume - this.lume.balance);
    this.lume.balance = r.data.lume;
    this.nav.setLume(r.data.lume);
    this.applyGrants(r.data.grants);
    const own = this.profile.cosmetics ?? [], add = r.data.owned.filter((o) => !own.includes(o));
    if (add.length) { this.profile.cosmetics = [...own, ...add]; saveProfile(this.profile); }
    this.refreshShop();
  }

  private applyGrants(grants: Parameters<typeof applyGrant>[1][]) {
    if (!grants.length) return;
    const p = this.profile, now = Date.now(), had = RESOURCES.map((r) => p.stash[r]), owned = [...(p.cosmetics ?? [])];
    for (const g of grants) applyGrant(p, g, now);
    saveProfile(p);
    // le risorse ricevute volano alla barra in alto; un'estetica nuova si annuncia (Nico, 1 dicembre 2026: "animazioni quando
    // compri le cose, quando ricevi il daily gift")
    RESOURCES.forEach((r, i) => { if (p.stash[r] > had[i]) this.rewardFly(r, p.stash[r] - had[i]); });
    const name = (c: string) => (c.startsWith('skin:') ? storeText.mapSkins.find((k) => `skin:${k.id}` === c)?.title : storeText.cosmetics.find((k) => k.id === c)?.title);
    const fresh = (p.cosmetics ?? []).filter((c) => !owned.includes(c) && name(c)); // solo quelle ancora nel negozio (l'insegna della Cassa no)
    if (fresh.length) {
      sfx('reward');
      this.toast(`UNLOCKED\n${fresh.map(name).join(', ')}`, PALETTE.radioattivo);
      const o = this.flyFrom();
      this.burst.setParticleTint(0x9fd0f5);
      this.burst.explode(24, o.x, o.y);
    }
    this.updateStash();
    this.settleAll(false);
    void confirmClaimed(grants.map((g) => g.id));
  }

  private refreshShop() {
    if (this.scene.isActive() && this.panelSpot === 'profilo') this.openPanel('profilo'); // i Frammenti stanno nel Profilo
    else if (this.scene.isActive() && this.panelSpot === 'mercato') this.openPanel('mercato'); // negozio: POSSEDUTO, skin da equipaggiare
  }

  private async lumeLogin() {
    // il riquadro resta aperto finché il codice non parte, e poi finché il codice non è giusto: l'errore si legge sotto il campo;
    // sopra, i tasti di Google e Discord se sono accesi
    const NAMES = { google: 'CONTINUE WITH GOOGLE', discord: 'CONTINUE WITH DISCORD' } as const;
    // nel browser di TikTok, Instagram e simili Google rifiuta l'accesso: lì solo il codice, e si dice come usare Google
    const inApp = inAppBrowser();
    const providers = inApp ? [] : (await oauthProviders()).map((k) => ({ label: NAMES[k], run: () => void signInWith(k) }));
    // con Google acceso la nota non parla solo di email (Nico, 2 dicembre 2026: "ti dà registrati ma non login")
    askField({ title: shopText.lume.login,
      note: inApp ? `${shopText.lume.loginNote} To use Google, open this page in Chrome or Safari.`
        : providers.length ? `Continue with Google, or get a 6-digit code by email. Your ${gemsOn ? 'Gems stay' : 'purchases stay'} tied to your account, on any device.` : shopText.lume.loginNote,
      placeholder: 'name@example.com', type: 'email', maxLength: 120, inputMode: 'email',
      providers, check: (email) => sendCode(email.toLowerCase()) }, (email) => {
      if (!email) return;
      const mail = email.toLowerCase();
      askField({ title: shopText.lume.codeTitle, note: shopText.lume.codeNote.replace('{email}', mail), placeholder: '123456', type: 'text', maxLength: 10, inputMode: 'numeric',
        check: (code) => verifyCode(mail, code.replace(/\s/g, '')) }, (code) => {
        // dentro: prima il salvataggio online (se quello dell'account è più avanti, la base riparte con quello)
        if (code) void cloudSync().then((changed) => {
          if (!this.scene.isActive()) return;
          if (changed) this.scene.restart({ open: 'profilo' });
          else { void this.syncLume(); if (this.panelSpot === 'radar') void this.loadSocial(); } // amici e clan: dentro, si caricano
        });
      });
    });
  }

  /** Spesa di Lume: il server scala e consegna, il gioco applica la consegna. */
  private async lumeSpend(req: SpendReq) {
    if (this.lume.busy) return;
    if (!this.lume.email) return this.lumeLogin(); // senza accesso niente Gemme: prima l'accesso con l'email
    this.lume.busy = true;
    const r = await spend(req);
    this.lume.busy = false;
    // offerta del giorno presa (o già presa): la carta dice TAKEN fino a domani (Nico, 4 dicembre 2026: "resta FREE, non ha senso")
    const taken = () => { if (req.item === 'offer') { this.profile.daily = { ...(this.profile.daily ?? {}), [offerKey(req.id)]: 1 }; saveProfile(this.profile); } };
    if (!r.ok) {
      if (r.error === 'daily') { taken(); this.refreshShop(); }
      this.toast(r.error === 'lume' ? 'Not enough Gems\nBuy a pack.' : r.error === 'daily' ? 'Already taken today\nBack tomorrow.' : r.error === 'owned' ? 'Already yours' : r.error === 'login' ? 'Sign in first' : 'Operation failed\nTry again shortly.', OPS.loss);
      return this.syncLume();
    }
    this.lume.balance = r.data.lume;
    this.nav.setLume(r.data.lume);
    taken();
    buzz(12);
    this.applyGrants([r.data.grant]);
    this.refreshShop();
  }

  private async lumeBuy(pack: PackId) {
    if (this.lume.busy) return;
    analytics.design(['store', 'buy', pack]); // imbuto d'acquisto: tasto premuto, poi login o pagina di pagamento
    if (!this.lume.email) { analytics.design(['store', 'login', pack]); return this.lumeLogin(); }
    this.lume.busy = true;
    analytics.design(['store', 'checkout', pack]);
    const err = await buyPack(pack);
    this.lume.busy = false;
    if (err) this.toast(err === 'owned' ? 'Already bought\nThe crate is once per account.' : 'Payment unavailable\nTry again shortly.', OPS.loss);
  }

  /** Sezione Lume in cima al Mercato: accesso, saldo, pacchetti, risorse. Ritorna la y sotto. */
  private fillLume(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const T = shopText.lume, e = this.lume;
    if (gemsOn) y = this.head(items, L, y, w, T.title, e.balance === null ? '' : `${e.balance} Gems`, OPS.accent); // senza Gemme basta la scritta Account sopra
    if (!e.email) {
      const d = body(this, L, y, gemsOn ? T.desc : "Sign in with your email to keep your progress on every device and to buy the Commander's Crate.", 12, OPS.body, w);
      items.push(d, this.btn(T.login, L, d.y + d.height + 10, w, true, () => this.lumeLogin(), 12));
      return d.y + d.height + 10 + 40 + 16;
    }
    if (gemsOn) y = this.fillGemButtons(items, L, y, w);
    items.push(label(this, L, y + 4, '', OPS.label, 10).setText(e.email).setOrigin(0, 0.5),
      label(this, L + w, y + 4, T.out, OPS.accent, 10).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
        .on('pointerup', () => void signOut().then(() => { cloudSignedOut(); void this.syncLume(); })));
    return y + 22;
  }

  /** Pacchetti di Gemme e pacco di risorse a Gemme nel profilo (spenti con le Gemme). */
  private fillGemButtons(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const T = shopText.lume, e = this.lume;
    const ids = (Object.keys(LUME_PACKS) as PackId[]).filter((k) => !LUME_PACKS[k].bundle), /* la Cassa sta solo nel negozio */ pw = (w - (ids.length - 1) * 6) / ids.length;
    ids.forEach((k, i) => {
      const P = LUME_PACKS[k], usd = (P.cents / 100).toFixed(2);
      items.push(this.btn(`${P.lume} GEMS, $${usd}`, L + i * (pw + 6), y, pw, !e.busy, () => void this.lumeBuy(k), 11));
    });
    y += 46;
    const R = PREMIUM.resources;
    items.push(this.btn(T.resources.replace('{amount}', String(R.amount)).replace('{cost}', String(R.cost)), L, y, w,
      !e.busy && (e.balance ?? 0) >= R.cost, () => void this.lumeSpend({ item: 'resources' }), 12));
    return y + 46;
  }

  update(_t: number, delta: number) {
    this.renderRadar();
    this.refreshAcc -= delta;
    if (this.refreshAcc > 0) return;
    this.refreshAcc = 250;
    this.settleAll(false);
    const now = Date.now();
    const d = new Date(now);
    this.clock?.setText(`HQ // ${civInfo(activeCiv(this.profile)).name.toUpperCase()}, SETTORE 07, ${d.toTimeString().slice(0, 8)}`);
    this.updateBoard();
    const c = this.profile.construction, e = this.profile.expedition;
    if (!this.panelSpot) this.refreshWorks();
    for (const [spot, t] of this.timerTexts) {
      const r = this.profile.research, was = t.text;
      t.setText(spot === 'spedizione' ? (e && e.until > now ? fmtTime(e.until - now) : '')
        : c && c.id === spot ? fmtTime(c.until - now) : spot === 'laboratorio' && r ? fmtTime(r.until - now) : '');
      if (!!was !== !!t.text) this.paintRow(spot as MapSpot, false); // la targhetta del tempo compare o sparisce
      if (t.text && !t.getData('ic')) t.setData('ic', icon(this, 'ui-tempo', 0, t.y, 12, PALETTE.allerta).setDepth(6));
      (t.getData('ic') as Phaser.GameObjects.Image | undefined)?.setPosition(t.x - t.width - 12, t.y).setVisible(!!t.text);
    }
    if (this.panelSpot) {
      // il pannello si ridisegna solo se mostra un timer o se lo stato è cambiato (non ruba i tocchi)
      const key = this.panelState(this.panelSpot, now);
      if (key !== this.panelKey || key.endsWith(':timer')) this.openPanel(this.panelSpot);
    }
  }

  private panelState(spot: Spot, now: number): string {
    const p = this.profile;
    if (spot === 'spedizione') return `${this.expKind}|${p.stash.cibo}|${!p.expedition ? 'none' : p.expedition.until > now ? 'away:timer' : 'ready'}`;
    if (spot === 'test') return `test|${p.test ? 1 : 0}`;
    if (spot === 'sandbox') return `sandbox|${JSON.stringify(this.sandbox)}`;
    if (spot === 'multi') return `multi|${this.mpTab}|${JSON.stringify(this.sandbox)}|${this.mp ? `${this.mp.code}|${this.mp.hostId}|${this.mp.empires}|${this.mp.militias}|${this.mp.members.map((m) => m.id + m.name).join()}|${this.mp.note}|${this.mp.left ?? ''}` : ''}`;
    if (spot === 'mercato') {
      // si ridisegna quando cambiano risorse, acquisti o il prezzo per finire i lavori (a minuti)
      const mins = [p.construction, p.research].map((j) => (j && j.until > now ? Math.ceil((j.until - now) / 60_000) : 0)).join(',');
      const ex = !p.expedition ? 'none' : p.expedition.until > now ? 'away:timer' : 'back'; // l'Estrazione sta qui: il suo tempo scorre
      return `mercato|${this.shopTab}|${this.shopTab === 'store' ? Math.floor(now / 60_000) : ''}|${this.lume.balance}|${RESOURCES.map((r) => p.stash[r]).join(',')}|${(p.supplies ?? []).join(',')}|${mins}|${this.expKind}|${ex}`;
    }
    if (spot === 'gioca') return `gioca|${this.pickMission}|${JSON.stringify(p.missions ?? {})}`;
    if (spot === 'profilo') return `profilo|${p.civ}|${p.name}`;
    const lab = '';
    return `${p.buildings[spot]}|${p.construction?.id ?? ''}|${RESOURCES.map((r) => p.stash[r]).join(',')}${lab}${p.construction?.id === spot || (lab && p.research) ? ':timer' : ''}`;
  }

  // ---------- stato ----------

  private settleAll(first: boolean) {
    const done = settle(this.profile, Date.now());
    if (done) {
      saveProfile(this.profile);
      this.redrawSpot(done);
      // la targhetta c'è solo per le stanze disegnate nella Base (Comando e Radar): Laboratorio, Arsenale e Deposito no, e qui
      // il gioco andava in errore a ogni cantiere finito di quelle (test del 1 dicembre 2026)
      const spot = this.spots.get(done);
      this.cameras.main.flash(200, 77, 255, 154);
      if (spot) this.tapRing(done, PALETTE.radioattivo, 1.15);
      buzz([30, 40, 30]);
      this.burst.setParticleTint(PALETTE.ocra);
      if (spot) this.burst.explode(30, spot.x, spot.y);
      const lvl = this.profile.buildings[done];
      analytics.design(['accampamento', 'completato', done], lvl);
      this.toast(`${buildingText[done].name.toUpperCase()} LV. ${lvl} COMPLETE\n${buildingText[done].levels[lvl - 1]}`, PALETTE.radioattivo);
    }
    const tech = settleResearch(this.profile, Date.now());
    if (tech) {
      saveProfile(this.profile);
      const t = techInfo(tech);
      analytics.design(['laboratorio', 'ricerca', tech]);
      this.toast(`RESEARCH COMPLETE: ${t.name.toUpperCase()}\n${t.desc}${t.lore ? '\nNew fragment in the archive of the Fall' : ''}`, PALETTE.radioattivo);
    }
    if (first) {
      for (const id of this.spots.keys()) this.redrawSpot(id as MapSpot);
    }
    this.updateStash();
  }

  private updateStash() {
    const p = this.profile, cap = stashCap(p), finite = Number.isFinite(cap);
    shownStash ??= RESOURCES.map((r) => p.stash[r]); // prima apertura: niente da far scorrere
    RESOURCES.forEach((r, i) => {
      const v = p.stash[r];
      const t = this.stashTexts[i];
      if (!t) return;
      t.setColor(hex(finite && v >= cap ? PALETTE.ko : INK));
      const from = shownStash?.[i];
      if (from !== undefined && from !== v && !this.counting[i]) this.countTo(i, from, v);
      else if (!this.counting[i]) t.setText(String(v));
      if (!this.counting[i] && shownStash) shownStash[i] = v;
      if (this.stashBars[i]) this.stashBars[i].width = this.stashBarW * (finite ? Math.min(1, v / cap) : 1);
    });
    this.capText?.setText(finite ? `DEPOT: capacity ${cap} per resource` : 'DEPOT: no limit (test)');
    const now = Date.now(), c = p.construction, rs = p.research;
    const parts = [
      c ? `🔨 ${buildingText[c.id].name} lv. ${p.buildings[c.id] + 1}, ${fmtTime(c.until - now)}` : '',
      rs ? `⚗ ${techInfo(rs.id).name}, ${fmtTime(rs.until - now)}` : '',
    ].filter(Boolean);
    this.statusText?.setText(parts.join('   ')).setColor(hex(c || rs ? PALETTE.allerta : PALETTE.tenue));
  }

  // ---------- disegno ----------
  // Base vista in sezione, alla XCOM 2 (scelta di Nico): la montagna di notte, dentro tre piani di stanze illustrate; ogni stanza
  // è una postazione che si tocca. Barra sottile in alto (comandante, scorte, audio), a destra i lavori in corso e in fondo
  // la prossima operazione con l'azione principale. In verticale le stanze vanno su due colonne e la colonna di destra va sotto.

  /** Fondo scuro sotto tutto; la montagna la mette drawHud, che sa dove iniziano le stanze. */
  private drawBackdrop() {
    this.cameras.main.setBackgroundColor(0x05080d);
  }

  /**
   * La montagna della base di notte (vetta con il radar): a tutta larghezza, con la parabola appena sotto la barra in alto;
   * la roccia tagliata continua dietro le stanze.
   */
  private placeMountain(skyTop: number, rockY: number) {
    const { width, height } = view(this);
    const img = this.add.image(0, 0, 'base-esterno').setOrigin(0.5, 0).setDepth(-1).setTint(0xc4d0dc);
    const DISH = 0.12; // dove sta la cima dell'antenna nell'immagine (in altezza): appena sotto la barra
    // abbastanza grande da avere la parabola sotto la barra e la roccia fino in fondo (prima la parabola finiva dietro le stanze)
    const s = Math.max(width / img.width, height / img.height, (height - skyTop) / (img.height * (1 - DISH)));
    img.setScale(s).setPosition(width / 2, Math.max(height - img.height * s, Math.min(0, skyTop - DISH * img.height * s)));
    fade(this, 0, rockY, width, height - rockY, 0x05080d, 0.2, 0.7).setDepth(-1);
  }

  /** Ogni stanza mostra sempre la sua foto (Nico: prima tutte quelle da costruire avevano la stessa); spenta finché non c'è. */
  // nella base la stanza ha la sua foto in verticale e piena (Nico, 25 novembre 2026: "migliora immagini", via la metà nera);
  // la foto larga resta per il fondo della sua pagina
  private roomKey(id: MapSpot): string {
    return this.textures.exists(`base-${id}`) ? `base-${id}` : ROOM_IMG[id];
  }

  private roomBuilt(id: MapSpot): boolean {
    const isB = (BUILDINGS as string[]).includes(id), lvl = isB ? this.profile.buildings[id as BuildingId] : 1;
    return lvl > 0;
  }

  /** Stanza della base: foto ritagliata nella cella, targa in basso (icona, nome, livello, stato), tutta la cella si tocca. */
  private makeSpot(id: MapSpot, x: number, y: number, w: number, h: number) {
    const g = this.add.graphics().setDepth(3);
    const ph = this.plaqueH(h);
    const name = caps(this, x + 32, y + h - ph / 2 - 8, CELL[id], 14, OPS.text, '700').setOrigin(0, 0.5).setDepth(6);
    this.spots.set(id, { x: x + w / 2, y: y + h / 2, g, deco: [], label: name, w, h, left: x, top: y });
    // tempo che manca (cantiere, ricerca, squadre): in alto a destra su una targhetta scura
    const timer = label(this, x + w - 10, y + 15, '', PALETTE.allerta, 10).setOrigin(1, 0.5).setDepth(6);
    this.timerTexts.set(id, timer);
    const hit = this.add.rectangle(x, y, w, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(7);
    let pressed = false; // apre solo se il tocco è iniziato qui
    hit.on('pointerdown', () => { pressed = true; buzz(8); });
    hit.on('pointerover', () => { this.paintRow(id, true); this.showHero(id); });
    hit.on('pointerout', () => { pressed = false; this.paintRow(id, false); });
    hit.on('pointerup', () => {
      if (!pressed) return;
      pressed = false;
      this.tapRing(id, OPS.text, 1);
      // nella base ogni stanza apre i suoi livelli (costruire e migliorare); le funzioni stanno nelle sezioni della barra
      this.backTo = 'base';
      if (id === 'spedizione') this.openPanel('spedizione');
      else this.openPanel(id);
    });
  }

  private plaqueH = (h: number) => Phaser.Math.Clamp(h * 0.3, 50, 56); // due righe: nome e cosa dà adesso

  /** Cornice e targa della stanza; sotto il mouse la foto si accende e la cornice diventa bianca. */
  private paintRow(id: MapSpot, hover: boolean) {
    const r = this.spots.get(id);
    if (!r) return;
    const built = this.roomBuilt(id), ph = this.plaqueH(r.h);
    r.img?.setTint(hover ? 0xffffff : built ? 0xc9d2da : 0x56606a);
    r.g.clear();
    r.g.fillGradientStyle(0x05080d, 0x05080d, 0x05080d, 0x05080d, 0, 0, 0.85, 0.85).fillRect(r.left, r.top + r.h - ph * 1.9, r.w, ph * 0.9);
    r.g.fillStyle(0x05080d, 0.85).fillRect(r.left, r.top + r.h - ph, r.w, ph);
    // il tempo che manca sta su una targhetta in alto a destra
    const t = this.timerTexts.get(id);
    if (t?.text) r.g.fillStyle(0x05080d, 0.85).fillRect(t.x - t.width - 30, r.top + 5, t.width + 36, 20);
    r.g.lineStyle(hover ? 2 : 1.5, hover ? 0xffffff : OPS.edge, hover ? 1 : 0.45).strokeRect(r.left + 1, r.top + 1, r.w - 2, r.h - 2);
  }

  /** Stato della stanza: foto, icona, livello, stato (da costruire, migliorabile, di ritorno); i timer li scrive update(). */
  private redrawSpot(id: MapSpot) {
    const spot = this.spots.get(id);
    if (!spot) return;
    spot.deco.forEach((d) => d.destroy());
    spot.deco = [];
    const { left: x, top: y, w, h } = spot;
    spot.img = coverImage(this, this.roomKey(id), x, y, w, h, 0.5).setDepth(2);
    spot.deco.push(spot.img);
    const isB = (BUILDINGS as string[]).includes(id), lvl = isB ? this.profile.buildings[id as BuildingId] : 1, max = isB ? maxLvl(id as BuildingId) : 0;
    const building = isB && this.profile.construction?.id === id, locked = false, built = lvl > 0;
    const ph = this.plaqueH(h), cy = y + h - ph / 2 - 8;
    spot.label.setColor(hex(built ? OPS.text : OPS.body));
    // seconda riga: cosa fa la stanza adesso (il livello raggiunto), o cosa sta facendo l'Estrazione
    const exp = id === 'spedizione' ? this.profile.expedition : null;
    const now = !isB ? (exp ? (exp.until > Date.now() ? 'Teams on a mission' : 'Teams on their way back') : 'Teams ready to leave')
      : lvl > 0 ? levelParts(buildingText[id as BuildingId].levels[lvl - 1])[0] : buildingText[id as BuildingId].desc.split('.')[0];
    spot.deco.push(fit(label(this, x + 32, cy + 18, now, OPS.label, 9).setOrigin(0, 0.5).setDepth(6), w - 44));
    spot.deco.push(icon(this, STATION_ICON[id], x + 16, cy + 8, 18, built ? OPS.text : OPS.label).setDepth(6));
    // a destra della targa: livello, oppure lo stato quando conta (da costruire, migliorabile, di ritorno, chiuso)
    const e = id === 'spedizione' ? this.profile.expedition : null;
    const upgradable = isB && built && lvl < max && !building && !buildBlock(this.profile, id as BuildingId);
    const state: [string, number] | null = locked ? ['Locked', OPS.label] : building ? ['Under construction', PALETTE.allerta] : !built ? ['Not built', OPS.label]
      : e && e.until <= Date.now() ? ['Back', OPS.gain] : upgradable ? ['Upgradable', OPS.gain] : null;
    const right = state ? label(this, x + w - 10, cy, state[0], state[1], 9) : max ? label(this, x + w - 10, cy, `Lv ${lvl}/${max}`, OPS.label, 9) : null;
    if (right) spot.deco.push(right.setOrigin(1, 0.5).setDepth(6));
    spot.label.setScale(1);
    fit(spot.label, w - 42 - (right ? right.width + 10 : 0));
    this.paintRow(id, false);
  }

  // ---------- interfaccia ----------

  private drawHud() {
    const { width, height } = view(this);
    const P = this.portrait, p = this.profile;
    const M = P ? 10 : 18, B = M + this.safe.bottom;
    const g = this.add.graphics().setDepth(1);

    // barra fissa in alto (Home, sezioni, scorte, audio): la stessa sopra la base e sopra ogni pagina
    const barY = 0, barH = NAV_H, L = M, R = width - M;
    this.nav = new NavBar(this, width, {
      onHome: () => this.goHome(),
      onTab: (t) => this.onTab(t),
      onAudio: (x) => this.toggleAudio(x - 236, NAV_H - 34),
      onProfile: () => { this.backTo = null; this.openPanel('profilo'); },
      locked: {},
      onLocked: (why) => this.toast(why, PALETTE.carta),
    });
    this.nav.setActive('base');
    this.stashTexts = this.nav.stashTexts();
    this.stashBars = [];
    this.capText = null;
    this.statusText = null;
    // tasto TEST solo in sviluppo o con ?test=1 nell'indirizzo
    const testOk = import.meta.env.DEV || p.test || new URLSearchParams(location.search).has('test');
    if (testOk) label(this, R - 2, height - 6, p.test ? 'Test on' : 'Test', PALETTE.allerta, 8).setOrigin(1, 1).setDepth(61)
      .setInteractive({ useHandCursor: true }).on('pointerup', () => this.openPanel('test'));

    // colonna di destra (in verticale: fascia in fondo): lavori in corso e prossima operazione
    const top = barY + barH + (P ? 26 : 22), bottom = height - B;
    if (!P) { this.drawBaseWide(g, L, R, top, bottom); return; }
    const sideW = P ? R - L : Phaser.Math.Clamp(width * 0.25, 250, 330);
    const footH = P ? 196 : 0;
    const side = P ? { x: L, y: bottom - footH, w: sideW, h: footH } : { x: R - sideW, y: top, w: sideW, h: bottom - top };
    this.drawOps(g, side.x, side.y, side.w, side.h, P);

    // stanze: tre piani nella roccia sotto la vetta (in verticale il Comando largo in cima, poi due colonne)
    const gap = P ? 6 : 8;
    const area = P ? { x: L, y: top, w: R - L, h: side.y - 10 - top } : { x: L, y: top, w: side.x - 14 - L, h: bottom - top };
    const surface = P ? 0 : Math.min(170, area.h * 0.2); // in orizzontale si vede la vetta con il radar sopra le stanze
    const ry0 = area.y + surface, ah = area.h - surface;
    this.placeMountain(barY + barH + 4, ry0);
    // roccia scura dietro le stanze, come la sezione della montagna
    g.fillStyle(0x070a0e, 0.72).fillRect(area.x - 4, ry0 - 4, area.w + 8, ah + 8);
    // priorità (Nico): il Centro di Comando grande a sinistra, che sblocca tutto; a destra le altre stanze una sotto l'altra.
    // Laboratorio, Arsenale, Deposito ed Estrazione non sono stanze della base (Nico, 25 novembre 2026: tolte di nuovo)
    if (P) {
      // una sotto l'altra, larghe quanto lo schermo (7 dicembre 2026: con la sola Sala Radar a fianco restava mezza pagina vuota)
      const n = 1 + SIDE_ROOMS.length, rh = (ah - gap * (n - 1)) / n;
      this.makeSpot('comando', area.x, ry0, area.w, rh);
      SIDE_ROOMS.forEach((id, k) => this.makeSpot(id, area.x, ry0 + (k + 1) * (rh + gap), area.w, rh));
    } else {
      const bw = Math.round(area.w * 0.58), sw = area.w - bw - gap, sh = (ah - gap * (SIDE_ROOMS.length - 1)) / SIDE_ROOMS.length;
      this.makeSpot('comando', area.x, ry0, bw, ah);
      SIDE_ROOMS.forEach((id, k) => this.makeSpot(id, area.x + bw + gap, ry0 + k * (sh + gap), sw, sh));
    }
  }

  /**
   * Base in orizzontale alla Modern Warfare (Nico, 29 novembre 2026, secondo riferimento "per le camere specializzate"): a
   * sinistra le stanze come carte con la loro foto (il Comando grande in cima, come QUICK PLAY), al centro la stanza sotto il
   * mouse a tutto schermo col suo nome in alto, a destra il cantiere (come le sfide del giorno) e in basso a destra la
   * prossima operazione (come il messaggio del giorno), che porta in Operazioni. Prima: la montagna in sezione alla XCOM 2.
   */
  private drawBaseWide(g: Phaser.GameObjects.Graphics, L: number, R: number, top: number, bottom: number) {
    const { width, height } = view(this);
    this.heroImg = null;
    this.heroName = this.heroSub = null; // quelle della visita prima sono distrutte: scriverci bloccava la base (pagina nera, 4 dicembre 2026)
    this.showHero('comando');
    // veli: scuro a sinistra (carte), a destra (cantiere) e in basso; la stanza respira al centro
    fade(this, 0, 0, width * 0.42, height, 0x05080d, 0.92, 0, 'h').setDepth(-1);
    fade(this, width * 0.62, 0, width * 0.38, height, 0x05080d, 0, 0.9, 'h').setDepth(-1);
    fade(this, 0, height * 0.62, width, height * 0.38, 0x05080d, 0, 0.85).setDepth(-1);
    const cw = Phaser.Math.Clamp(width * 0.26, 300, 400), gap = 10, h = bottom - top, ch1 = Math.round(h * 0.58);
    this.makeSpot('comando', L, top, cw, ch1);
    const sh = (h - ch1 - gap * SIDE_ROOMS.length) / SIDE_ROOMS.length;
    SIDE_ROOMS.forEach((id, k) => this.makeSpot(id, L, top + ch1 + gap + k * (sh + gap), cw, sh));
    // colonna di destra: cantiere in un riquadro di vetro, sotto la prossima operazione
    const sideW = Phaser.Math.Clamp(width * 0.25, 290, 370), intelH = Math.min(230, h * 0.36), sx = R - sideW;
    // nome della stanza sotto il mouse, in alto al centro (MW2: il nome del giocatore sopra l'operatore)
    const mid = (L + cw + sx) / 2;
    this.heroName = caps(this, mid, top + 6, CELL.comando, 22, OPS.text, '700').setOrigin(0.5, 0).setDepth(2).setShadow(0, 2, '#000000', 10, true, true);
    this.heroSub = label(this, mid, top + 40, '', OPS.body, 11).setOrigin(0.5, 0).setDepth(2).setShadow(0, 1, '#000000', 6, true, true);
    this.heroLine('comando');
    panel(g, sx, top, sideW, h - intelH - gap, 0.85);
    this.drawOps(g, sx + 16, top + 18, sideW - 32, h - intelH - gap - 36, false);
    this.drawIntel(sx, bottom - intelH, sideW, intelH);
  }

  private playNow: (() => void) | null = null; // GIOCA della pagina Operazioni (anche da Invio)
  private heroImg: Phaser.GameObjects.Image | null = null;
  private heroKey = '';
  private heroName: Phaser.GameObjects.Text | null = null;
  private heroSub: Phaser.GameObjects.Text | null = null;

  /** Foto della stanza a tutto schermo dietro alla base: cambia sfumando quando il mouse passa su un'altra carta. */
  private showHero(id: MapSpot) {
    if (this.portrait) return;
    const key = this.roomPhoto(id);
    if (key === this.heroKey && this.heroImg?.active) return;
    this.heroKey = key;
    const { width, height } = view(this), old = this.heroImg;
    const img = coverImage(this, key, 0, 0, width, height, 0.5).setDepth(-2).setTint(this.roomBuilt(id) ? 0xa4b0bc : 0x5a646e).setAlpha(old ? 0 : 1);
    this.heroImg = img;
    if (old) {
      this.tweens.add({ targets: img, alpha: 1, duration: 260, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: old, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => old.destroy() });
    }
    this.heroName?.setText(CELL[id].toUpperCase());
    this.heroLine(id);
  }

  /** Riga sotto il nome della stanza: livello e cosa fa adesso. */
  private heroLine(id: MapSpot) {
    if (!this.heroSub) return;
    const isB = (BUILDINGS as string[]).includes(id), lvl = isB ? this.profile.buildings[id as BuildingId] : 1;
    const now = !isB ? 'Teams and missions' : lvl > 0 ? levelParts(buildingText[id as BuildingId].levels[lvl - 1])[0] : 'Not built yet';
    this.heroSub.setText(isB ? `LEVEL ${lvl} OF ${maxLvl(id as BuildingId)}   ${now}` : now);
  }

  /** In basso a destra: la prossima operazione con la foto del fronte (MW2: messaggio del giorno). Porta in Operazioni. */
  private drawIntel(x: number, y: number, w: number, h: number) {
    const p = this.profile, NM = nextMission(p.missions), ih = Math.round(h * 0.5);
    const g = this.add.graphics().setDepth(2);
    const paint = (on: boolean) => { g.clear(); panel(g, x, y, w, h, 0.9); if (on) g.lineStyle(2, 0xffffff, 1).strokeRect(x + 1, y + 1, w - 2, h - 2); };
    paint(false);
    const pic = p.runs === 0 && this.textures.exists('card-campagna') ? 'card-campagna' : this.textures.exists(NM.image) ? NM.image : 'room-fronte';
    const img = coverImage(this, pic, x + 2, y + 2, w - 4, ih, 0.5).setDepth(2).setTint(0xc4ccd4);
    const t1 = caps(this, x + 16, y + ih + 14, p.runs === 0 ? 'First operation' : `Next mission: ${NM.title}`, 13, OPS.text, '700').setDepth(2);
    const t2 = body(this, x + 16, t1.y + 24, `${NM.place}. ${NM.goal.text}.`, 12, OPS.body, w - 32).setDepth(2);
    const hints: Phaser.GameObjects.GameObject[] = [];
    // col dito la carta si tocca e basta: niente "Enter Deploy", che sul telefono finiva sopra la riga della missione
    if (!TOUCH) {
      const kw = keyCap(this, x + 16, y + h - 20, 'Enter', 18, hints);
      hints.push(caps(this, x + 16 + kw + 8, y + h - 20, 'Deploy', 12, OPS.text, '600').setOrigin(0, 0.5));
    }
    for (const o of hints) (o as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.GameObject).setDepth(2);
    void img; void t2;
    this.add.rectangle(x, y, w, h, 0xffffff, 0.001).setOrigin(0).setDepth(3).setInteractive({ useHandCursor: true })
      .on('pointerover', () => paint(true)).on('pointerout', () => paint(false))
      .on('pointerup', () => this.onPlay());
  }

  /**
   * Colonna della base = il cantiere, perché la base serve a costruire (Nico: "cosa ha senso avere dove"): il lavoro in corso
   * con avanzamento e "finisci ora", oppure le stanze migliorabili adesso. Ricerca ed estrazione stanno nelle loro sezioni e
   * nella home, la campagna in Operazioni: qui niente doppioni.
   */
  private drawOps(_g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, _P: boolean) {
    this.worksArea = { x, y, w, h };
    this.worksKey = '';
    this.refreshWorks();
  }

  private worksArea = { x: 0, y: 0, w: 0, h: 0 };
  private worksKey = '';
  private worksBox: Phaser.GameObjects.Container | null = null;
  private worksTime: Phaser.GameObjects.Text | null = null;
  private worksBar: Phaser.GameObjects.Rectangle | null = null;

  /** Ridisegna la colonna del cantiere quando cambia lo stato; il tempo e la barra si aggiornano da soli. */
  private refreshWorks() {
    const p = this.profile, now = Date.now(), c = p.construction, { x, y, w } = this.worksArea;
    const key = `${c?.id ?? ''}|${BUILDINGS.map((b) => p.buildings[b]).join(',')}|${RESOURCES.map((r) => p.stash[r]).join(',')}|${c ? rushable(c.until, now) : ''}`;
    if (c && this.worksTime) {
      const total = BALANCE.camp.buildings[c.id][p.buildings[c.id]].timeSec * 1000;
      this.worksTime.setText(fmtTime(c.until - now));
      this.worksBar?.setSize(Math.max(0, (w - 32) * Phaser.Math.Clamp(1 - (c.until - now) / total, 0, 1)), 4);
    }
    if (key === this.worksKey) return;
    this.worksKey = key;
    this.worksBox?.destroy();
    this.worksTime = this.worksBar = null;
    const items: Phaser.GameObjects.GameObject[] = [];
    items.push(lineIcon(this, 'hammer', x + 9, y + 10, 18, OPS.text), caps(this, x + 26, y + 10, 'Construction', 15, OPS.text, '700').setOrigin(0, 0.5),
      label(this, x + w, y + 10, c ? 'Working' : 'Free', c ? PALETTE.allerta : OPS.gain, 10).setOrigin(1, 0.5));
    let yy = y + 34;
    if (c) {
      // lavoro in corso: foto della stanza, nome, livello, tempo, barra, finisci ora
      const bh = 150, cost = rushCost(c.until, now), fast = rushable(c.until, now), ok = fast && p.stash.metallo >= cost;
      items.push(this.add.rectangle(x, yy, w, bh, OPS.row, 0.62).setOrigin(0).setStrokeStyle(1, PALETTE.allerta, 0.6),
        coverImage(this, ROOM_IMG[c.id], x + 1, yy + 1, w - 2, 78, 0.5).setTint(0xc9d2da),
        heading(this, x + 16, yy + 96, buildingText[c.id].name, 16).setOrigin(0, 0.5),
        label(this, x + 16, yy + 116, `Towards level ${p.buildings[c.id] + 1}`, OPS.label, 10).setOrigin(0, 0.5));
      this.worksTime = heading(this, x + w - 16, yy + 96, fmtTime(c.until - now), 16, PALETTE.allerta).setOrigin(1, 0.5);
      items.push(this.worksTime, this.add.rectangle(x + 16, yy + 134, w - 32, 4, OPS.edge, 0.4).setOrigin(0));
      this.worksBar = this.add.rectangle(x + 16, yy + 134, 0, 4, PALETTE.allerta).setOrigin(0);
      items.push(this.worksBar);
      yy += bh + 10;
      items.push(this.btn(fast ? `FINISH NOW: ${cost} METAL` : 'METAL UNDER 60 MIN', x, yy, w, ok, () => {
        if (!rush(p, 'construction', Date.now())) return;
        analytics.design(['mercato', 'accelera', 'construction'], cost);
        saveProfile(p);
        this.settleAll(false);
      }, 13));
      yy += 52;
    } else {
      items.push(body(this, x, yy, 'One room at a time. Tap a room to see its levels.', 12, OPS.body, w));
      yy += 44;
    }
    // stanze migliorabili adesso (o le prossime, con cosa manca)
    items.push(label(this, x, yy, c ? 'After this job' : 'Next jobs', OPS.label, 10));
    yy += 22;
    const why = { busy: 'Construction busy', cost: 'Not enough resources', comando: 'Needs the Command Center', max: 'At maximum' } as const;
    const list = BUILDINGS.filter((b) => b !== c?.id && p.buildings[b] < maxLvl(b))
      .sort((a, b) => Number(!!buildBlock(p, a)) - Number(!!buildBlock(p, b)));
    // una riga per stanza: nome e livello in alto, costi con le icone sotto (prima stavano sulla stessa riga e si accavallavano);
    // quelle migliorabili adesso hanno la barretta verde a sinistra
    const room = Math.max(1, Math.floor((this.worksArea.y + this.worksArea.h - yy + 6) / 60)); // solo quelle che stanno nel riquadro
    for (const id of list.slice(0, Math.min(6, room))) {
      const block = buildBlock(p, id), lvl = p.buildings[id], next = nextLevel(p, id), ready = !block;
      const r = this.add.rectangle(x, yy, w, 54, OPS.row, 0.62).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.3)
        .setInteractive({ useHandCursor: true }).on('pointerup', () => { this.backTo = 'base'; this.openPanel(id); })
        .on('pointerover', () => r.setFillStyle(OPS.row, 0.92)).on('pointerout', () => r.setFillStyle(OPS.row, 0.62));
      items.push(r, icon(this, STATION_ICON[id], x + 18, yy + 17, 16, block && block !== 'busy' ? OPS.label : OPS.text),
        fit(heading(this, x + 36, yy + 17, buildingText[id].name, 13, OPS.text).setOrigin(0, 0.5), w - 130),
        label(this, x + w - 10, yy + 17, lvl ? `Lv ${lvl} → ${lvl + 1}` : 'Not built', ready ? OPS.gain : OPS.label, 9).setOrigin(1, 0.5));
      if (ready) items.push(this.add.rectangle(x, yy, 2, 54, OPS.gain).setOrigin(0));
      if (next && block !== 'comando') { // costi sempre visibili, in rosso quello che manca
        let cx = x + 36;
        for (const res of RESOURCES) {
          const v = next.cost[res];
          if (!v) continue;
          items.push(resIcon(this, res, cx + 6, yy + 38, 12));
          const t = label(this, cx + 16, yy + 38, v.toLocaleString('en-US'), p.stash[res] >= v ? OPS.body : OPS.loss, 9).setOrigin(0, 0.5);
          items.push(t);
          cx = t.x + t.width + 14;
        }
      } else items.push(fit(label(this, x + 36, yy + 38, why[block!], OPS.label, 9).setOrigin(0, 0.5), w - 46));
      yy += 60;
    }
    this.worksBox = this.add.container(0, 0, items).setDepth(2);
  }

  private audioPanel: Phaser.GameObjects.Container | null = null;

  /** Impostazioni audio sopra (o sotto) il tasto AUDIO. */
  private toggleAudio(x: number, y: number) {
    if (this.audioPanel?.active) { this.audioPanel.destroy(); this.audioPanel = null; return; }
    const H = 26 + 34 * 4 + 6, { width, height } = view(this);
    const px = Math.min(x, width - 236 - 8), py = y - H - 8 >= 8 ? y - H - 8 : Math.min(y + 42, height - H - 8);
    this.audioPanel = openAudioPanel(this, px, py, 'camp');
  }

  // (bacheca operativa tolta: le sue voci sono ora targhette, timer sotto le targhette e tasti secondari)
  private updateBoard() {}

  /** Navigazione: non serve più (il Mercato è una targhetta dello schema). */
  private refreshNav() {
    for (const { btn, on } of this.navBtns) btn.setOn(on());
  }

  /** Home: la schermata d'entrata con la carta e il menu. */
  private goHome() {
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title', { next: 'Camp' }));
  }

  /** Sezione della barra in alto. */
  private onTab(t: NavTab) {
    this.backTo = null;
    this.pickMission = null; // Operazioni riapre sulla prossima missione
    this.scene.stop('Tree');
    if (t === 'base') this.openPanel('comando'); // la base è il Centro di Comando (Nico, 9 dicembre 2026)
    else if (t === 'gioca') this.onPlay();
    else if (t === 'friends' || t === 'clans') { this.radarTab = t; this.radarRoom = false; this.openPanel('radar'); void this.loadSocial(); }
    else this.openPanel(t);
  }

  /** Sezione della barra accesa per una pagina: le stanze stanno sotto Base. */
  private navOf(spot: Spot | null): NavTab | null {
    if (this.backTo && spot !== 'gioca' && spot !== 'mercato' && spot !== 'profilo') return this.backTo;
    if (spot === 'gioca' || spot === 'mercato') return spot;
    if (spot === 'radar') return this.radarTab;
    if (spot === 'deposito') return 'mercato';
    if (spot === 'profilo' || spot === 'sandbox' || spot === 'multi') return null;
    return 'base';
  }

  /** GIOCA: la prima volta parte la run guidata, poi si apre la preparazione della campagna. */
  private onPlay() {
    if (this.profile.runs === 0) this.scene.start('Load', missionLoad(this.profile)); // la prima missione fa da guida
    else this.openPanel('gioca');
  }

  /** Anello che si allarga e svanisce attorno a una targhetta: tocco (piccolo) o lavori finiti (grande). */
  private tapRing(id: MapSpot, color: number, size: number) {
    const spot = this.spots.get(id);
    if (!spot) return;
    const { w, h } = spot;
    const g = this.add.graphics({ x: spot.x, y: spot.y }).setDepth(8);
    g.lineStyle(2, color, 0.9).strokeRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8);
    g.setScale(0.98 * size);
    this.tweens.add({ targets: g, scale: 1.04 * size, alpha: 0, duration: size > 1 ? 650 : 280, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
  }

  /** Entrata: le targhette compaiono una dopo l'altra lungo i fili. */
  private introSpots() {
    this.cameras.main.fadeIn(300, 5, 9, 15);
    [...this.spots.values()].forEach((spot, k) => {
      const parts = [spot.g, spot.label, ...spot.deco.filter((d) => 'setAlpha' in d && !this.tweens.isTweening(d))] as unknown as Phaser.GameObjects.Components.Alpha[];
      for (const d of parts) d.setAlpha(0);
      this.tweens.add({ targets: parts, alpha: 1, duration: 260, delay: 80 + k * 60 });
    });
  }

  /** Il numero della risorsa scorre fino al nuovo valore (rientro da una campagna, spese); in salita, scintille del suo colore. */
  /** Da dove partono le ricompense: il punto dell'ultimo clic (il tasto di acquisto), o il centro dello schermo. */
  private flyFrom(): { x: number; y: number } {
    const p = this.input.activePointer, { width, height } = view(this);
    return p.worldX || p.worldY ? { x: p.worldX, y: p.worldY } : { x: width / 2, y: height / 2 };
  }

  /**
   * Ricompensa che vola alla barra in alto: qualche icona esce dal tasto premuto, si sparpaglia e corre sul contatore della
   * risorsa (o delle Gemme), che poi sale; sopra il tasto un "+quanto" sale e svanisce. Niente scritte grandi al centro.
   */
  // più lenta e chiara (Nico, 4 dicembre 2026: "l'animazione del daily gift si può fare meglio"): icone più grandi, volo più
  // lungo, e il numero in alto sale quando le icone arrivano (prima saliva subito, prima del volo)
  private rewardArrive = 0; // ora (ms del gioco) in cui le icone dell'ultima ricompensa arrivano sul contatore
  private rewardFly(what: Resource | 'lume', amount: number) {
    const i = what === 'lume' ? -1 : RESOURCES.indexOf(what), t = i < 0 ? this.nav.lumeText() : this.stashTexts[i];
    if (!t || !amount) return;
    const o = this.flyFrom(), col = what === 'lume' ? 0x9fd0f5 : RESOURCE_INFO[what].color, n = Phaser.Math.Clamp(Math.round(Math.log10(amount) * 2.5), 3, 9);
    const tx = t.x + 10, ty = t.y;
    for (let k = 0; k < n; k++) {
      const ic = (what === 'lume' ? lineIcon(this, 'sparkles', o.x, o.y, 32, col) : resIcon(this, what, o.x, o.y, 32)).setDepth(75).setAlpha(0);
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 50;
      this.tweens.chain({ targets: ic, tweens: [
        { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d, alpha: 1, duration: 380, ease: 'Quad.easeOut', delay: k * 60 },
        { x: tx, y: ty, scale: ic.scale * 0.6, duration: 900, ease: 'Cubic.easeIn', delay: 250 + k * 70, onComplete: () => {
          ic.destroy();
          if (k === 0) sfx('reward');
          this.tweens.add({ targets: t, scale: { from: 1.3, to: 1 }, duration: 220, ease: 'Back.easeOut' });
        } },
      ] });
    }
    this.rewardArrive = this.time.now + 380 + 250 + 900;
    const plus = tech(this, o.x, o.y - 18, `+${amount.toLocaleString('en-US')}`, 28, col).setOrigin(0.5).setDepth(76);
    this.tweens.add({ targets: plus, y: o.y - 70, alpha: { from: 1, to: 0 }, duration: 1800, delay: 400, ease: 'Quad.easeOut', onComplete: () => plus.destroy() });
  }

  private countTo(i: number, from: number, to: number) {
    const t = this.stashTexts[i], r = RESOURCES[i], o = { v: from };
    this.counting[i] = true;
    this.tweens.add({
      targets: o, v: to, duration: Math.min(1200, 400 + Math.abs(to - from) * 2), delay: Math.max(350, this.rewardArrive - this.time.now), ease: 'Quad.easeOut',
      onUpdate: () => t.setText(String(Math.round(o.v))),
      onComplete: () => {
        t.setText(String(to));
        this.counting[i] = false;
        if (shownStash) shownStash[i] = to;
        this.tweens.add({ targets: t, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
        if (to > from) {
          this.burst.setParticleTint(RESOURCE_INFO[r].color);
          this.burst.explode(10, t.x + t.width / 2, t.y);
        }
      },
    });
  }

  private closePanel() {
    for (const f of this.panelWheels) this.input.off('wheel', f);
    this.panelWheels = [];
    for (const f of this.panelDrags) this.input.off('pointermove', f);
    this.panelDrags = [];
    this.panel?.destroy();
    this.panel = null;
    this.dropRadar();
    this.page?.destroy();
    this.page = null;
    this.pageKey = '';
    this.panelSpot = null;
    this.backTo = null;
    this.nav?.setActive('base');
    this.nav?.setMinimal(false);
    for (const { btn } of this.navBtns) btn.setVisible(true);
    this.refreshNav();
  }

  /** Stato della stanza che la pianta disegna (livello, scorte, posti, frammenti, mezzi fuori, reparti). */
  private roomState(spot: Spot): RoomState {
    const p = this.profile, isB = (BUILDINGS as string[]).includes(spot), now = Date.now();
    const st: RoomState = { lvl: isB ? p.buildings[spot as BuildingId] : 1, building: isB && p.construction?.id === spot };
    if (spot === 'deposito' || spot === 'mercato') {
      const cap = stashCap(p);
      st.fill = Object.fromEntries(RESOURCES.map((r) => [r, Number.isFinite(cap) ? Math.round(Math.min(1, p.stash[r] / cap) * 20) / 20 : 1]));
    }
    if (spot === 'spedizione') st.count = p.expedition && p.expedition.until > now ? 1 : 0;
    if (spot === 'arsenale') st.units = unlockedUnits(p);
    return st;
  }

  /**
   * Pagina a tutto schermo della stanza: testata (titolo, livello, scorte, Back) sopra la foto della stanza, fascicolo a destra
   * (in verticale sotto). Si ridisegna solo quando cambia la stanza o il suo stato, così le luci animate non ripartono a ogni
   * timer. Restituisce il riquadro del fascicolo (a destra o sotto), dove va il contenuto della stanza.
   */
  private drawPage(spot: Spot) {
    const { width, height } = view(this);
    const P = this.portrait, T = NAV_H, Bm = PAGE_BM + this.safe.bottom, head = PAGE_HEAD, info = PAGE[spot], p = this.profile;
    const top = T + head;
    // la stanza si vede a sinistra (in verticale sopra), il fascicolo sta a destra (sotto), come le stanze di XCOM 2
    let x0: number, y0: number, W: number, H: number;
    if (!info.room) { x0 = PAD; y0 = top; W = width - 2 * PAD; H = height - top - Bm; }
    else if (spot === 'mercato') {
      // Mercato al centro (Nico): titolo e fascicolo sulla stessa colonna
      W = Math.min(1180, width - 2 * PAD); x0 = (width - W) / 2; y0 = top; H = height - top - Bm;
    }
    else if (P) {
      const ah = spot === 'sandbox' || spot === 'multi' ? 0 : Math.min(height * 0.2, width * 0.6); // scelte della partita: subito sotto il titolo, senza scorrere
      x0 = PAD; y0 = top + ah + 10; W = width - 2 * PAD; H = height - y0 - Bm;
    } else {
      // fascicolo largo (Nico: "le pagine sono piccole e fitte"): ~40% dello schermo, mai sotto 500 punti
      const aw = width - 2 * PAD - 12 - Phaser.Math.Clamp(width * 0.4, 500, 720);
      // il fascicolo parte subito sotto la barra (il titolo sta a sinistra): più spazio in altezza
      x0 = PAD + aw + 12; y0 = T + 16; W = width - x0 - PAD; H = height - y0 - Bm;
    }
    const st = this.roomState(spot);
    const key = `${spot}|${this.backTo}|${this.pageBg(spot)}|${JSON.stringify(st)}|${width}x${height}|${spot === 'radar' ? `${this.radarLevels}${this.radarTab}${this.social.state}${this.radarEntries().map((e) => e.id + e.line).join()}` : ''}`;
    if (key !== this.pageKey) {
      const fresh = !this.page;
      this.dropRadar();
      this.page?.destroy();
      this.pageKey = key;
      // fondo: la foto della stanza a tutto schermo (l'elicottero per l'Estrazione, come nel Figma), velata solo dietro
      // al titolo e al fascicolo
      // Sala Radar: al posto della foto il registro in 3D, a sinistra del fascicolo
      const radar = spot === 'radar' && !P;
      const objs: Phaser.GameObjects.GameObject[] = [
        this.add.rectangle(0, 0, width, height, radar ? 0x05080d : 0x07090c, 1).setOrigin(0).setInteractive(), // la base sotto non riceve i tocchi
      ];
      if (radar) objs.push(...this.makeRadar(0, T, width, height - T)); // sempre uguale: i livelli si aprono sopra, opachi (Nico, 1 dicembre 2026: "si muove tutta la pagina")
      else if (spot !== 'comando') objs.push(coverImage(this, this.pageBg(spot), 0, 0, width, height, 0.5).setTint(0xd4dce4)); // Comando senza foto di sfondo (Nico)
      {
        objs.push(fade(this, 0, 0, width, T + 120, 0x05080d, 0.8, 0));
        if (!info.room || spot === 'mercato' || spot === 'profilo') objs.push(this.add.rectangle(0, 0, width, height, 0x05080d, spot === 'profilo' ? 0.78 : spot === 'mercato' ? 0.7 : 0.55).setOrigin(0));
        else if (spot === 'gioca') { /* GIOCA disegna i suoi veli */ }
        else if (P) objs.push(fade(this, 0, y0 - 60, width, height - y0 + 60, 0x05080d, 0, 0.85));
        else if (radar) { /* niente velo: copriva le schede FRIENDS e CLANS (Nico, 9 dicembre 2026: "le scritte sembrano avere l'ombra sopra") */ }
        else {
          // stanze: la foto più scura, il contenuto conta più dell'immagine (Nico)
          objs.push(this.add.rectangle(0, 0, width, height, 0x05080d, 0.35).setOrigin(0), fade(this, x0 - 80, 0, width - x0 + 80, height, 0x05080d, 0, 0.6, 'h'));
        }
      }
      // testata sotto la barra fissa: "← Base" per tornare (sempre nello stesso posto), sotto il titolo grande col livello
      const isB = (BUILDINGS as string[]).includes(spot), lvl = isB ? p.buildings[spot as BuildingId] : 0, max = isB ? maxLvl(spot as BuildingId) : 0;
      const em = spot === 'mercato' ? x0 : PAD + 12;
      const by = T + 14; // "← Base" più in alto: prima toccava il titolo (Nico, 9 dicembre 2026)
      // ritorno alla sezione da cui la pagina dipende: Deposito → Mercato, Arsenale → il suo albero, Laboratorio → Ricerca;
      // le altre stanze → Base (solo se ci si è arrivati dalla base)
      const back = this.backTo, NAMES: Record<NavTab, string> = { gioca: 'Play', base: 'Base', friends: 'Friends', clans: 'Clans', mercato: 'Market' };
      const parent: [string, () => void] | null = back ? [NAMES[back], () => this.onTab(back)] : null;
      if (parent) {
        const bi = lineIcon(this, 'back', em + 9, by, 16, OPS.body), bt = label(this, em + 24, by, parent[0], OPS.body, 11).setOrigin(0, 0.5);
        objs.push(bi, bt, this.add.rectangle(em - 6, by - 14, bt.x + bt.width - em + 18, 28, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
          .on('pointerover', () => { bi.setTint(OPS.text); bt.setColor(hex(OPS.text)); })
          .on('pointerout', () => { bi.setTint(OPS.body); bt.setColor(hex(OPS.body)); })
          .on('pointerup', parent[1]));
      }
      const tsize = Phaser.Math.Clamp(width * 0.025, 26, 36), ty = parent && width < 600 ? by + 14 + tsize / 2 : T + 46; // telefono: sotto ← Base (ci finiva sopra)
      const title = caps(this, em, ty - (isB ? 6 : 0), info.name, tsize, OPS.text, '700').setOrigin(0, 0.5); // titolo maiuscolo spaziato (Halo)
      fit(title, width - em - 16 - title.x);
      if (info.name) objs.push(title); else title.destroy();
      if (isB) objs.push(label(this, title.x + 1, title.y + title.displayHeight / 2 + 2, (st.building ? `Under construction towards level ${lvl + 1}` : lvl ? `Level ${lvl} of ${max}` : 'Not built'),
        st.building ? PALETTE.allerta : OPS.label, 9));
      this.page = this.add.container(0, 0, objs).setDepth(39);
      if (fresh) {
        this.page.setAlpha(0);
        this.tweens.add({ targets: this.page, alpha: 1, duration: 200, ease: 'Quad.easeOut' });
      }
    }
    return { x0, y0, W, H };
  }

  /** Fondo della pagina: GIOCA la foto del fronte scelto, le altre la foto della loro stanza. */
  private pageBg(spot: Spot): string {
    if (spot === 'gioca') { const m = this.missionShown(); return this.textures.exists(m.image) ? m.image : 'room-fronte'; } // la foto della missione
    return this.roomPhoto(spot); // il Mercato: la sua stanza (il porto tropicale non c'entrava, Nico)
  }

  /** Foto di giorno della stanza se c'è, altrimenti quella di notte; dalla metà dei livelli la versione migliorata (-meta),
   *  al livello massimo quella finale (-max) (Nico, 30 novembre 2026). */
  private roomPhoto(spot: Spot): string {
    const d = DAY_IMG[spot];
    const photo = d && this.textures.exists(d) ? d : ROOM_IMG[spot];
    if (!(BUILDINGS as string[]).includes(spot)) return photo;
    // anteprima di un livello scelto nella lista (Nico, 1 dicembre 2026: "anche se bloccato sarebbe bello vedere cosa fa")
    const lvl = this.preview?.spot === spot ? this.preview.lvl : this.profile.buildings[spot as BuildingId], max = maxLvl(spot as BuildingId);
    const up = lvl >= max ? `${photo}-max` : lvl >= Math.ceil(max / 2) ? `${photo}-meta` : '';
    return up && this.textures.exists(up) ? up : photo;
  }



  /** Titoletto di sezione: didascalia grigia (e un valore a destra), riga sotto. Restituisce dove inizia il contenuto. */
  private head(items: Phaser.GameObjects.GameObject[], x: number, y: number, w: number, text: string, right = '', rightColor: number = OPS.label, ic?: LineIcon): number {
    if (ic) items.push(lineIcon(this, ic, x + 7, y + 8, 15, 0xc9d1d6)); // icona della sezione (pagine di gioco)
    items.push(caps(this, x + (ic ? 22 : 0), y, text, 12, 0xc9d1d6, '600')); // intestazione maiuscola spaziata (Halo)
    if (right) items.push(label(this, x + w, y, right, rightColor, 10).setOrigin(1, 0));
    const g = this.add.graphics();
    rule(g, x, x + w, y + 20);
    items.push(g);
    return y + 30;
  }



  /** Riga traslucida come nella home; si schiarisce sotto il mouse se si tocca; barretta a sinistra se evidenziata. */
  private rowBox(items: Phaser.GameObjects.GameObject[], x: number, y: number, w: number, h: number, onClick?: () => void, accent?: number, dim = false) {
    const r = this.add.rectangle(x, y, w, h, OPS.row, 0.55).setOrigin(0).setStrokeStyle(1.5, OPS.edge, 0.45).setAlpha(dim ? 0.5 : 1);
    if (onClick) r.setInteractive({ useHandCursor: true }).on('pointerup', onClick)
      .on('pointerover', () => r.setFillStyle(OPS.row, 0.92).setStrokeStyle(2, 0xffffff, 1)).on('pointerout', () => r.setFillStyle(OPS.row, 0.55).setStrokeStyle(1.5, OPS.edge, 0.45));
    items.push(r);
    if (accent !== undefined) items.push(this.add.rectangle(x, y, 2, h, accent).setOrigin(0));
    return r;
  }

  /** Barra d'avanzamento a tacche come la scheda del reparto in Arsenale (Nico, 29 novembre 2026), centrata dove stava quella piatta. */
  private bar(items: Phaser.GameObjects.GameObject[], x: number, y: number, w: number, pct: number, color: number) {
    const g = this.add.graphics();
    pips(g, x, y - 3, w, 10, pct, color);
    items.push(g);
  }



  /**
   * Pagine (Nico, 23 novembre 2026: "ogni pagina con la sua gerarchia, niente schermate vecchie"): GIOCA = la partita a tutto
   * schermo (fillPlay); Profilo = comandante, potenza, registro; Mercato al centro; ogni stanza della base = i suoi livelli
   * (l'Estrazione = le sue missioni). Ricerca e Arsenale aprono l'albero (TreeScene), non una pagina.
   */
  private openPanel(spot: Spot) {
    // telefono: le foto delle missioni del capitolo in vista arrivano a richiesta, poi la pagina si ridisegna (LAZY in images.ts)
    if (spot === 'gioca' && LAZY_PHONE) {
      const M = this.missionShown(), ch = CHAPTERS.find((c) => c.missions.includes(M));
      ensureImages(this, [...(ch?.missions ?? [M]).map((m) => m.image)], () => { if (this.panelSpot === 'gioca' && this.scene.isActive()) this.openPanel('gioca'); });
    }
    this.scene.stop('Tree');
    for (const f of this.panelWheels) this.input.off('wheel', f);
    this.panelWheels = [];
    for (const f of this.panelDrags) this.input.off('pointermove', f);
    this.panelDrags = [];
    const fresh = spot !== this.panelSpot; // scheda appena aperta (non un ridisegno per i timer): entra con una dissolvenza
    if (fresh) { this.preview = null; analytics.design(['pagina', spot]); }
    this.panel?.destroy();
    this.panelSpot = spot;
    this.nav.setActive(this.navOf(spot), this.navOf(spot) ? undefined : spot === 'profilo' ? 'Profile' : PAGE[spot].name || undefined);
    this.nav.setMinimal(spot === 'sandbox' || spot === 'multi'); // Sandbox e Multiplayer: niente schede né scorte (la Campagna le tiene, Nico)
    this.panelKey = this.panelState(spot, Date.now());
    const { x0, y0, W, H } = this.drawPage(spot);
    const items: Phaser.GameObjects.GameObject[] = [];
    if (spot === 'gioca') {
      this.fillPlay(items);
    } else if (spot === 'profilo') {
      this.fillProfile(items);
    } else if (spot === 'radar' && !this.portrait && !this.radarLevels) {
      // in Clan niente livelli della stanza (Nico, 10 dicembre 2026: "c'è ancora level 0-3 upgrade")
      if (this.radarTab !== 'clans') items.push(this.levelBtn('radar', view(this).width - PAD));
      this.fillSocialWide(items);
    } else if (spot === 'comando' && !this.portrait && !this.cmdLevels) {
      this.fillCommand(items, view(this).width - PAD);
    } else {
      // fascicolo: riquadro scuro velato sulla foto, alto quanto il suo contenuto
      const fg = this.add.graphics();
      items.push(fg);
      const from = items.length - 1; // da qui il contenuto del fascicolo (si scorre se è più alto dello schermo)
      const L = x0 + IN, w = W - 2 * IN, y = y0 + IN;
      let end: number;
      if (spot === 'test') end = this.fillTest(items, L, y, w);
      // verticale (7 dicembre 2026): la colonna di sinistra (potenza, reparti, mappa; stanza del multiplayer) sta in cima al
      // fascicolo, che si scorre; prima sul telefono non c'era
      else if (spot === 'sandbox') end = this.fillSandbox(items, L, this.portrait ? this.fillSandboxArmy(items, L, y, w) + 14 : y, w);
      else if (spot === 'multi') end = this.fillMulti(items, L, this.portrait && this.mp ? this.fillMultiLobby(items, L, y, w) + 14 : y, w);
      else if (spot === 'mercato') end = this.fillShop(items, L, y, w);
      else if (spot === 'spedizione') end = this.fillExpedition(items, L, y, w);
      else if (spot === 'radar' && this.portrait) end = this.fillRadarPortrait(items, L, y, w);
      else end = this.fillLevels(items, spot as BuildingId, L, y, w);
      const ph = Math.min(H, end + IN - y0), radarSide = spot === 'radar' && !this.portrait;
      // più alto dello spazio (Nico, 2 dicembre 2026: "molta UI va sotto e non si può scrollare"): il fascicolo intero si scorre
      // con la rotella dentro il suo riquadro, e in fondo una sfumatura dice che c'è dell'altro
      const over = end + IN - (y0 + H);
      panel(fg, x0, y0, W, over > 4 ? end + IN - y0 : ph, radarSide ? 1.15 : undefined); // sopra il registro 3D: opaco
      if (over > 4) this.scrollPart(items, from, spot, x0, y0, W, H, over);
      if (radarSide) items.splice(1, 0, this.add.rectangle(x0, y0, W, ph, 0, 0).setOrigin(0).setInteractive()); // i tocchi non passano al registro
      if (spot === 'comando' && !this.portrait) this.fillCommand(items, x0 - 16); // livelli aperti: le potenze a sinistra
      if (radarSide) {
        // chiudere i livelli: una X dentro il pannello, come nelle schede della Ricerca (il tasto sotto finiva sulla scheda della
        // partita; Nico, 2 dicembre 2026: "ti si copre tutto")
        const xb = this.add.image(x0 + W - 22, y0 + 22, 'ic-ui-chiudi').setDisplaySize(16, 16).setTint(OPS.body).setInteractive({ useHandCursor: true })
          .on('pointerover', () => xb.setTint(OPS.text)).on('pointerout', () => xb.setTint(OPS.body))
          .on('pointerup', () => { this.radarLevels = false; this.preview = null; this.openPanel('radar'); });
        items.push(this.add.circle(x0 + W - 22, y0 + 22, 15, 0x05080d, 0.8), xb);
      }
      const pv = this.preview?.spot === spot ? this.preview.lvl : 0;
      if (pv && radarSide) {
        // Sala Radar: la foto della stanza a quel livello al posto del registro, finché l'anteprima è accesa
        const { height } = view(this), top = NAV_H;
        items.splice(0, 0, coverImage(this, this.roomPhoto('radar'), 0, top, x0 - 16, height - top, 0.5), fade(this, 0, top, x0 - 16, 140, 0x05080d, 0.85, 0));
      }
      if (pv && spot !== 'comando') items.push(caps(this, PAD + 16, view(this).height - PAGE_BM - this.safe.bottom - 34, `Preview, level ${pv}`, 14, 0x5c98e8, '700'));
      // Centro di Comando (Nico: "cosa ha senso avere dove"): a sinistra, sulla foto, la potenza che guidi e la tua forza;
      // a destra restano solo i livelli
      if ((spot === 'sandbox' || spot === 'multi' && this.mp) && !this.portrait) {
        const lx = PAD + 12, ly = NAV_H + PAGE_HEAD + 8, lw = Math.min(spot === 'multi' ? 460 : 640, x0 - 24 - lx), lg = this.add.graphics();
        items.unshift(lg); // sotto i contenuti
        const lfrom = items.length;
        const ey = spot === 'multi' ? this.fillMultiLobby(items, lx + IN, ly + IN, lw - 2 * IN) : this.fillSandboxArmy(items, lx + IN, ly + IN, lw - 2 * IN);
        // anche questa colonna si scorre se esce dallo schermo (test del 2 dicembre 2026: a 1024×640 le carte finivano sotto il bordo)
        const lh = y0 + H - ly, lover = ey + IN - (ly + lh);
        if (lover > 4) this.scrollPart(items, lfrom, `${spot}:left`, lx, ly, lw, lh, lover);
        // i due pannelli finiscono alla stessa altezza
        panel(lg, lx, ly, lw, Math.min(lh, spot === 'sandbox' ? Math.max(ey + IN, y0 + Math.min(H, end + IN - y0)) - ly : ey + IN - ly));
      }
    }
    this.panel = this.add.container(0, 0, items).setDepth(40);
    if (fresh) {
      this.panel.setAlpha(0).setY(8);
      this.tweens.add({ targets: this.panel, alpha: 1, y: 0, duration: 170, ease: 'Quad.easeOut' });
    }
  }

  /** Il contenuto da `from` in poi si scorre con la rotella dentro il riquadro x,y,w,h; in fondo una sfumatura dice che c'è dell'altro. */
  private scrollPart(items: Phaser.GameObjects.GameObject[], from: number, key: string, x: number, y: number, w: number, h: number, over: number) {
    const part = items.splice(from, items.length - from);
    const sc = this.add.container(0, 0, part);
    sc.setMask(this.make.graphics({}, false).fillRect(x - 12, y, w + 24, h).createGeometryMask());
    const hint = fade(this, x, y + h - 46, w, 46, 0x05080d, 0, 0.9);
    const place = (v: number) => { sc.y = Phaser.Math.Clamp(v, -over, 0); this.panelScroll.set(key, -sc.y); hint.setVisible(sc.y > -over + 2); };
    place(-(this.panelScroll.get(key) ?? 0));
    const wheel = (ptr: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const z = this.cameras.main.zoom, px = ptr.x / z, py = ptr.y / z;
      if (px >= x && px <= x + w && py >= y && py <= y + h) place(sc.y - dy);
    };
    this.panelWheels.push(wheel);
    this.input.on('wheel', wheel);
    // col dito (telefono, 3 dicembre 2026): si trascina il fascicolo, non c'è la rotella
    const drag = (ptr: Phaser.Input.Pointer) => {
      if (!ptr.isDown) return;
      const z = this.cameras.main.zoom, px = ptr.x / z, py = ptr.y / z;
      if (px >= x && px <= x + w && py >= y && py <= y + h) place(sc.y + (ptr.y - ptr.prevPosition.y) / z);
    };
    this.panelDrags.push(drag);
    this.input.on('pointermove', drag);
    items.splice(from, 0, sc, hint);
  }

  /**
   * Livelli della stanza: a cosa serve, la funzione della stanza (Arsenale: l'albero), i livelli (spunta = fatto, cantiere = in
   * costruzione, freccia = prossimo, lucchetto = più avanti), poi subito sotto costo e tasto, oppure l'avanzamento del cantiere.
   */
  private fillLevels(items: Phaser.GameObjects.GameObject[], spot: BuildingId, L: number, y: number, w: number): number {
    const p = this.profile, T = buildingText[spot], lvl = p.buildings[spot], n = T.levels.length, now = Date.now();
    if (spot === 'comando' && this.portrait) y = this.fillPower(items, L, y, w); // in orizzontale la potenza sta a sinistra
    const c = p.construction, building = c?.id === spot, next = nextLevel(p, spot);
    const desc = body(this, L, y, T.desc, 13, OPS.text, w);
    items.push(desc);
    y = desc.y + desc.height + 18;
    if (spot === 'deposito') {
      // quanto è pieno adesso: una barra per risorsa (prima si leggeva solo la capienza dei livelli)
      const cap = stashCap(p), fin = Number.isFinite(cap);
      y = this.head(items, L, y, w, 'Stock now', fin ? `capacity ${cap.toLocaleString('en-US')} per resource` : 'no limit');
      RESOURCES.forEach((r, i) => {
        const ry = y + i * 26, v = p.stash[r], full = fin && v >= cap;
        items.push(resIcon(this, r, L + 9, ry + 8, 16), label(this, L + 26, ry + 8, RESOURCE_INFO[r].name, OPS.body, 10).setOrigin(0, 0.5),
          label(this, L + w, ry + 8, fin ? `${v.toLocaleString('en-US')} / ${cap.toLocaleString('en-US')}` : String(v), full ? OPS.loss : OPS.text, 10).setOrigin(1, 0.5));
        this.bar(items, L + 110, ry + 6, w - 230, fin ? v / cap : 1, full ? OPS.loss : RESOURCE_INFO[r].color);
      });
      y += RESOURCES.length * 26 + 14;
    }
    // i livelli in colonna, ognuno con cosa dà (Nico, 29 novembre 2026: "gli upgrade non hanno neanche le cose"): fatti con la
    // spunta, il prossimo acceso con la cornice, i successivi spenti; un filo li lega
    const tg = this.add.graphics();
    items.push(tg);
    const rowH = (txt: string) => (levelParts(txt)[1] ? 44 : 30);
    let ly = y;
    T.levels.forEach((txt, i) => {
      const [nm, eff] = levelParts(txt), done = i < lvl, nxt = i === lvl, rh = rowH(txt), my = ly + 14;
      if (nxt) tg.fillStyle(0xffffff, 0.06).fillRect(L - 8, ly - 2, w + 16, rh).lineStyle(1.5, building ? PALETTE.allerta : 0xffffff, 0.8).strokeRect(L - 8, ly - 2, w + 16, rh);
      if (i < n - 1) tg.lineStyle(2, done ? OPS.gain : OPS.edge, done ? 0.7 : 0.3).lineBetween(L + 10, my + 11, L + 10, my + rh - 11);
      if (done) tg.fillStyle(OPS.gain, 1).fillCircle(L + 10, my, 10);
      else tg.lineStyle(1.5, nxt ? (building ? PALETTE.allerta : 0xffffff) : OPS.label, nxt ? 1 : 0.5).strokeCircle(L + 10, my, 10);
      items.push(done ? icon(this, 'ui-spunta', L + 10, my, 11, 0x0a0d10) : label(this, L + 10, my, String(i + 1), nxt ? OPS.text : OPS.label, 10).setOrigin(0.5));
      items.push(fit(heading(this, L + 30, my, nm, 14, done ? OPS.body : nxt ? OPS.text : OPS.label).setOrigin(0, 0.5), w - 100));
      if (eff) items.push(fit(label(this, L + 30, my + 18, eff, done ? OPS.body : nxt ? OPS.text : OPS.label, 10).setOrigin(0, 0.5), w - 34));
      const tag = done && i === lvl - 1 ? ['Now', OPS.gain] : nxt ? [building ? 'Building' : 'Next', building ? PALETTE.allerta : OPS.text] : null;
      if (tag) items.push(caps(this, L + w, my, tag[0] as string, 10, tag[1] as number, '700').setOrigin(1, 0.5));
      // clic = la stanza a quel livello nella foto grande, anche se bloccato; di nuovo clic = torna com'è adesso
      const seen = this.preview?.spot === spot && this.preview.lvl === i + 1;
      if (seen) tg.lineStyle(2, 0x5c98e8, 1).strokeRect(L - 8, ly - 2, w + 16, rh); // azzurro del Lume
      items.push(this.add.zone(L - 8, ly - 2, w + 16, rh).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.preview = seen ? null : { spot, lvl: i + 1 };
        this.openPanel(spot);
      }));
      ly += rh;
    });
    items.push(label(this, L, ly + 4, 'Click a level to see the room at that level', OPS.label, 10));
    ly += 18;
    y = ly + 14;
    // Pagina pensata per una cosa sola, migliorare la stanza (Nico: "ogni UI per il suo caso d'uso"): in testa il prossimo
    // livello e cosa dà, sotto cosa serve con spunte (risorse, cantiere, Comando), il tasto che dice cosa manca; in fondo la
    // storia dei livelli, piccola.
    const why = (block: string | null): string => {
      if (block === 'busy') return `Construction busy: ${buildingText[c!.id].name}`;
      if (block === 'comando') return `Needs Command Center lv. ${lvl}`;
      if (block === 'cost' && next) {
        const miss = RESOURCES.filter((r) => p.stash[r] < next.cost[r]).map((r) => `${next.cost[r] - p.stash[r]} ${RESOURCE_INFO[r].name.toLowerCase()}`);
        return `Missing ${miss.join(', ')}`;
      }
      return '';
    };
    if (building) {
      const total = BALANCE.camp.buildings[spot][lvl].timeSec * 1000, cost = rushCost(c!.until, now), fast = rushable(c!.until, now), ok = fast && p.stash.metallo >= cost;
      items.push(label(this, L, y, `Under construction, level ${lvl + 1}`, PALETTE.allerta, 11));
      y += 22;
      this.bar(items, L, y, w, 1 - (c!.until - now) / total, PALETTE.allerta);
      items.push(tech(this, L, y + 14, fmtTime(c!.until - now), 26, PALETTE.allerta));
      y += 56;
      items.push(this.btn(fast ? `FINISH NOW: ${cost} METAL` : 'CAN BE FINISHED WITH METAL UNDER 60 MIN', L, y, w, ok, () => {
        if (!rush(p, 'construction', Date.now())) return;
        analytics.design(['mercato', 'accelera', 'construction'], cost);
        saveProfile(p);
        this.closePanel();
        this.settleAll(false);
      }, 13, true));
      y += 64;
    } else if (next) {
      const block = buildBlock(p, spot);
      // cosa serve per il livello acceso sopra: una riga per requisito, spunta verde o croce rossa
      y = this.head(items, L, y, w, lvl ? `To reach level ${lvl + 1}` : 'To build it');
      const req: [boolean, string, Phaser.GameObjects.GameObject | null, string][] = RESOURCES.filter((r) => next.cost[r] > 0).map((r) =>
        [p.stash[r] >= next.cost[r], `${next.cost[r].toLocaleString('en-US')} ${RESOURCE_INFO[r].name.toLowerCase()}`, resIcon(this, r, L + 38, 0, 16), `you have ${p.stash[r].toLocaleString('en-US')}`]);
      req.push([!p.construction, 'Construction free', null, p.construction ? buildingText[p.construction.id].name : '']);
      if (block === 'comando') req.push([false, `Command Center lv. ${lvl}`, null, '']);
      req.forEach(([ok, txt, ic, side], i) => {
        const ry = y + i * 30 + 10;
        items.push(icon(this, ok ? 'ui-spunta' : 'ui-chiudi', L + 10, ry, 14, ok ? OPS.gain : OPS.loss));
        if (ic) items.push((ic as Phaser.GameObjects.Image).setY(ry));
        items.push(heading(this, L + (ic ? 54 : 30), ry, txt, 14, ok ? OPS.text : OPS.loss).setOrigin(0, 0.5),
          label(this, L + w, ry, side, OPS.label, 10).setOrigin(1, 0.5));
      });
      const ty = y + req.length * 30 + 10;
      items.push(icon(this, 'ui-tempo', L + 10, ty, 13, OPS.label), label(this, L + 30, ty, `Duration ${fmtTime(next.timeSec * 1000)}`, OPS.label, 10).setOrigin(0, 0.5));
      y += req.length * 30 + 42;
      items.push(this.btn(block ? why(block) : `${lvl ? 'UPGRADE' : 'BUILD'}, ${fmtTime(next.timeSec * 1000)}`, L, y, w, !block, () => {
        if (!startBuild(p, spot, Date.now())) return;
        analytics.design(['accampamento', 'costruisci', spot], lvl + 1);
        analytics.resources('sink', next.cost, 'edificio', spot);
        saveProfile(p);
        this.closePanel();
        this.redrawSpot(spot as MapSpot);
        this.updateStash();
        this.toast(`Construction started: ${T.name}`, PALETTE.carta);
      }, block ? 12 : 16, true));
      y += 64;
    } else {
      items.push(icon(this, 'ui-spunta', L + 10, y + 12, 16, OPS.gain), heading(this, L + 30, y + 12, 'Maximum level reached', 16, OPS.gain).setOrigin(0, 0.5));
      y += 44;
    }
    return y;
  }

  /**
   * Estrazione (stanza della base), pensata per tre momenti (Nico: "ogni UI per il suo caso d'uso"): squadre pronte = scegli
   * una delle tre missioni (carte con durata grande e bottino atteso per risorsa) e PARTI; fuori = tempo che manca grande con
   * la barra; di ritorno = il bottino con le foto delle risorse e RITIRA.
   */
  private fillExpedition(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const p = this.profile, now = Date.now(), T = buildingText.spedizione, e = p.expedition;
    const away = !!e && e.until > now, back = !!e && !away, kindNow: ExpeditionKind = e?.kind ?? this.expKind;
    const dur = (sec: number) => (sec >= 3600 ? `${Math.round(sec / 3600)} h` : `${Math.round(sec / 60)} min`);
    if (away) {
      const total = expeditionTimeSec(p, kindNow) * 1000;
      items.push(label(this, L, y, `On a mission, ${T.kinds[kindNow]}`, OPS.label, 11), tech(this, L, y + 20, fmtTime(e!.until - now), 52, PALETTE.allerta));
      this.bar(items, L, y + 92, w, 1 - (e!.until - now) / total, PALETTE.allerta);
      const t = body(this, L, y + 110, 'The teams come back on their own. Extractions never block campaigns: you can play meanwhile.', 13, OPS.body, w);
      items.push(t);
      return t.y + t.height;
    }
    if (back) {
      items.push(label(this, L, y, `Back, ${T.kinds[kindNow]}`, OPS.gain, 11), heading(this, L, y + 18, 'Mission spoils', 22));
      const cw = (w - 2 * 12) / 3;
      RESOURCES.forEach((r, i) => {
        const x = L + i * (cw + 12);
        items.push(resPhoto(this, r, x + cw / 2, y + 100, 70), tech(this, x + cw / 2, y + 150, `+${e!.reward[r]}`, 24, OPS.gain).setOrigin(0.5),
          label(this, x + cw / 2, y + 174, RESOURCE_INFO[r].name, OPS.label, 10).setOrigin(0.5));
      });
      items.push(this.btn('COLLECT', L, y + 200, w, true, () => {
        const got = collectExpedition(p, Date.now());
        if (!got) return;
        analytics.design(['spedizione', 'ritira', kindNow]);
        analytics.resources('source', got, 'spedizione', kindNow);
        saveProfile(p);
        this.redrawSpot('spedizione');
        this.updateStash();
        this.openPanel(this.panelSpot ?? 'mercato');
        this.toast(`+${got.metallo} metal, +${got.benzina} fuel, +${got.cibo} food`, PALETTE.radioattivo);
      }, 18, true));
      return y + 244;
    }
    const d = label(this, L, y, 'One team at a time, it comes back on its own: you can play meanwhile.', OPS.label, 10);
    items.push(d);
    y += 24;
    // le tre missioni: carte cliccabili, la scelta ha il filo bianco
    const ch = 84;
    EXPEDITIONS.forEach((kind: ExpeditionKind, i) => {
      const ry = y + i * (ch + 8), on = kind === kindNow, E = BALANCE.camp.expeditions[kind], cost = expeditionCost(kind), short = cost > p.stash.cibo;
      const r = this.add.rectangle(L, ry, w, ch, OPS.row, on ? 0.9 : 0.55).setOrigin(0).setStrokeStyle(on ? 2 : 1, on ? 0xffffff : OPS.edge, on ? 1 : 0.3)
        .setInteractive({ useHandCursor: true }).on('pointerup', () => { this.expKind = kind; this.openPanel(this.panelSpot ?? 'mercato'); });
      items.push(r, heading(this, L + 16, ry + 22, T.kinds[kind], 17).setOrigin(0, 0.5),
        tech(this, L + w - 16, ry + 22, dur(expeditionTimeSec(p, kind)), 22).setOrigin(1, 0.5),
        label(this, L + w - 16, ry + 46, cost ? `costs ${cost} food` : 'free', short ? OPS.loss : OPS.label, 10).setOrigin(1, 0.5));
      // bottino atteso: icona e intervallo per risorsa
      let bx = L + 16;
      for (const res of RESOURCES) {
        const [lo, hi] = E[res];
        items.push(resIcon(this, res, bx + 8, ry + 66, 16));
        const t = label(this, bx + 22, ry + 66, `${lo}–${hi}`, OPS.body, 11).setOrigin(0, 0.5);
        items.push(t);
        bx = t.x + t.width + 22;
      }
    });
    y += EXPEDITIONS.length * (ch + 8) + 8;
    const cost = expeditionCost(kindNow), ok = p.stash.cibo >= cost;
    items.push(this.btn(ok ? `DEPART: ${T.kinds[kindNow].toUpperCase()}, ${dur(expeditionTimeSec(p, kindNow))}` : `Missing ${cost - p.stash.cibo} food`, L, y, w, ok, () => {
      if (!startExpedition(p, kindNow, Date.now())) return;
      analytics.design(['spedizione', 'parti', kindNow]);
      saveProfile(p);
      this.redrawSpot('spedizione');
      this.updateStash();
      this.openPanel(this.panelSpot ?? 'mercato');
      this.toast('The teams are leaving. They will come back with whatever they find.', PALETTE.carta);
    }, ok ? 16 : 12, true));
    return y + 44;
  }


  /** Mercato: scambi tra risorse, rifornimenti per la prossima campagna, lavori finiti subito. Solo risorse di gioco. */
  // nell'app (iPhone, Android) niente STORE né saldo delle Gemme: si vendono solo col pagamento dello store (Nico, 8 dicembre 2026)
  private shopTab: 'store' | 'skins' | 'supply' = isStoreApp ? 'supply' : 'store';

  /**
   * Mercato in orizzontale: due schede sotto il titolo (Nico, 28 novembre 2026: "metti le gemme e migliora il mercato, copialo
   * da altri giochi"). NEGOZIO alla Call of Duty / Clash: in evidenza, offerte del giorno, Gemme, estetica (bozza, acquisti
   * finti tranne i pacchetti di Gemme quando gli acquisti sono attivi). RIFORNIMENTI: Deposito, scambi, Estrazione, rifornimenti.
   */
  private fillShop(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    if (this.portrait) return this.fillSupply(items, L, y, w);
    let tx = L;
    const tabs = ([['store', 'STORE'], ['skins', 'MAP SKINS'], ['supply', 'SUPPLY']] as const).filter(([k]) => k !== 'store' || !isStoreApp);
    for (const [k, name] of tabs) {
      const on = this.shopTab === k, t = tech(this, tx, y + 12, name, 15, on ? OPS.text : OPS.label).setLetterSpacing(2).setOrigin(0, 0.5);
      items.push(t);
      if (on) items.push(this.add.rectangle(tx, y + 28, t.width, 2, 0xffffff).setOrigin(0));
      else items.push(this.add.rectangle(tx - 8, y - 6, t.width + 16, 36, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => t.setColor(hex(OPS.text))).on('pointerout', () => t.setColor(hex(OPS.label)))
        .on('pointerup', () => { this.shopTab = k; this.openPanel('mercato'); }));
      tx += t.width + 36;
    }
    // saldo delle Gemme a destra delle schede
    const bal = this.lume.balance;
    if (!Capacitor.isNativePlatform() && gemsOn) {
      const gb = heading(this, L + w, y + 12, bal === null ? 'Gems' : `${bal} Gems`, 15, 0x9fd0f5).setOrigin(1, 0.5);
      items.push(gb, lineIcon(this, 'sparkles', gb.x - gb.width - 14, y + 12, 18, 0x9fd0f5));
    }
    y += 48;
    return this.shopTab === 'store' ? this.fillStore(items, L, y, w) : this.shopTab === 'skins' ? this.fillSkins(items, L, y, w) : this.fillSupply(items, L, y, w);
  }

  /** Acquisti spenti (nell'app o senza server): si dice e basta. */
  /**
   * Scheda grande di un oggetto del Mercato (Nico, 4 dicembre 2026: "clicchi Metal Crate, boom, immagine grande, ti spiega cosa
   * ricevi e cosa vuol dire; comprarle così magari spaventa"): foto a sinistra, a destra cosa ricevi, a cosa serve e il prezzo.
   * Si compra solo dal tasto qui; ESC, la X o il clic fuori chiudono.
   */
  private sheet: Phaser.GameObjects.Container | null = null;
  private sheetClose: (() => void) | null = null;
  private offerSheet(c: { pic: string; title: string; price: string; buy: () => void; gets?: string[]; desc?: string; line?: string; action?: string }) {
    this.sheet?.destroy();
    const { width, height } = view(this), W = Math.min(980, width - 64), H = Math.min(560, height - NAV_H - 64);
    const x0 = (width - W) / 2, y0 = NAV_H + (height - NAV_H - H) / 2, IW = Math.round(W * 0.56), P = 28, tx = IW + P, tw = W - IW - 2 * P;
    const veil = this.add.rectangle(0, 0, width, height, 0x020407, 0.78).setOrigin(0).setInteractive();
    const g = this.add.graphics().fillStyle(0x070b10, 0.98).fillRect(x0, y0, W, H);
    const img = coverImage(this, this.textures.exists(c.pic) ? c.pic : 'room-mercato', x0, y0, IW, H, 0.5);
    const edge = fade(this, x0 + IW - 90, y0, 92, H, 0x070b10, 0, 1, 'h'); // fino a 2 px oltre la foto: niente riga chiara sul taglio
    let y = y0 + P;
    const title = heading(this, x0 + tx, y, c.title, 30).setWordWrapWidth(tw);
    y += title.height + 22;
    const parts: Phaser.GameObjects.GameObject[] = [veil, g, img, edge, title];
    const section = (name: string) => { const t = label(this, x0 + tx, y, name.toUpperCase(), OPS.label, 11); parts.push(t); y += 20; };
    if (c.gets?.length) {
      section('What you get');
      for (const it of c.gets) { const t = body(this, x0 + tx, y, it, 16, OPS.text, tw); parts.push(t); y += t.height + 6; }
      y += 16;
    }
    if (c.desc) {
      section('What it is for');
      const t = body(this, x0 + tx, y, c.desc, 14, OPS.body, tw);
      parts.push(t);
      y += t.height + 16;
    }
    // prezzo e acquisto in basso a destra; preso o già tuo = tasto spento
    const off = c.price === 'TAKEN' || c.price === 'OWNED', free = c.price === 'FREE', gems = c.price.endsWith('GEMS');
    const bw = tw, bh = 48, bx = x0 + tx, byy = y0 + H - P - bh;
    const pb = this.add.rectangle(bx, byy, bw, bh, off ? 0x2a3138 : free ? OPS.gain : OPS.cta).setOrigin(0);
    const what = c.action ?? (off ? c.price : gems ? `BUY FOR ${c.price.replace(' GEMS', '')}` : free ? 'TAKE IT' : `BUY FOR ${c.price}`);
    const pt = caps(this, bx + bw / 2 + (gems && !off ? 12 : 0), byy + bh / 2, what, 16, off ? OPS.label : 0x0b1622, '700').setOrigin(0.5);
    parts.push(pb, pt);
    if (gems && !off) parts.push(lineIcon(this, 'sparkles', pt.x + pt.width / 2 + 16, byy + bh / 2, 20, 0x2f7fc0));
    // bordo per ultimo, sopra la foto (Nico, 4 dicembre 2026: "la linea del box arriva e l'immagine ci va sopra")
    parts.push(this.add.graphics().lineStyle(1, OPS.edge, 0.6).strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1));
    // dietro la scheda la pagina si sfoca (Nico: "quando apri una cosa, dietro si sfuma o si sfoca")
    const behind = [this.panel, this.page].filter((o): o is Phaser.GameObjects.Container => !!o?.active);
    const blurs = behind.map((o) => o.postFX?.addBlur(1, 2, 2, 1.2, 0xffffff, 4));
    const close = () => {
      this.sheet?.destroy(); this.sheet = null; this.sheetClose = null;
      behind.forEach((o, i) => { const b = blurs[i]; if (o.active && b) o.postFX.remove(b); });
    };
    const x = lineIcon(this, 'close', x0 + W - 22, y0 + 22, 20, OPS.text);
    const xHit = this.add.rectangle(x0 + W - 22, y0 + 22, TOUCH ? 52 : 40, TOUCH ? 52 : 40, 0xffffff, 0.001) // col dito più grande (feedback, 8 dicembre 2026).setInteractive({ useHandCursor: true }).on('pointerup', close);
    parts.push(x, xHit);
    veil.on('pointerup', (p: Phaser.Input.Pointer) => { if (p.x < x0 || p.x > x0 + W || p.y < y0 || p.y > y0 + H) close(); });
    if (!off) pb.setInteractive({ useHandCursor: true }).on('pointerup', () => { close(); c.buy(); });
    this.sheet = this.add.container(0, 0, parts).setDepth(70).setAlpha(0);
    this.sheetClose = close;
    this.tweens.add({ targets: this.sheet, alpha: 1, duration: 160 });
  }

  private fakeBuy(what: string) {
    buzz(8);
    this.toast(`${what.toUpperCase()}\nPurchases are not available here.`, PALETTE.carta);
  }

  /**
   * Negozio: in evidenza e offerte del giorno in alto, Gemme ed estetica sotto. Fatto per invogliare come i negozi di Call of
   * Duty e Clash (Nico, 28 novembre 2026: "rendi il mercato più attraente per comprare"): foto grandi, prezzo barrato e sconto,
   * quantità di Gemme in grande col bonus, nastri BEST VALUE, regalo gratis che pulsa, luce che passa sull'offerta in evidenza.
   */
  private storeSeen = false;
  private fillStore(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    if (!this.storeSeen) { this.storeSeen = true; analytics.design(['store', 'view']); } // imbuto d'acquisto: negozio visto (una volta per visita)
    const { height } = view(this), now = Date.now(), S = storeText, gap = 12, GEM = 0x9fd0f5;
    // carte mai più basse di così (telefono: si accavallavano i titoli; il fascicolo poi si scorre)
    const bottom = height - PAGE_BM - this.safe.bottom - IN - 8, avail = bottom - y, rowA = Math.max(140, Math.round((avail - 64) * 0.5)), rowB = Math.max(130, avail - 64 - rowA);
    const left = (ms: number) => { const m = Math.max(1, Math.floor(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d}d ${h}h` : `${h}h ${m % 60}m`; };
    type Card = { x: number; y: number; w: number; h: number; pic: string; title: string; line?: string; price: string; buy: () => void;
      badge?: string; badgeColor?: number; old?: string; amount?: string; tsize?: number; shine?: boolean; lift?: boolean;
      gets?: string[]; desc?: string };
    const card = (c: Card) => {
      const { x, y: cy, w: cw, h: ch } = c, free = c.price === 'FREE', gems = c.price.endsWith('GEMS');
      // lift: la foto sta nella parte alta della carta (le gemme non finiscono nel buio sotto, Nico)
      const img = coverImage(this, this.textures.exists(c.pic) ? c.pic : 'room-mercato', x, cy, cw, c.lift ? Math.round(ch * 0.72) : ch, 0.5).setTint(0xd0d8de);
      const g = this.add.graphics();
      const paint = (on: boolean) => {
        g.clear();
        g.fillGradientStyle(0x05080d, 0x05080d, 0x05080d, 0x05080d, 0, 0, 0.96, 0.96).fillRect(x, cy + ch * 0.38, cw, ch * 0.62);
        g.lineStyle(on ? 2 : 1, on ? 0xffffff : OPS.edge, on ? 1 : 0.35).strokeRect(x + 0.5, cy + 0.5, cw - 1, ch - 1);
        img.setTint(on ? 0xffffff : 0xd0d8de);
      };
      paint(false);
      items.push(img, g);
      // luce che passa sulla carta (solo l'offerta in evidenza): una fascia chiara che scorre da sinistra a destra
      if (c.shine) {
        const sh = this.add.graphics(), o = { t: -0.3 };
        items.push(sh);
        this.tweens.add({ targets: o, t: 1.3, duration: 1400, repeat: -1, repeatDelay: 2600, ease: 'Sine.easeInOut', onUpdate: () => {
          sh.clear();
          const bw = cw * 0.22, bx = x + o.t * cw, x0 = Math.max(x, bx - bw / 2), x1 = Math.min(x + cw, bx + bw / 2);
          if (x1 > x0) sh.fillGradientStyle(0xffffff, 0xffffff, 0xffffff, 0xffffff, 0.1, 0.1, 0.1, 0.1).fillRect(x0, cy, x1 - x0, ch);
        } });
      }
      // tasto del prezzo: bianco pieno; FREE verde che pulsa; le Gemme con la loro icona
      const by = cy + ch - 44, bw = cw - 20;
      const pb = this.add.rectangle(x + 10, by, bw, 34, free ? OPS.gain : OPS.cta).setOrigin(0);
      const pt = caps(this, x + cw / 2 + (gems ? 10 : 0), by + 17, gems ? c.price.replace(' GEMS', '') : c.price, 14, 0x0b1622, '700').setOrigin(0.5);
      items.push(pb, pt);
      if (gems) items.push(lineIcon(this, 'sparkles', pt.x - pt.width / 2 - 16, by + 17, 18, 0x2f7fc0)); // blu come le Gemme (Nico: quella scura stonava)
      if (free) this.tweens.add({ targets: pb, alpha: 0.7, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // titolo e riga sopra il tasto; per le Gemme la quantità in grande
      let ty = by - 12;
      if (c.line) {
        const ln = fit(label(this, x + 12, ty, c.line, c.badgeColor && c.amount ? OPS.gain : OPS.body, 10).setOrigin(0, 1), cw - 24);
        items.push(ln);
        ty -= 18;
      }
      let textTop: number;
      if (c.amount) {
        const am = tech(this, x + 34, ty, c.amount, 26, OPS.text).setOrigin(0, 1);
        items.push(am, lineIcon(this, 'sparkles', x + 20, ty - am.height / 2, 18, GEM));
        textTop = ty - am.height;
      } else {
        const tt = fit(heading(this, x + 12, ty, c.title, c.tsize ?? 15).setOrigin(0, 1), cw - 24);
        items.push(tt);
        textTop = ty - tt.displayHeight;
      }
      // prezzo di prima barrato, sopra il tasto a destra
      if (c.old) {
        const ot = label(this, x + cw - 12, ty - 4, c.old, OPS.label, 11).setOrigin(1, 1);
        items.push(ot, this.add.rectangle(ot.x - ot.width - 2, ot.y - ot.height / 2, ot.width + 4, 1.5, OPS.loss).setOrigin(0, 0.5));
      }
      if (c.badge) {
        // carta bassa (finestra piccola, test del 2 dicembre 2026 a 1024×576): il nastro copriva il nome o le Gemme, allora più
        // piccolo e attaccato al bordo; se non c'è posto nemmeno così, niente nastro
        const b = caps(this, x + 12, cy + 12, c.badge, 11, 0x0b1622, '700');
        if (cy + 6 + b.height + 12 > textTop - 2) {
          b.setFontSize(9).setPosition(x + 8, cy + 4);
          if (cy + 2 + b.height + 6 > textTop - 2) b.destroy();
          else items.push(this.add.rectangle(x, cy + 1, b.width + 16, b.height + 6, c.badgeColor ?? GEM).setOrigin(0), b);
        } else items.push(this.add.rectangle(x, cy + 6, b.width + 24, b.height + 12, c.badgeColor ?? GEM).setOrigin(0), b);
      }
      items.push(this.add.rectangle(x, cy, cw, ch, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false)).on('pointerup', () => this.offerSheet(c)));
    };
    // riga 1: in evidenza (fine settimana) | offerte del giorno (si rinnovano a mezzanotte)
    const fw = Math.round(w * 0.4), dx = L + fw + gap * 2, dw = L + w - dx;
    // niente prezzo "prima" barrato né scadenza (1 dicembre 2026, Nico: un prezzo precedente inventato è vietato in UE): la Cassa
    // non scade, si compra una volta sola per account
    const mid = new Date(now); mid.setHours(24, 0, 0, 0);
    let yy = this.head(items, L, y, fw, 'Featured', 'Once per account', PALETTE.allerta);
    const F = S.featured;
    card({ x: L, y: yy, w: fw, h: rowA, pic: F.image, title: F.title, line: F.items.join(', '), price: F.price, gets: F.items, desc: F.desc,
      buy: () => (premiumOn ? void this.lumeBuy(F.pack as PackId) : this.fakeBuy(F.title)),
      tsize: 22, shine: true });
    this.head(items, dx, y, dw, 'Daily offers', `New in ${left(+mid - now)}`, PALETTE.allerta);
    const day = Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);
    // senza Gemme resta solo il regalo del giorno (gratis): le altre offerte si pagavano in Gemme
    const offers = gemsOn ? [S.daily[0], ...[1, 2, 3].map((k) => S.daily[1 + ((day + k) % (S.daily.length - 1))])] : [S.daily[0]];
    const ow = (dw - gap * (offers.length - 1)) / offers.length;
    const done = (id: string) => !!this.profile.daily?.[offerKey(id)];
    offers.forEach((o, i) => card({ x: dx + i * (ow + gap), y: yy, w: ow, h: rowA, pic: o.image, title: o.title, line: o.line, price: done(o.id) ? 'TAKEN' : o.price, gets: [o.line], desc: o.desc,
      buy: () => (done(o.id) ? undefined : premiumOn ? void this.lumeSpend({ item: 'offer', id: o.id }) : this.fakeBuy(o.title)), badge: i === 0 && !done(o.id) ? 'GIFT' : '', lift: true }));
    if (!gemsOn) return yy + rowA; // Gemme ed estetica a Gemme accantonate (9 dicembre 2026)
    // riga 2: Gemme | estetica
    const y2 = yy + rowA + 18, gw = S.cosmetics.length ? Math.round(w * 0.6) : w, cx0 = L + gw + gap * 2, cw2 = L + w - cx0;
    yy = this.head(items, L, y2, gw, 'Gems', 'Finish timers, resource packs, cosmetics');
    const pw = (gw - gap * (S.packs.length - 1)) / S.packs.length;
    S.packs.forEach((k, i) => {
      const real = premiumOn && k.pack, pic = this.textures.exists(k.image) ? k.image : 'gem-3';
      card({ x: L + i * (pw + gap), y: yy, w: pw, h: rowB, pic, title: `${k.gems.toLocaleString('en-US')} Gems`, amount: k.gems.toLocaleString('en-US'), line: k.bonus ? `+${k.bonus}% BONUS` : 'Starter pack',
        gets: [`${k.gems.toLocaleString('en-US')} Gems${k.bonus ? `, ${k.bonus}% more than the base price` : ''}`], desc: S.packsDesc,
        badgeColor: k.bonus ? GEM : undefined, price: k.price, lift: true,
        buy: () => (real ? void this.lumeBuy(k.pack as PackId) : this.fakeBuy(`${k.gems} Gems`)), badge: i === 2 ? 'BEST VALUE' : i === S.packs.length - 1 ? 'MOST GEMS' : '' });
    });
    if (!S.cosmetics.length) return yy + rowB; // estetica non in vendita: le Gemme prendono tutta la riga
    this.head(items, cx0, y2, cw2, 'Cosmetics');
    const cs = S.cosmetics, kw = (cw2 - gap * (cs.length - 1)) / cs.length;
    const owned = this.profile.cosmetics ?? [];
    cs.forEach((c, i) => card({ x: cx0 + i * (kw + gap), y: yy, w: kw, h: rowB, pic: c.image, title: c.title, line: c.line,
      price: owned.includes(c.id) ? 'OWNED' : c.price,
      buy: () => (owned.includes(c.id) ? undefined : premiumOn ? void this.lumeSpend({ item: 'cosmetic', id: c.id }) : this.fakeBuy(c.title)),
      badge: owned.includes(c.id) ? '' : i === 0 ? 'NEW' : '', lift: true }));
    return yy + rowB;
  }

  /**
   * Skin della mappa (Nico, 28 novembre 2026: "skin della mappa con stili diversi, mega retro, mega techno; più in là, intanto
   * prepara lo spazio con gli stili e le idee"): una carta per stile con la sua tavolozza e cosa cambia. Non in vendita.
   */
  private fillSkins(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const { height } = view(this), skins = storeText.mapSkins, cols = Math.ceil(skins.length / 2), gap = 14; // sempre due file
    const cw = (w - gap * (cols - 1)) / cols, ch = Math.floor((height - PAGE_BM - this.safe.bottom - IN - 8 - y - 40 - gap) / 2);
    // si sceglie con un clic (Nico, 29 novembre 2026: "le skin della mappa"); vale dalla partita successiva
    const cur = mapSkinId(), pick = (id: MapSkinId) => { setMapSkin(id); this.toast('MAP STYLE: FROM YOUR NEXT MATCH', PALETTE.radioattivo); this.openPanel('mercato'); };
    // in vendita con le Gemme (Nico, 1 dicembre 2026); senza acquisti attivi (app, prova in locale) si scelgono liberamente
    const owned = this.profile.cosmetics ?? [], has = (id: string) => !premiumOn || !gemsOn || owned.includes(`skin:${id}`);
    items.push(label(this, L, y, premiumOn && gemsOn ? 'Change how the whole map looks. Buy a style once with Gems, then equip it whenever you want: it applies from your next match.' : 'Change how the whole map looks. Equip a style whenever you want: it applies from your next match.', OPS.body, 12));
    items.push(this.btn(cur === 'classic' ? 'CLASSIC MAP: EQUIPPED' : 'USE THE CLASSIC MAP', L + w - 220, y - 8, 220, cur !== 'classic', () => pick('classic'), 11));
    y += 30;
    skins.forEach((k, i) => {
      const on = cur === k.id;
      const x = L + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap), col = k.colors.map((c) => parseInt(c.slice(1), 16));
      const g = this.add.graphics();
      // anteprima vera: la carta del gioco con quella skin (src/assets/img/skins); senza foto, il disegno coi colori della tavolozza
      const shot = this.textures.exists(`skin-${k.id}`);
      if (shot) items.push(coverImage(this, `skin-${k.id}`, x, cy, cw, ch * 0.62, 0.5));
      else {
      g.fillStyle(col[0], 1).fillRect(x, cy, cw, ch);
      g.lineStyle(1, col[1], 0.9);
      for (let gx = x + 20; gx < x + cw; gx += 28) g.lineBetween(gx, cy, gx, cy + ch * 0.62);
      for (let gy = cy + 14; gy < cy + ch * 0.62; gy += 28) g.lineBetween(x, gy, x + cw, gy);
      g.lineStyle(2, col[2], 1).beginPath();
      for (let t = 0; t <= 40; t++) {
        const px = x + 10 + (cw - 20) * (t / 40), py = cy + ch * 0.36 + Math.sin(t * 0.55 + i) * ch * 0.08 + Math.sin(t * 1.7 + i * 2) * ch * 0.03;
        if (t) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.strokePath();
      g.fillStyle(col[3], 1).fillCircle(x + cw * 0.62, cy + ch * 0.3, 4);
      g.lineStyle(1, col[3], 0.8).strokeCircle(x + cw * 0.62, cy + ch * 0.3, 14);
      }
      g.fillStyle(0x0b1622, 0.94).fillRect(x, cy + ch * 0.62, cw, ch * 0.38);
      if (on) g.lineStyle(2, OPS.gain, 1).strokeRect(x + 1, cy + 1, cw - 2, ch - 2);
      else g.lineStyle(1, OPS.edge, 0.35).strokeRect(x + 0.5, cy + 0.5, cw - 1, ch - 1);
      const hit = this.add.zone(x, cy, cw, ch).setOrigin(0);
      // anteprima grande prima di comprare o mettere (Nico, 4 dicembre 2026: "la skin si può provare e vedere com'è nel gioco")
      hit.setInteractive({ useHandCursor: true }).on('pointerup', () => this.offerSheet({
        pic: shot ? `skin-${k.id}` : 'room-mercato', title: k.title, desc: k.line, gets: ['This map style for every match, yours for good'],
        price: on ? 'OWNED' : has(k.id) ? 'EQUIP' : k.price, action: on ? 'EQUIPPED' : has(k.id) ? 'EQUIP THIS STYLE' : undefined,
        buy: () => (has(k.id) ? pick(k.id as MapSkinId) : void this.lumeSpend({ item: 'cosmetic', id: `skin:${k.id}` })),
      }));
      items.push(g, hit, heading(this, x + 14, cy + ch * 0.62 + 18, k.title, 16).setOrigin(0, 0.5),
        body(this, x + 14, cy + ch * 0.62 + 34, k.line, 11, OPS.body, cw - 28).setMaxLines(2),
        label(this, x + cw - 12, cy + ch * 0.62 + 18, on ? 'EQUIPPED' : has(k.id) ? 'EQUIP' : 'BUY', on ? OPS.gain : OPS.text, 10).setOrigin(1, 0.5));
      // tavolozza in basso a sinistra sull'anteprima, prezzo a destra
      if (!shot) col.forEach((c, j) => items.push(this.add.rectangle(x + 14 + j * 22, cy + ch * 0.62 - 14, 16, 8, c).setOrigin(0, 0.5).setStrokeStyle(1, OPS.edge, 0.5)));
      if (!has(k.id)) items.push(label(this, x + cw - 12, cy + ch * 0.62 - 14, k.price, OPS.text, 10).setOrigin(1, 0.5).setBackgroundColor('#0b1622').setPadding(5, 3, 5, 3));
    });
    return y + 2 * (ch + gap);
  }

  /** Rifornimenti: Deposito, scambi, Estrazione, rifornimenti per la prossima campagna, lavori da finire. */
  private fillSupply(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const p = this.profile, P = this.portrait, S = BALANCE.shop, now = Date.now();
    const done = (msg: string) => {
      saveProfile(p);
      this.updateStash();
      buzz(12);
      this.toast(msg, PALETTE.radioattivo);
      this.openPanel('mercato');
    };
    if (P) { // in orizzontale la frase sta nella scheda: niente spazio per lei
      const desc = body(this, L, y, shopText.desc, 13, OPS.text, w);
      items.push(desc);
      y = desc.y + desc.height + 18;
    }
    // due colonne: Deposito | Scambi; sotto i rifornimenti (l'Estrazione è passata nel Centro di Comando, 2 dicembre 2026)
    const P3 = !P, gap = 24, colW = P3 ? (w - gap) / 2 : w, X1 = L, X2 = P3 ? L + colW + gap : L, y0 = y;
    // Deposito: quanto hai di ogni risorsa sulla capienza, e il suo livello si migliora da qui
    const cap = stashCap(p), fin = Number.isFinite(cap), dl = p.buildings.deposito, dm = maxLvl('deposito');
    let yd = this.head(items, X1, y0, colW, `Depot, lv. ${dl}/${dm}`, fin ? `${cap.toLocaleString('en-US')} per resource` : 'no limit');
    RESOURCES.forEach((r) => {
      const v = p.stash[r], full = fin && v >= cap;
      if (this.textures.exists(`pk-${r}`)) items.push(this.add.image(X1 + 24, yd + 22, `pk-${r}`).setDisplaySize(48, 48));
      items.push(heading(this, X1 + 58, yd + 12, RESOURCE_INFO[r].name, 14).setOrigin(0, 0.5),
        tech(this, X1 + colW, yd + 12, fin ? `${v.toLocaleString('en-US')} / ${cap.toLocaleString('en-US')}` : String(v), 13, full ? OPS.loss : OPS.text).setOrigin(1, 0.5));
      this.bar(items, X1 + 58, yd + 30, colW - 58, fin ? v / cap : 1, full ? OPS.loss : RESOURCE_INFO[r].color);
      yd += 58;
    });
    items.push(this.btn(dl < dm ? 'UPGRADE THE DEPOT' : 'DEPOT AT MAXIMUM', X1, yd + 4, colW, dl < dm, () => { this.backTo = 'mercato'; this.openPanel('deposito'); }, 12));
    yd += 56;
    // Scambi: una riga per scambio, con le icone (dai → ricevi); in grigio quelli che non puoi fare
    let yt = this.head(items, X2, P3 ? y0 : yd + 10, colW, shopText.trade, 'you lose something');
    RESOURCES.forEach((a) => {
      const ok = p.stash[a] >= S.trade.give;
      RESOURCES.filter((b) => b !== a).forEach((b) => {
        const row = this.rowBox(items, X2, yt, colW, 38, ok ? () => {
          if (trade(p, a, b)) done(`TRADE: −${S.trade.give} ${RESOURCE_INFO[a].name.toLowerCase()}, +${S.trade.get} ${RESOURCE_INFO[b].name.toLowerCase()}`);
        } : undefined, undefined, !ok);
        void row;
        const ga = tech(this, X2 + 34, yt + 19, String(S.trade.give), 15, ok ? OPS.text : OPS.label).setOrigin(0, 0.5);
        items.push(resIcon(this, a, X2 + 20, yt + 19, 16), ga, lineIcon(this, 'back', ga.x + ga.width + 18, yt + 19, 14, OPS.label).setFlipX(true));
        const gb = tech(this, ga.x + ga.width + 52, yt + 19, String(S.trade.get), 15, ok ? OPS.gain : OPS.label).setOrigin(0, 0.5);
        items.push(resIcon(this, b, gb.x - 14, yt + 19, 16), gb, label(this, X2 + colW - 12, yt + 19, RESOURCE_INFO[b].name, OPS.label, 10).setOrigin(1, 0.5));
        yt += 44;
      });
    });
    // in orizzontale i rifornimenti stanno sotto il Deposito (sotto le tre colonne uscivano dalla pagina)
    const SL = P ? L : X1, SWd = P ? w : colW;
    y = P ? Math.max(yd, yt) + 28 : yd - 4;
    // rifornimenti: uno per tipo, valgono per la prossima campagna
    const g = this.add.graphics(); // icone: aggiunte in fondo, sopra le schede
    const tile = (x: number, ty: number, tw: number, th: number, ok: boolean, on: boolean, run: () => void) =>
      this.rowBox(items, x, ty, tw, th, ok ? run : undefined, on ? OPS.gain : undefined, !ok && !on);
    y = this.head(items, SL, y, SWd, shopText.supplies);
    // ogni rifornimento con la sua icona (truppe, carte, sacchi di sabbia)
    const SUP_ICON: Record<string, string> = { truppe: 'res-truppe', mappe: 'ui-mappa', sabbia: 'ui-difesa' };
    const scols = 1, sw = SWd, sh = P ? 52 : 50;
    SUPPLIES.forEach((k, i) => {
      const T = shopText.items[k], D = S.supplies[k], own = (p.supplies ?? []).includes(k), ok = !own && canAfford(p.stash, D.cost);
      const x = SL + (i % scols) * (sw + 8), ty = y + Math.floor(i / scols) * (sh + 8);
      tile(x, ty, sw, sh, ok, own, () => { if (buySupply(p, k)) done(`${T.name.toUpperCase()}, ready for the next campaign`); });
      const tx = x + 14;
      items.push(icon(this, SUP_ICON[k] ?? 'ui-rifornimento', tx + 9, ty + (P ? 21 : 18), 18, own ? OPS.gain : OPS.text),
        fit(heading(this, tx + 26, ty + (P ? 12 : 9), T.name, 15, own ? OPS.gain : OPS.text), sw - 50),
        body(this, tx, ty + (P ? 36 : 32), T.desc, 11, OPS.body).setWordWrapWidth(sw - 150).setMaxLines(P ? 2 : 1));
      if (own) items.push(label(this, x + sw - 10, ty + sh / 2, 'Ready', OPS.gain, 10).setOrigin(1, 0.5));
      else this.costRow(g, items, D.cost, x + sw - 130, ty + sh / 2, p.stash);
    });
    y += Math.ceil(SUPPLIES.length / scols) * (sh + 8) + 14;
    if (!P) y = Math.max(y, yt + 14); // lavori da finire sotto le colonne
    // lavori in corso: finiti subito pagando metallo
    const withLume = premiumOn && gemsOn && this.lume.balance !== null;
    const jobs: { what: RushKind; job: { until: number } | null; name: string }[] = [
      { what: 'construction' as const, job: p.construction, name: p.construction ? `${buildingText[p.construction.id].name} lv. ${p.buildings[p.construction.id] + 1}` : '' },
      { what: 'research' as const, job: p.research, name: p.research ? techInfo(p.research.id).name : '' },
      ...(withLume ? [{ what: 'expedition' as const, job: p.expedition, name: 'Extraction' }] : []),
    ].filter((j) => j.job && j.job.until > now);
    // "finisci subito" solo se c'è qualcosa da finire (prima una sezione vuota che diceva "nessun lavoro")
    if (!jobs.length) { items.push(g); return y - 14; }
    y = this.head(items, L, y, w, shopText.rush);
    // col Lume: nome del lavoro sopra, due tasti affiancati (metallo | Lume); l'Estrazione solo col Lume
    const step = withLume ? 66 : 46, top = withLume ? 20 : 0;
    jobs.forEach((j, i) => {
      const cost = rushCost(j.job!.until, now), fast = rushable(j.job!.until, now), ok = fast && p.stash.metallo >= cost, metal = j.what !== 'expedition', jy = y + i * step;
      const mw = withLume ? (w - 6) / 2 : w;
      if (withLume) items.push(label(this, L, jy + 6, `Finish now: ${j.name}`, OPS.body, 11).setOrigin(0, 0.5));
      if (metal) items.push(this.btn(!fast ? (withLume ? 'METAL < 60 MIN' : `${j.name.toUpperCase()}: METAL UNDER 60 MIN`) : withLume ? `${cost} METAL` : `FINISH NOW: ${j.name.toUpperCase()}, ${cost} METAL`, L, jy + top, mw, ok, () => {
        if (!rush(p, j.what as 'construction' | 'research', Date.now())) return;
        analytics.design(['mercato', 'accelera', j.what], cost);
        saveProfile(p);
        this.closePanel();
        this.settleAll(false);
      }, 12));
      if (withLume) {
        const min = Math.ceil((j.job!.until - now) / 60_000), lc = rushLume(min);
        items.push(this.btn(`${lc} GEMS`, metal ? L + mw + 6 : L, jy + top, metal ? mw : w,
          !this.lume.busy && (this.lume.balance ?? 0) >= lc, () => void this.lumeSpend({ item: 'rush', what: j.what, minutes: min }), 12));
      }
    });
    items.push(g);
    return y + (jobs.length ? jobs.length * step - 6 : 16);
  }


  /** Costo in fila: icona, quanto serve (rosso se non basta). */
  private costRow(_g: Phaser.GameObjects.Graphics, items: Phaser.GameObjects.GameObject[], cost: Bag, x: number, y: number, have: Bag) {
    let cx = x;
    for (const r of RESOURCES) {
      if (!cost[r]) continue;
      items.push(resIcon(this, r, cx + 6, y, 15));
      const t = label(this, cx + 15, y, String(cost[r]), have[r] < cost[r] ? OPS.loss : OPS.text, 10).setOrigin(0, 0.5);
      items.push(t);
      cx += t.width + 26;
    }
  }

  /**
   * Sandbox (Nico, 25 novembre 2026: "una parte sandbox dove uno è droppato sulla mappa e può decidere dove mettersi, le
   * risorse"): si scelgono truppe, risorse, forza dei nemici e durata, poi sulla carta si tocca dove calarsi. Non tocca il profilo.
   */
  private fillSandbox(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const S = this.sandbox, set = <K extends keyof SandboxConfig>(k: K, v: SandboxConfig[K]) => { this.sandbox = { ...S, [k]: v }; this.openPanel('sandbox'); };
    // scenari storici (Nico, 29 novembre 2026): l'Europa con le potenze già schierate, ne guidi una
    const sc = scenarioById(S.scenario);
    const d = body(this, L, y, sc ? sc.desc
      : 'Free play on the whole map. You choose your starting army and resources, then drop wherever you want. Nothing is carried home and your base does not change.', 13, OPS.text, w);
    items.push(d);
    y = d.y + d.height + 22;
    const row = <K extends keyof SandboxConfig>(title: string, k: K, opts: [SandboxConfig[K], string][]) => {
      y = this.head(items, L, y, w, title, '', OPS.label, SECTION_ICON[title]);
      // più di sei scelte (le carte): file da quattro, larghe come le altre
      const per = opts.length > 6 ? 4 : opts.length;
      for (let k0 = 0; k0 < opts.length; k0 += per) {
        const n = Math.min(per, opts.length - k0);
        this.choice(items, L, y, ((w - 6 * (per - 1)) / per) * n + 6 * (n - 1), 40, opts.slice(k0, k0 + per).map(([v, t]) => ({ text: t, on: S[k] === v, ok: true, pick: () => set(k, v) })));
        y += 46;
      }
      y += 8;
    };
    y = this.head(items, L, y, w, 'Scenario', '', OPS.label, 'map');
    // sette scelte: due file da quattro
    const scs = [{ id: undefined as string | undefined, t: 'Free', sub: 'any map' }, ...SCENARIOS.map((x) => ({ id: x.id as string | undefined,
      t: x.title.replace(/^The /, '').replace('Great War', 'World War I').replace('Second World War', 'World War II').replace('Mongol Conquests', 'Mongols'), sub: x.year }))];
    for (let k = 0; k < scs.length; k += 4) {
      this.choice(items, L, y, ((w - 18) / 4) * Math.min(4, scs.length - k) + 6 * (Math.min(4, scs.length - k) - 1), 42, scs.slice(k, k + 4).map((o) => ({ text: o.t, sub: o.sub, on: S.scenario === o.id, ok: true,
        pick: () => { this.sandbox = { ...S, scenario: o.id, nation: 0 }; this.openPanel('sandbox'); } })));
      y += 48;
    }
    y += 2;
    if (sc) {
      // la potenza da guidare: solo le grandi
      const big = sc.sides.map((x, i) => [x, i] as const).filter(([x]) => x.playable);
      y = this.head(items, L, y, w, 'Your nation', '', OPS.label, 'flag');
      const per = Math.ceil(big.length / Math.ceil(big.length / 4));
      for (let k = 0; k < big.length; k += per) {
        this.choice(items, L, y, w, 40, big.slice(k, k + per).map(([x, i]) => ({ text: x.name, on: (S.nation ?? 0) === i, ok: true, pick: () => set('nation', i) })));
        y += 46;
      }
      y += 8;
    } else {
      row('Starting troops', 'troops', [[200, '200'], [500, '500'], [1000, '1,000'], [2500, '2,500']]);
    }
    row('Starting resources (each)', 'resources', [[0, '0'], [200, '200'], [1000, '1,000'], [5000, '5,000']]);
    row('Difficulty', 'front', BALANCE.difficulty.map((d, i) => [i, d.name] as [number, string]));
    row('Duration', 'minutes', [[5, 'Blitz 5 min'], [20, '20 min'], [30, '30 min'], [60, '60 min'], [0, 'No limit']]);
    y += 6;
    items.push(this.btn(sc ? `LEAD ${(sc.sides[S.nation ?? 0]?.name ?? '').toUpperCase()}` : 'DROP INTO THE MAP', L, y, w, true, () => {
      analytics.design(['sandbox', 'avvia', `${S.scenario ?? 'free'}:${S.front}:${S.minutes}`]);
      if (!sc) { this.scene.start('Load', { next: 'Run', data: { seed: randomSeed(), opts: sandboxOptions(this.profile, this.sandbox) } }); return; }
      // province della carta dello scenario (per l'obiettivo): servono i dati della carta
      const mid = sc.map ?? 'europa';
      void preloadWorld(mid).then(() => {
        const list = REGIONS[mid].countries, { total, mine } = scenarioCounts(loadWorld(mid), sc, S.nation ?? 0, list ? new Set(list) : null);
        this.scene.start('Load', { next: 'Run', data: { seed: `scenario-${sc.id}`, opts: scenarioOptions(this.profile, this.sandbox, total, mine) } });
      });
    }, 18, true));
    return y + 60;
  }

  // ---------- multiplayer (Nico, 28 novembre 2026: "tutto si sceglie quando crei la partita", codice stanza, Supabase) ----------
  private mpTab: 'match' | 'army' = 'match';
  private mp: { tr: Transport; code: string; host: boolean; hostId: string; members: Member[]; empires: number; militias: boolean; note: string; started: boolean; quick?: number; left?: number } | null = null;

  /** Entra in una stanza (nuova se `create`). Chi la crea è l'ospite: sceglie le opzioni e avvia. */
  private joinRoom(code: string, create: boolean) {
    const tag = this.social.friends?.me?.clans?.tag; // tag del clan davanti al nome (amici e clan, 9 dicembre 2026)
    const name = `${tag ? `[${tag}] ` : ''}${this.profile.name?.trim() || 'Commander'}`;
    const tr = openRoom(code, name);
    const mp = { tr, code, host: create, hostId: create ? tr.id : '', members: [] as Member[], empires: 10, militias: true, note: '', started: false };
    this.mp = mp;
    tr.onMembers((m) => {
      mp.members = m;
      if (mp.host) this.sendCfg(); // chi arriva riceve le opzioni
      if (mp.hostId && !m.some((x) => x.id === mp.hostId) && !mp.host) mp.note = 'The host left the room';
    });
    tr.onMessage((m: NetMsg) => {
      if (m.t === 'cfg' && !mp.host) {
        mp.hostId = m.from; mp.note = '';
        this.sandbox = m.cfg as SandboxConfig; mp.empires = m.empires as number; mp.militias = m.militias as boolean;
      } else if (m.t === 'start' && !mp.host) this.launchMulti(m.seed as string, m.opts as RunOptionsMP, m.order as string[], m.names as string[]);
    });
    this.openPanel('multi');
  }

  /**
   * Partita Rapida (ricerca 13 dicembre 2026, punto 9): stanza pubblica senza codice. Chi preme QUICK MATCH nella stessa
   * mezza finestra di 30 s entra nella stessa stanza; allo scadere parte con chi c'è (posti vuoti = imperi IA), avviata da chi
   * ha l'id più basso. Da soli parte una partita normale contro le IA.
   */
  private joinQuick() {
    const target = Math.ceil((Date.now() + 20_000) / 30_000) * 30_000; // da 20 a 50 s di attesa
    this.joinRoom(`quick-${target}`, false);
    const mp = this.mp!;
    mp.quick = target;
    mp.empires = 10; mp.militias = true;
    this.sandbox = { ...QUICK_SANDBOX };
    analytics.design(['multi', 'rapida']);
    const tick = this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      if (this.mp !== mp || mp.started) { tick.remove(); return; }
      mp.left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      if (mp.left > 0) { if (this.panelSpot === 'multi') this.openPanel('multi'); return; }
      tick.remove();
      const ids = mp.members.map((m) => m.id).sort();
      if (ids.length <= 1) { // nessun altro: partita normale contro le IA
        mp.tr.close(); this.mp = null;
        this.scene.start('Load', { next: 'Run', data: { seed: randomSeed(), opts: sandboxOpts(this.profile, QUICK_SANDBOX) } });
        return;
      }
      if (ids[0] === mp.tr.id) { mp.host = true; this.startMulti(); }
      else this.time.delayedCall(8000, () => { // chi doveva avviare è sparito: si torna alla pagina
        if (this.mp === mp && !mp.started) { mp.note = 'The match could not start. Try again'; mp.quick = undefined; this.openPanel('multi'); }
      });
    } });
    this.openPanel('multi');
  }

  private sendCfg() {
    const mp = this.mp;
    if (!mp?.host) return;
    mp.tr.send({ t: 'cfg', cfg: this.sandbox, empires: mp.empires, militias: mp.militias });
  }

  /** Ospite: avvia per tutti. Ordine dei giocatori = fazioni 0, 1, 2…: l'ospite per primo. */
  private startMulti() {
    const mp = this.mp;
    if (!mp?.host || mp.members.length < 2) return;
    const order = [mp.tr.id, ...mp.members.map((m) => m.id).filter((id) => id !== mp.tr.id)].slice(0, 8);
    const names = order.map((id) => mp.members.find((m) => m.id === id)?.name ?? 'Commander');
    const base = sandboxOpts(this.profile, this.sandbox, true) as RunOptionsMP; // multiplayer: tutti uguali
    const opts: RunOptionsMP = { ...base, humans: order.map((_, k) => k), net: { me: 0, host: true, names, ids: order, empires: mp.empires, militias: mp.militias } };
    const seed = randomSeed();
    mp.tr.send({ t: 'start', seed, opts, order, names });
    this.launchMulti(seed, opts, order, names);
  }

  private launchMulti(seed: string, opts: RunOptionsMP, order: string[], names: string[]) {
    const mp = this.mp;
    if (!mp || mp.started) return;
    const me = order.indexOf(mp.tr.id);
    if (me < 0) { mp.note = 'The match started without you (room full)'; return; }
    mp.started = true;
    this.registry.set('netTransport', mp.tr);
    const mine: RunOptionsMP = { ...opts, net: { ...opts.net!, me, host: me === 0, names, ids: order } };
    analytics.design(['multi', 'avvia', String(order.length)]);
    this.scene.start('Load', { next: 'Run', data: { seed, opts: mine } });
  }

  /** Pagina Multiplayer: senza stanza crea o entra col codice; nella stanza chi c'è, le opzioni (le sceglie l'ospite) e AVVIA. */
  private fillMulti(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const mp = this.mp;
    if (!mp) {
      const d = body(this, L, y, netOnline()
        ? 'Play against other commanders. Create a room and send the code to your friends, or enter the code they sent you.'
        : 'Online play is not set up on this build: rooms work only between tabs of this browser (for testing).', 13, OPS.text, w);
      items.push(d);
      y = d.y + d.height + 22;
      if (netOnline()) {
        items.push(this.btn('QUICK MATCH', L, y, w, true, () => this.joinQuick(), 18, true));
        y += 60;
      }
      items.push(this.btn('CREATE A ROOM', L, y, w, true, () => this.joinRoom(newRoomCode(), true), netOnline() ? 16 : 18, !netOnline()));
      y += netOnline() ? 52 + 8 : 60;
      items.push(this.btn('JOIN WITH A CODE', L, y, w, true, () => {
        askField({ title: 'Room code', placeholder: 'ABCDEFGH', type: 'text', maxLength: ROOM_CODE }, (v) => {
          const code = (v ?? '').toUpperCase().replace(/[^A-Z]/g, '');
          if (code.length === ROOM_CODE) this.joinRoom(code, false);
        });
      }, 16));
      y += 52 + 18;
      // come funziona, in tre passi con le icone
      y = this.head(items, L, y, w, 'How it works', '', OPS.label, 'list');
      const steps: [LineIcon, string][] = [['plus', 'Create a room: you are the host'], ['user', 'Send the 8-letter code to up to 7 friends'],
        ['settings', 'The host picks map, AI empires and armies, then starts']];
      steps.forEach(([ic, t], i) => {
        const lt = label(this, L + 54, y + 12, t, OPS.body, 12).setOrigin(0, 0.5);
        if (lt.width > w - 54) lt.setScale((w - 54) / lt.width); // telefono in verticale: la riga stava fuori dal riquadro
        items.push(tech(this, L + 2, y + 12, String(i + 1), 18, OPS.label).setOrigin(0, 0.5), lineIcon(this, ic, L + 34, y + 12, 16, OPS.text), lt);
        y += 32;
      });
      return y + 4;
    }
    if (mp.quick) return y; // Partita Rapida: niente opzioni, la sala d'attesa sta nel pannello della stanza
    // stanza (Nico, 28 novembre 2026: "migliora la UI del multiplayer"): a destra le opzioni della partita in due schede,
    // Partita ed Esercito, compatte; la sala d'attesa (codice, posti, avvio) sta nel pannello a sinistra
    const S = this.sandbox, host = mp.host, H = 34, STEP = 44;
    const tabs: ['match' | 'army', string][] = [['match', 'MATCH'], ['army', 'ARMY']];
    this.choice(items, L, y, w, 36, tabs.map(([k, t]) => ({ text: t, on: this.mpTab === k, ok: true, pick: () => { this.mpTab = k; this.openPanel('multi'); } })));
    y += 50;
    if (!host) { items.push(label(this, L, y - 6, 'The host chooses the options', OPS.label, 10)); y += 14; }
    const set = <K extends keyof SandboxConfig>(k: K, v: SandboxConfig[K]) => { this.sandbox = { ...S, [k]: v }; this.sendCfg(); this.openPanel('multi'); };
    // chi entra vede le stesse scelte, spente: quella dell'ospite resta accesa
    const pick = <T>(title: string, cur: T, opts: [T, string][], on: (v: T) => void) => {
      y = this.head(items, L, y, w, title, '', OPS.label, SECTION_ICON[title]);
      y -= 6;
      this.choice(items, L, y, w, H, opts.map(([v, t]) => ({ text: t, on: cur === v, ok: host, pick: () => on(v) })));
      y += STEP;
    };
    const row = <K extends keyof SandboxConfig>(title: string, k: K, opts: [SandboxConfig[K], string][]) => pick(title, S[k], opts, (v) => set(k, v));
    if (this.mpTab === 'match') {
      row('Map', 'map', (Object.keys(REGIONS) as MapId[]).map((m) => [m, REGIONS[m].name.replace(/^North /, 'N. ').replace(/^South /, 'S. ').replace('Europe and the Mediterranean', 'Mediterr.')] as [MapId, string]));
      pick('AI empires', mp.empires, [[0, 'None'], [5, '5'], [10, '10'], [25, '25']], (n) => { mp.empires = n; this.sendCfg(); this.openPanel('multi'); });
      pick('Militias', mp.militias, [[true, 'Yes'], [false, 'No']], (on) => { mp.militias = on; this.sendCfg(); this.openPanel('multi'); });
      row('AI difficulty', 'front', BALANCE.difficulty.map((d, i) => [i, d.name] as [number, string]));
      row('Duration', 'minutes', [[20, '20 min'], [30, '30 min'], [60, '60 min'], [0, 'No limit']]);
      row('Game speed', 'speed', (BALANCE.speeds as readonly number[]).map((v) => [v, `x${v}`] as [number, string]));
    } else {
      row('Power', 'civ', CIV_IDS.map((c) => [c, civInfo(c).name] as [CivId, string]));
      y = this.head(items, L, y, w, 'Units', '', OPS.label, 'swords');
      y -= 6;
      const pool: UnitType[] = ['fanteria', 'ricognitori', 'artiglieria', 'corazzati', 'genio', 'cannoniera', BALANCE.civs[S.civ].unit as UnitType];
      this.choice(items, L, y, w, H, pool.map((u) => ({ text: unitInfo(u).short, on: S.units.includes(u), ok: host,
        pick: () => set('units', S.units.includes(u) ? S.units.filter((x) => x !== u) : [...S.units, u]) })));
      y += STEP;
      row('Starting troops', 'troops', [[200, '200'], [500, '500'], [1000, '1,000'], [2500, '2,500']]);
      row('Starting resources (each)', 'resources', [[0, '0'], [200, '200'], [1000, '1,000'], [5000, '5,000']]);
      row('Troop level', 'level', SANDBOX_LEVELS.map((m, i) => [i, i ? `+${Math.round((m - 1) * 100)}%` : 'Base'] as [number, string]));
      row('Doctrine', 'doctrine', (Object.keys(SANDBOX_DOCTRINES) as SandboxDoctrine[]).map((d) => [d, SANDBOX_DOCTRINES[d].name] as [SandboxDoctrine, string]));
    }
    // in verticale la sala d'attesa non ha il suo pannello: sta qui sotto
    if (this.portrait) y = this.fillMultiLobby(items, L, y + 10, w);
    return y;
  }

  /** Sala d'attesa: codice da mandare (si copia), gli otto posti, AVVIA per l'ospite, ESCI. */
  private fillMultiLobby(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const mp = this.mp!;
    if (mp.quick) {
      y = this.head(items, L, y, w, 'Quick match', mp.members.length === 1 ? 'looking for commanders' : `${mp.members.length} commanders in the room`);
      items.push(tech(this, L, y - 4, mp.left === undefined ? '...' : `${mp.left} s`, 48));
      y += 62;
      items.push(body(this, L, y, 'World map, 20 minutes. Empty seats go to AI empires; alone, you play against the AI.', 13, OPS.body, w));
      y += 44;
      for (const m of mp.members.slice(0, 8)) {
        items.push(heading(this, L, y, m.name, 15, OPS.text), ...(m.id === mp.tr.id ? [label(this, L + w, y + 3, 'you', OPS.label, 10).setOrigin(1, 0)] : []));
        y += 26;
      }
      if (mp.note) { const t = body(this, L, y + 6, mp.note, 12, PALETTE.ko, w); items.push(t); y = t.y + t.height + 10; }
      items.push(this.btn('LEAVE', L, y + 10, w, true, () => { mp.tr.close(); this.mp = null; this.openPanel('multi'); }, 13));
      return y + 54;
    }
    y = this.head(items, L, y, w, 'Room code', mp.host ? 'send it to your friends' : 'you joined');
    // il codice si stringe per non finire sotto COPY
    items.push(fit(tech(this, L, y - 4, mp.code, 48).setLetterSpacing(6), w - 96 - 12));
    const copy = this.btn('COPY', L + w - 96, y + 4, 96, true, () => {
      void navigator.clipboard?.writeText(mp.code).then(() => this.toast('Code copied', PALETTE.ok), () => this.toast(`Code: ${mp.code}`, OPS.label));
    }, 13);
    items.push(copy);
    y += 66;
    // link d'invito: chi lo apre entra dritto nella stanza (sul telefono si apre la condivisione, WhatsApp compreso)
    const link = `${location.origin}/?room=${mp.code}`;
    items.push(this.btn('INVITE LINK', L, y, w, true, () => {
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (nav.share && matchMedia('(pointer: coarse)').matches) { void nav.share({ title: 'Archeon: The Last Front', text: 'Join my room in Archeon', url: link }).catch(() => {}); return; }
      void navigator.clipboard?.writeText(link).then(() => this.toast('Invite link copied', PALETTE.ok), () => this.toast(link, OPS.label));
    }, 13));
    y += 52;
    y = this.head(items, L, y, w, 'Commanders', `${mp.members.length} of 8`);
    const hostId = mp.host ? mp.tr.id : mp.hostId;
    // ospite per primo (sarà la fazione 0), poi gli altri nell'ordine in cui partiranno
    const order = [...mp.members].sort((a, b) => (a.id === hostId ? -1 : b.id === hostId ? 1 : a.id.localeCompare(b.id)));
    const g = this.add.graphics();
    items.push(g);
    for (let k = 0; k < 8; k++) {
      const m = order[k], rh = 30, ry = y + k * (rh + 4);
      if (m) {
        g.fillStyle(m.id === mp.tr.id ? 0xffffff : 0x000000, m.id === mp.tr.id ? 0.08 : 0.25).fillRect(L, ry, w, rh);
        items.push(label(this, L + 10, ry + 9, String(k + 1), OPS.label, 10), heading(this, L + 34, ry + 6, m.name, 15, OPS.text));
        const tag = [m.id === hostId ? 'host' : '', m.id === mp.tr.id ? 'you' : ''].filter(Boolean).join(', ');
        if (tag) items.push(label(this, L + w - 10, ry + 9, tag, OPS.label, 10).setOrigin(1, 0));
      } else {
        g.lineStyle(1, OPS.edge, 0.35).strokeRect(L + 0.5, ry + 0.5, w - 1, rh - 1);
        items.push(label(this, L + 10, ry + 9, String(k + 1), OPS.label, 10).setAlpha(0.5), label(this, L + 34, ry + 9, 'open slot', OPS.label, 10).setAlpha(0.5));
      }
    }
    y += 8 * 34 + 8;
    if (mp.note) { const t = body(this, L, y, mp.note, 12, PALETTE.ko, w); items.push(t); y = t.y + t.height + 10; }
    if (mp.host) {
      const ok = mp.members.length >= 2;
      items.push(this.btn(ok ? 'START THE MATCH' : 'WAITING FOR PLAYERS', L, y, w, ok, () => this.startMulti(), 18, true));
      y += 52;
    } else {
      items.push(body(this, L, y, 'Waiting for the host to start the match.', 13, OPS.body, w));
      y += 30;
    }
    items.push(this.btn('LEAVE THE ROOM', L, y, w, true, () => { mp.tr.close(); this.mp = null; this.openPanel('multi'); }, 13));
    return y + 44;
  }

  /** Sandbox, pannello a sinistra: l'esercito (potenza, reparti, livello, dottrina, velocità). */
  private fillSandboxArmy(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const S = this.sandbox, set = <K extends keyof SandboxConfig>(k: K, v: SandboxConfig[K]) => { this.sandbox = { ...S, [k]: v }; this.openPanel('sandbox'); };
    const row = <K extends keyof SandboxConfig>(title: string, k: K, opts: [SandboxConfig[K], string][]) => {
      y = this.head(items, L, y, w, title, '', OPS.label, SECTION_ICON[title]);
      this.choice(items, L, y, w, 40, opts.map(([v, t]) => ({ text: t, on: S[k] === v, ok: true, pick: () => set(k, v) })));
      y += 54;
    };
    // sette caselle sul telefono: due righe da quattro (Nico, 7 dicembre 2026: le scritte si restringevano e diventavano minuscole)
    type Opt = Parameters<typeof this.choice>[5][number];
    const wrap = (o: Opt[]) => {
      const per = o.length > 4 && w / o.length < 80 ? 4 : o.length;
      for (let k = 0; k < o.length; k += per) {
        const n = Math.min(per, o.length - k);
        this.choice(items, L, y, ((w - 6 * (per - 1)) / per) * n + 6 * (n - 1), 40, o.slice(k, k + per));
        y += k + per < o.length ? 46 : 54;
      }
    };
    // potenza: bonus, reparto unico ed edificio (Nico: "che nazione vuoi essere")
    row('Power', 'civ', CIV_IDS.map((c) => [c, civInfo(c).name] as [CivId, string]));
    // reparti: si accendono e spengono (quello unico è della potenza scelta)
    y = this.head(items, L, y, w, 'Units', '', OPS.label, 'swords');
    const pool: UnitType[] = ['fanteria', 'ricognitori', 'artiglieria', 'corazzati', 'genio', 'cannoniera', BALANCE.civs[S.civ].unit as UnitType];
    wrap(pool.map((u) => ({ text: unitInfo(u).short, on: S.units.includes(u), ok: true,
      pick: () => set('units', S.units.includes(u) ? S.units.filter((x) => x !== u) : [...S.units, u]) })));
    row('Troop level', 'level', SANDBOX_LEVELS.map((m, i) => [i, i ? `+${Math.round((m - 1) * 100)}%` : 'Base'] as [number, string]));
    row('Doctrine', 'doctrine', (Object.keys(SANDBOX_DOCTRINES) as SandboxDoctrine[]).map((d) => [d, SANDBOX_DOCTRINES[d].name] as [SandboxDoctrine, string]));
    if (S.doctrine !== 'none') { const t = body(this, L, y - 10, SANDBOX_DOCTRINES[S.doctrine].desc, 12, OPS.label, w); items.push(t); y += t.height + 4; }
    row('Game speed', 'speed', (BALANCE.speeds as readonly number[]).map((v) => [v, `x${v}`] as [number, string]));
    // la carta qui a sinistra, più larga (con sette carte a destra non ci stava più); con uno scenario la sceglie lui
    if (!S.scenario) {
      const maps = (Object.keys(REGIONS) as MapId[]).map((m) => [m, REGIONS[m].name.replace(/^North /, 'N. ').replace(/^South /, 'S. ').replace('Europe and the Mediterranean', 'Mediterr.')] as [MapId, string]);
      y = this.head(items, L, y, w, 'Map', '', OPS.label, SECTION_ICON.Map);
      wrap(maps.map(([v, t]) => ({ text: t, on: S.map === v, ok: true, pick: () => set('map', v) })));
    }
    return y;
  }

  /** Modalità test: sblocca tutto per provare armi, civiltà e ricerche senza aspettare; si torna indietro azzerando il profilo. */
  private fillTest(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const p = this.profile;
    y = this.head(items, L, y, w, 'Test mode', p.test ? 'On' : 'Off', p.test ? PALETTE.allerta : OPS.label);
    const txt = p.test
      ? 'Rooms at maximum, all research, full resources, powers unlocked, instant construction and expeditions, +1000 troops at the start of a campaign, abilities with reduced cooldown.'
      : 'Unlocks everything at once: rooms at maximum (all weapons and abilities), all research, full resources, powers unlocked, instant construction and expeditions, +1000 troops at the start of a campaign.\n\nOnly for trying the game: real progress is lost.';
    const t = body(this, L, y, txt, 13, OPS.text, w);
    items.push(t);
    y = t.y + t.height + 20;
    const restart = () => this.scene.restart();
    if (!p.test) {
      items.push(this.btn('TURN ON TEST MODE', L, y, w, true, () => {
        enableTestMode(p);
        saveProfile(p);
        analytics.design(['test', 'attiva']);
        restart();
      }, 13));
      y += 48;
    }
    items.push(this.btn(p.test ? 'EXIT: RESET THE PROFILE' : 'RESET THE PROFILE', L, y, w, true, () => {
      this.profile = resetProfile();
      restart();
    }, 13));
    return y + 40;
  }


  /** Scelta a segmenti (durata, puntata): quella attiva è piena e chiara; le spente non si toccano. */
  private choice(items: Phaser.GameObjects.GameObject[], x: number, y: number, w: number, h: number,
    opts: { text: string; sub?: string; on: boolean; ok: boolean; pick: () => void }[]) {
    const g = this.add.graphics(), cw = (w - (opts.length - 1) * 6) / opts.length;
    items.push(g);
    opts.forEach((o, k) => {
      const cx = x + k * (cw + 6);
      if (o.on) g.fillStyle(OPS.text, 1).fillRect(cx, y, cw, h);
      else glass(g, cx, y, cw, h);
      const col = o.on ? 0x0a0d10 : o.ok ? OPS.text : OPS.label;
      // la scritta sta nella sua casella (a 1024 punti "N. America" finiva sopra "S. America", test del 2 dicembre 2026)
      items.push(fit(heading(this, cx + cw / 2, y + (o.sub ? h / 2 - 8 : h / 2), o.text, 14, col).setOrigin(0.5).setAlpha(o.ok || o.on ? 1 : 0.5), cw - 10));
      if (o.sub) items.push(label(this, cx + cw / 2, y + h / 2 + 10, o.sub, o.on ? 0x2a3138 : OPS.label, 9).setOrigin(0.5).setAlpha(o.ok || o.on ? 1 : 0.5));
      if (o.ok && !o.on) items.push(this.add.rectangle(cx, y, cw, h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerup', o.pick));
    });
  }

  /**
   * GIOCA (Nico: "la campagna deve essere la cosa più importante, molto più chiara"). Dal 29 novembre 2026 alla Modern Warfare
   * (secondo riferimento di Nico): a sinistra i fronti come carte con la loro foto (quello scelto grande, come QUICK PLAY, i
   * chiusi scuri col lucchetto), al centro il nome del fronte sulla sua foto a tutto schermo, a destra il briefing (come le
   * sfide del giorno: difficoltà, potenza, bottino, chi schiera il nemico), in basso a destra durata e GIOCA. Niente puntata.
   */
  /**
   * Sala Operazioni = la campagna a capitoli (Nico, 28 novembre 2026: "capitoli lineari come CoD, prima l'Europa"): a sinistra
   * il capitolo con le sue missioni come carte (quella scelta alta con la foto, le altre strisce con le tacche degli obiettivi
   * presi o il lucchetto), sotto gli altri capitoli; al centro il nome della missione sulla foto; a destra il briefing con le
   * intercettazioni, i tre obiettivi e la ricompensa, poi GIOCA col tasto Invio.
   */
  private fillPlay(items: Phaser.GameObjects.GameObject[]) {
    const p = this.profile, { width: W, height: H } = view(this), save = p.missions;
    const M = this.missionShown(), ch = CHAPTERS.find((c) => c.missions.includes(M))!, ci = CHAPTERS.indexOf(ch);
    const stars = (m: MissionDef) => save?.stars[m.id] ?? 0, open = (m: MissionDef) => missionOpen(save, m.id);
    const top = NAV_H + 22, bottom = H - PAGE_BM - this.safe.bottom, L = PAD + 6;
    items.push(fade(this, 0, NAV_H, W * 0.42, H - NAV_H, 0x05080d, 0.92, 0, 'h'), fade(this, W * 0.6, NAV_H, W * 0.4, H - NAV_H, 0x05080d, 0, 0.9, 'h'),
      fade(this, 0, H * 0.6, W, H * 0.4, 0x05080d, 0, 0.85));

    // sinistra: una pagina per capitolo (Nico, 29 novembre 2026: "una schermata per capitolo, con la freccia"). In cima il
    // capitolo con le frecce per sfogliarli e i numeri romani di tutti; sotto solo le sue missioni, numerate dall'1
    const cw = Phaser.Math.Clamp(W * 0.26, 300, 400), gap = 8, aw = 40;
    const goChapter = (k: number) => {
      const c = CHAPTERS[k];
      if (!c || c === ch) return;
      const m = c.missions.find((x) => open(x) && !stars(x)) ?? c.missions.find((x) => open(x)) ?? c.missions[0];
      this.chapterSlide = k > ci ? 1 : -1;
      this.pickMission = m.id;
      this.openPanel('gioca');
    };
    const left: Phaser.GameObjects.GameObject[] = [];
    const arrow = (x: number, dir: -1 | 1) => {
      const ok = !!CHAPTERS[ci + dir], g = this.add.graphics();
      const paint = (hover: boolean) => g.clear().fillStyle(0x05080d, hover ? 0.5 : 0.75).fillRect(x, top, aw, 52)
        .lineStyle(hover ? 2 : 1.5, hover ? 0xffffff : OPS.edge, hover ? 1 : 0.4).strokeRect(x + 1, top + 1, aw - 2, 50);
      paint(false);
      items.push(g, lineIcon(this, dir < 0 ? 'chevronLeft' : 'chevronRight', x + aw / 2, top + 26, 22, OPS.text).setAlpha(ok ? 1 : 0.25));
      g.setAlpha(ok ? 1 : 0.4);
      if (ok) items.push(this.add.rectangle(x, top, aw, 52, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false)).on('pointerup', () => goChapter(ci + dir)));
    };
    arrow(L, -1);
    arrow(L + cw - aw, 1);
    const hx = L + cw / 2;
    left.push(caps(this, hx, top + 4, `Chapter ${ROMAN[ci]} of ${ROMAN[CHAPTERS.length - 1]}`, 11, 0xc9d1d6, '600').setOrigin(0.5, 0),
      fit(caps(this, hx, top + 20, ch.title, 22, OPS.text, '700').setOrigin(0.5, 0), cw - 2 * aw - 16));
    // i capitoli in fila: quello aperto pieno, i chiusi col lucchetto; si tocca per saltarci
    const tabY = top + 62, tabW = (cw - gap * (CHAPTERS.length - 1)) / CHAPTERS.length, tabH = 26, tg = this.add.graphics();
    items.push(tg);
    CHAPTERS.forEach((c, k) => {
      const x = L + k * (tabW + gap), on = k === ci, ok = open(c.missions[0]), done = c.missions.every((m) => stars(m) > 0);
      if (on) tg.fillStyle(OPS.text, 1).fillRect(x, tabY, tabW, tabH);
      else tg.fillStyle(0x05080d, 0.7).fillRect(x, tabY, tabW, tabH).lineStyle(1, OPS.edge, 0.4).strokeRect(x + 0.5, tabY + 0.5, tabW - 1, tabH - 1);
      if (done && !on) tg.fillStyle(OPS.gain, 1).fillRect(x, tabY + tabH - 3, tabW, 3);
      items.push(caps(this, x + tabW / 2 - (ok ? 0 : 7), tabY + tabH / 2, ROMAN[k], 12, on ? 0x0a0d10 : ok ? OPS.text : OPS.label, '700').setOrigin(0.5));
      if (!ok) items.push(icon(this, 'ui-lucchetto', x + tabW / 2 + 10, tabY + tabH / 2, 10, OPS.label));
      if (!on) items.push(this.add.rectangle(x, tabY, tabW, tabH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerup', () => goChapter(k)));
    });
    const listTop = tabY + tabH + 16, h = bottom - listTop, n = ch.missions.length;
    const bigH = Math.round(Math.min(h * 0.42, 260)), smallH = Math.min(64, (h - bigH - gap * (n - 1)) / Math.max(1, n - 1));
    let cy = listTop;
    const card = (x: number, y: number, w: number, hh: number, sel: boolean, ok: boolean, pick: () => void, img?: string) => {
      if (img) left.push(coverImage(this, img, x, y, w, hh, 0.5).setTint(ok ? (sel ? 0xffffff : 0x8f9aa4) : 0x3a424a));
      const g = this.add.graphics();
      const paint = (hover: boolean) => {
        g.clear();
        if (img) g.fillGradientStyle(0x05080d, 0x05080d, 0x05080d, 0x05080d, sel ? 0 : 0.75, sel ? 0 : 0.1, sel ? 0.85 : 0.75, sel ? 0.85 : 0.1).fillRect(x, y, w, hh);
        else g.fillStyle(0x05080d, hover ? 0.5 : 0.7).fillRect(x, y, w, hh);
        g.lineStyle(sel || hover ? 2 : 1.5, sel || hover ? 0xffffff : OPS.edge, sel || hover ? 1 : 0.4).strokeRect(x + 1, y + 1, w - 2, hh - 2);
      };
      paint(false);
      left.push(g);
      if (!sel) left.push(this.add.rectangle(x, y, w, hh, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false)).on('pointerup', pick));
    };
    ch.missions.forEach((m, k) => {
      const sel = m === M, ok = open(m), mh = sel ? bigH : smallH;
      card(L, cy, cw, mh, sel, ok, () => { this.pickMission = m.id; this.openPanel('gioca'); }, this.textures.exists(m.image) ? m.image : undefined);
      const done = stars(m), pg = this.add.graphics();
      left.push(pg);
      if (sel) {
        left.push(caps(this, L + 16, cy + mh - 46, `Mission ${k + 1} of ${n}, ${KIND_NAME[m.kind]}`, 12, 0xc9d1d6, '600'), fit(caps(this, L + 16, cy + mh - 28, m.title, 22, OPS.text, '700'), cw - 110));
        if (done) pips(pg, L + cw - 16 - 54, cy + mh - 22, 54, 10, done / 3, OPS.gain, 3);
      } else {
        left.push(fit(caps(this, L + 16, cy + mh / 2, `${k + 1}   ${m.title}`, 14, ok ? OPS.text : OPS.label, '600').setOrigin(0, 0.5), cw - 100));
        if (!ok) left.push(icon(this, 'ui-lucchetto', L + cw - 20, cy + mh / 2, 12, OPS.label));
        else pips(pg, L + cw - 16 - 42, cy + mh / 2 - 4, 42, 8, done / 3, OPS.gain, 3); // obiettivi presi, a tacche
      }
      cy += mh + gap;
    });
    items.push(...left);
    // cambio capitolo: la pagina scorre dal lato della freccia
    if (this.chapterSlide) {
      const d = this.chapterSlide * 60;
      this.chapterSlide = 0;
      for (const o of left) {
        const t = o as unknown as Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Alpha;
        const x0 = t.x;
        t.x = x0 + d;
        t.setAlpha(0);
        this.tweens.add({ targets: t, x: x0, alpha: 1, duration: 260, ease: 'Cubic.easeOut' });
      }
    }

    // centro: dove e il nome della missione grande, sulla foto
    const rw = Phaser.Math.Clamp(W * 0.27, 300, 400), rx = W - PAD - 6 - rw, mid = (L + cw + rx) / 2, mw = rx - (L + cw) - 60;
    items.push(caps(this, mid, top + 4, M.place, 14, 0xc9d1d6, '600').setOrigin(0.5, 0).setShadow(0, 1, '#000000', 6, true, true));
    const name = fit(caps(this, mid, top + 26, M.title, Math.round(Phaser.Math.Clamp(W * 0.034, 34, 56)), OPS.text, '700').setOrigin(0.5, 0).setShadow(0, 2, '#000000', 12, true, true), mw);
    const intro = body(this, mid, name.y + name.displayHeight + 10, ch.intro, 14, OPS.text, mw).setOrigin(0.5, 0).setAlign('center').setShadow(0, 1, '#000000', 6, true, true);
    items.push(name, intro);
    // l'intro non parte più all'apertura (Nico, 7 dicembre 2026: "troppo lunga, mettila come bottone nella campagna")
    items.push(this.btn('WATCH THE INTRO', mid - 100, intro.y + intro.height + 18, 200, true, () => {
      analytics.design(['intro', 'apri']);
      this.scene.start('Intro', { key: 'Camp', data: { open: 'gioca' } });
    }, 12));

    // destra: briefing (chi parla in maiuscoletto, poi la frase), obiettivi, ricompensa
    // pannello di vetro scuro come le altre schede del gioco (Nico, 9 dicembre 2026: "più in linea al tema, semplificata, la
    // graffetta è ridicola, le icone restano"; prima la cartella beige del 6 dicembre)
    const INK = OPS.text, INK2 = 0xc9d1d6, RED = OPS.loss;
    const pg = this.add.graphics();
    items.push(pg);
    const briefFrom = items.length - 1; // da qui il briefing (si scorre se finisce sotto GIOCA, telefono 3 dicembre 2026)
    const bx = rx + 22, bw = rw - 44;
    let y = top + 20;
    // il generale della campagna firma il briefing, come i consigli in partita (Nico, 29 novembre 2026)
    const gw = 44, gh = 54;
    if (this.textures.exists('gen-brief')) items.push(coverImage(this, 'gen-brief', bx, y, gw, gh, 0.2));
    items.push(caps(this, bx + gw + 14, y + 14, 'Briefing', 14, INK, '700'), caps(this, bx + gw + 14, y + 36, 'General Victor Hale', 10, OPS.label, '600'));
    y += gh + 18;
    // una frase per voce; l'etichetta solo per chi non è il Comando (intercettazioni in rosso, radar, radio): "COMMAND" non si
    // ripete più su ogni frase
    for (const line of M.briefing) {
      const cut = line.indexOf(':'), tag = cut > 0 ? line.slice(0, cut) : '', who = ['COMMAND', 'INTERCEPT', 'RADAR', 'RADIO'].includes(tag) ? tag : '';
      const what = who ? line.slice(cut + 1).trim() : line;
      if (who && who !== 'COMMAND') { items.push(caps(this, bx, y, who.charAt(0) + who.slice(1).toLowerCase(), 10, who === 'INTERCEPT' ? RED : OPS.label, '700')); y += 16; }
      const t = body(this, bx, y, what, 12, who && who !== 'COMMAND' ? INK2 : INK, bw);
      items.push(t);
      y += t.height + 10;
    }
    y += 6;
    const rules: number[] = []; // righe di separazione: disegnate dopo il foglio
    const rule = () => rules.push(y - 8);
    rule();
    items.push(caps(this, bx, y, 'Objectives', 11, OPS.label, '700'));
    y += 22;
    // ogni obiettivo con l'icona di cosa chiede (prendere, tenere, pozzi, tempo, perdite...)
    const OBJ_ICON: Record<string, LineIcon> = { take: 'flag', hold: 'hourglass', provinces: 'landPlot', wells: 'fuel', kills: 'crosshair', pocket: 'waypoints',
      time: 'clock', losses: 'user', cities: 'flag', keep: 'landPlot', works: 'hammer' };
    for (const [k, [kind, t]] of ([[M.goal.kind, M.goal.text], ...M.stars.map((x) => [x.kind, x.text])] as [string, string][]).entries()) {
      items.push(lineIcon(this, OBJ_ICON[kind] ?? 'flag', bx + 7, y + 8, 14, k ? INK2 : INK));
      const t2 = body(this, bx + 22, y, t, 12, k ? INK2 : INK, bw - 22);
      items.push(t2);
      y += t2.height + 8;
    }
    // reparto nuovo che la missione insegna (la campagna fa il tutorial delle truppe, un reparto alla volta)
    for (const t of M.teach ?? []) {
      items.push(caps(this, bx, y + 6, 'New unit', 11, OPS.label, '700'), icon(this, `u-${t}`, bx + 96, y + 13, 14, INK),
        label(this, bx + 110, y + 13, unitInfo(t).name, INK, 12).setOrigin(0, 0.5));
      y += 28;
    }
    y += 14;
    rule();
    const first = !stars(M), rew = first ? M.reward : Object.fromEntries(RESOURCES.map((r) => [r, Math.floor(M.reward[r] * BALANCE.mission.replayReward)])) as Bag;
    items.push(caps(this, bx, y, first ? 'Reward' : 'Reward when replayed', 11, OPS.label, '700'));
    y += 24;
    let rxx = bx;
    for (const r of RESOURCES) {
      items.push(resIcon(this, r, rxx + 8, y + 8, 16));
      const t = label(this, rxx + 22, y + 8, `+${rew[r]}`, INK, 12).setOrigin(0, 0.5);
      items.push(t);
      rxx += 22 + t.width + 18;
    }
    y += 26;
    if (M.tutorial || M.guide) { const t = body(this, bx, y, 'Guided mission: the steps are shown on the map.', 11, OPS.label, bw); items.push(t); y += t.height + 6; }
    // pannello sotto il testo (pg è il primo oggetto del briefing)
    const fh = y + 16 - top;
    panel(pg, rx, top, rw, fh, 1.05);
    for (const ry of rules) pg.lineStyle(1, OPS.edge, 0.5).lineBetween(bx, ry, bx + bw, ry);
    // GIOCA in basso a destra col tasto Invio (chiusa: il motivo al posto della scritta)
    const ok = open(M), prev = MISSIONS[MISSIONS.indexOf(M) - 1], ph = 64, by = bottom - ph;
    const briefOver = y + 16 - (by - 8);
    if (briefOver > 4) this.scrollPart(items, briefFrom, `ops:${M.id}`, rx, top, rw, by - 8 - top, briefOver);
    const play = new Button(this, ok ? (stars(M) ? 'PLAY AGAIN' : 'PLAY') : `Win ${prev?.title ?? ''} first`, rw, ph, () => this.playNow?.(), ok ? 24 : 14);
    this.playNow = () => {
      if (!ok || this.panelSpot !== 'gioca') return;
      analytics.design(['missione', 'avvia', M.id]);
      this.scene.start('Load', missionLoad(p, M));
    };
    if (ok) play.setPrimary(); else play.setAlpha(0.6);
    play.setPosition(rx, by);
    items.push(play);
    if (ok) keyCap(this, rx + rw - 64, by + ph / 2, 'Enter', 20, items, true);
  }

  /** Missione mostrata in Operazioni: quella toccata, altrimenti la prossima da vincere. */
  private missionShown(): MissionDef {
    return MISSIONS.find((m) => m.id === this.pickMission) ?? nextMission(this.profile.missions);
  }

  private preview: { spot: Spot; lvl: number } | null = null;
  private panelScroll = new Map<string, number>(); // quanto è scorso il fascicolo di ogni pagina (resta tra un ridisegno e l'altro)
  private panelDrags: ((ptr: Phaser.Input.Pointer) => void)[] = [];
  private panelWheels: ((ptr: Phaser.Input.Pointer, o: unknown, dx: number, dy: number) => void)[] = []; // livello della stanza in anteprima (foto), scelto nella lista
  private cmdLevels = false; // Centro di Comando: livelli e miglioramento aperti a destra
  private radarLevels = false; // Sala Radar: idem
  private radarRoom = false; // verticale: scheda Stanza (i livelli) al posto di Amici e Clan
  private radarTab: 'friends' | 'clans' = 'friends'; // Sala Radar: Amici e Clan (Registro e Archivio tolti il 9 dicembre 2026)
  // scheda Clan: un pannello solo a destra con tre schede, la carta libera a sinistra (Nico, 10 dicembre 2026: "è un po' un bordello")
  private clanTab: 'mine' | 'chat' | 'board' = 'mine';
  private clanPanel = { x: 0, y: 0, w: 0, h: 0 }; // dove sta il pannello: lì rotella e dito scorrono il pannello, non la carta
  // stemmi (si caricano solo per i clan: i tracciati pesano ~55 kB)
  private emb: (typeof import('../ui/clanEmblem') & typeof import('../ui/askEmblem')) | null = null;

  /** Tasto in alto a destra (riga del titolo) che apre e chiude i livelli della stanza a destra. */
  private levelBtn(id: 'comando' | 'radar', R: number, y = NAV_H + 42) {
    const open = id === 'comando' ? this.cmdLevels : this.radarLevels, lvl = this.profile.buildings[id];
    return this.btn(open ? 'CLOSE LEVELS' : `LEVEL ${lvl} OF ${maxLvl(id)}, UPGRADE`, R - 300, y, 300, true, () => {
      if (id === 'comando') this.cmdLevels = !this.cmdLevels; else this.radarLevels = !this.radarLevels;
      this.openPanel(id);
    }, 13);
  }

  private showCiv: CivId | null = null; // Centro di Comando: la potenza aperta nella scheda (anche non tua)

  /**
   * Centro di Comando alla Modern Warfare II, schermata degli operatori (Nico, 29 novembre 2026: "togli lo sfondo, quattro
   * pannelli che si aprono"): a sinistra le quattro potenze in lista e sotto il livello della stanza; al centro la foto grande
   * della potenza aperta; a destra la sua scheda (motto, dottrina, storia, cosa dà, reparto unico) e il tasto per guidarla.
   * Con i livelli aperti la scheda lascia il posto ai livelli e la foto si stringe.
   */
  private fillCommand(items: Phaser.GameObjects.GameObject[], R: number) {
    const p = this.profile, civ = activeCiv(p), can = civChoice(p), { height } = view(this);
    const shown = this.showCiv ?? civ, info = civInfo(shown), st = CIV_STYLE[shown];
    const L = PAD + 12, top = NAV_H + PAGE_HEAD, bottom = height - PAGE_BM - this.safe.bottom, lw = 300;
    // sinistra: le potenze, una riga ciascuna; su uno schermo basso le righe si stringono (senza il regime) così il tasto
    // dell'Estrazione resta dentro (test del 2 dicembre 2026: a 1024×576 finiva sotto il bordo)
    const gap = 8, rh = Math.max(34, Math.min(66, Math.floor((bottom - top - 14 - 182) / 4) - gap)), compact = rh < 56;
    CIV_IDS.forEach((id, k) => {
      const ci = civInfo(id), y = top + k * (rh + gap), on = id === shown, mine = id === civ, open = civUnlocked(p, id), g = this.add.graphics();
      const paint = (hover: boolean) => {
        g.clear().fillStyle(on ? 0xffffff : 0x05080d, on ? 0.12 : hover ? 0.6 : 0.75).fillRect(L, y, lw, rh)
          .lineStyle(on || hover ? 2 : 1.5, on || hover ? 0xffffff : OPS.edge, on || hover ? 1 : 0.4).strokeRect(L + 1, y + 1, lw - 2, rh - 2)
          .fillStyle(CIV_STYLE[id].fill, 1).fillRect(L, y, 4, rh);
      };
      paint(false);
      items.push(g, icon(this, `civ-${id}`, L + 30, y + rh / 2, 22, open ? CIV_STYLE[id].fill : OPS.label),
        caps(this, L + 54, compact ? y + rh / 2 : y + 16, ci.name, 17, open ? OPS.text : OPS.label, '700').setOrigin(0, compact ? 0.5 : 0));
      if (!compact) items.push(label(this, L + 54, y + 44, ci.regime, OPS.body, 10));
      if (mine) items.push(caps(this, L + lw - 14, y + rh / 2, 'Yours', 10, OPS.gain, '700').setOrigin(1, 0.5));
      else if (!open) items.push(icon(this, 'ui-lucchetto', L + lw - 22, y + rh / 2, 12, OPS.label));
      if (!on) items.push(this.add.rectangle(L, y, lw, rh, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerover', () => paint(true)).on('pointerout', () => paint(false))
        .on('pointerup', () => { buzz(8); this.showCiv = id; this.openPanel('comando'); }));
    });
    // sotto: la stanza (livello a tacche, forza) e il tasto dei livelli
    const lvl = p.buildings.comando, max = maxLvl('comando'), by = top + 4 * (rh + gap) + 14, bg = this.add.graphics();
    panel(bg, L, by, lw, 182, 0.8);
    items.push(bg, caps(this, L + 16, by + 14, `Level ${lvl} of ${max}`, 11, 0xc9d1d6, '600'));
    const pg = this.add.graphics();
    pips(pg, L + 16, by + 36, lw - 32, 10, lvl / max, p.construction?.id === 'comando' ? PALETTE.allerta : OPS.text, max);
    const pw = tech(this, L + lw - 16, by + 12, String(playerPower(p)), 22).setOrigin(1, 0);
    items.push(pg, pw, label(this, pw.x - pw.width - 8, by + 18, 'Strength', OPS.label, 10).setOrigin(1, 0));
    items.push(this.btn(this.cmdLevels ? 'CLOSE LEVELS' : 'LEVELS AND UPGRADE', L + 16, by + 62, lw - 32, true, () => { this.cmdLevels = !this.cmdLevels; this.openPanel('comando'); }, 12));
    // le squadre di estrazione partono da qui (Nico, 2 dicembre 2026: "nel command center dovrebbero esserci le spedizioni invece
    // che farle in market"): il tasto dice a che punto sono e apre la loro pagina
    const ex = p.expedition, now = Date.now(), exTxt = !ex ? 'EXTRACTION: TEAMS READY' : ex.until > now ? `EXTRACTION: BACK IN ${fmtTime(ex.until - now)}` : 'EXTRACTION: COLLECT THE SPOILS';
    items.push(this.btn(exTxt, L + 16, by + 112, lw - 32, true, () => { this.backTo = 'base'; this.openPanel('spedizione'); }, 12, !!ex && ex.until <= now));
    // destra: la scheda della potenza (con i livelli aperti non c'è: la foto arriva fino a loro)
    const rw = this.cmdLevels ? 0 : Phaser.Math.Clamp(R * 0.27, 320, 400), rx = R - rw;
    // centro: la foto grande, sfumata ai lati nel buio
    const cx0 = L + lw + 20, cx1 = (this.cmdLevels ? R : rx) - 20, cw = cx1 - cx0;
    const pv = this.cmdLevels && this.preview?.spot === 'comando' ? this.preview.lvl : 0; // anteprima di un livello: la stanza
    const pic = pv ? this.roomPhoto('comando') : this.textures.exists(`pow-${shown}`) ? `pow-${shown}` : civImage(shown);
    const iy = top - 24, ih = bottom - iy; // sotto la riga del titolo della pagina
    items.push(coverImage(this, pic, cx0, iy, cw, ih, 0.5).setTint(pv || civUnlocked(p, shown) ? 0xffffff : 0x7a828a),
      fade(this, cx0, iy, cw * 0.25, ih, 0x07090c, 1, 0, 'h'), fade(this, cx1 - cw * 0.25, iy, cw * 0.25, ih, 0x07090c, 0, 1, 'h'),
      fade(this, cx0, bottom - 200, cw, 200, 0x07090c, 0, 1), fade(this, cx0, iy, cw, 120, 0x07090c, 1, 0));
    const tg = this.add.graphics().fillStyle(st.fill, 1).fillRect(cx0 + cw / 2 - 40, bottom - 4, 80, 4);
    items.push(tg, caps(this, cx0 + cw / 2, bottom - 62, pv ? `Level ${pv}` : info.name, Math.round(Phaser.Math.Clamp(cw * 0.07, 30, 52)), OPS.text, '700').setOrigin(0.5).setShadow(0, 2, '#000000', 12, true, true),
      label(this, cx0 + cw / 2, bottom - 26, pv ? 'Preview of the room at this level' : info.regime, pv ? 0x5c98e8 : OPS.body, 12).setOrigin(0.5));
    if (!rw) return;
    const sg = this.add.graphics();
    items.push(sg);
    const bx = rx + 20, bw = rw - 40, from0 = items.length, bh = 56;
    let y = top + 18;
    // su uno schermo basso la scheda finiva sotto il tasto in fondo (test del 2 dicembre 2026, 1024×576): allora senza la storia
    const card = (story: boolean) => {
      const t1 = body(this, bx, y, `"${info.motto}"`, 16, OPS.text, bw);
      items.push(t1);
      y += t1.height + 16;
      const row = (k: string, v: string, col: number = OPS.body) => {
        items.push(caps(this, bx, y, k, 10, 0x9fb4c4, '600'));
        const t = body(this, bx, y + 16, v, 12, col, bw);
        items.push(t);
        y += 16 + t.height + 12;
      };
      row('Doctrine', info.dottrina);
      row('Ruling class', info.classe);
      if (story) row('Story', info.lore);
      row('Bonus', info.bonus, OPS.text);
      row(info.building, info.buildingText, OPS.text);
      // reparto unico con la sua foto
      items.push(caps(this, bx, y, 'Unique unit', 10, 0x9fb4c4, '600'));
      y += 18;
      const uk = `u-${info.unit}`, uh = 54;
      if (this.textures.exists(uk)) items.push(coverImage(this, uk, bx, y, uh, uh, 0.3), this.add.rectangle(bx, y, uh, uh, 0, 0).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.5));
      const un = heading(this, bx + uh + 12, y + 10, unitInfo(info.unit).name, 15);
      const ud = fit(label(this, bx + uh + 12, y + 34, unitInfo(info.unit).desc ?? '', OPS.body, 10), bw - uh - 12);
      items.push(un, ud);
      y += uh + 18;
    };
    card(true);
    if (y > bottom - bh - 12) {
      items.splice(from0).forEach((o) => o.destroy());
      y = top + 18;
      card(false);
    }
    panel(sg, rx, top, rw, y - top, 0.88);
    // il tasto: guidala, o perché non si può
    const mine = shown === civ, open = civUnlocked(p, shown);
    const why = mine ? 'YOUR POWER' : !can ? `CHOSEN AFTER ${BALANCE.progression.civChoiceAfterRuns} CAMPAIGNS` : !open ? info.unlock.toUpperCase() : 'LEAD THIS POWER';
    const ok = !mine && can && open;
    const lead = new Button(this, why, rw, bh, () => {
      if (!ok) return;
      p.civ = shown;
      saveProfile(p);
      this.toast(`You now lead ${info.name}`, PALETTE.carta);
      this.openPanel('comando');
    }, ok ? 18 : 12);
    if (ok) lead.setPrimary(); else lead.setAlpha(0.6);
    lead.setPosition(rx, bottom - bh);
    items.push(lead);
  }

  /**
   * Potenza che guidi, nel Centro di Comando (Nico: "il comando contiene la politica che sblocchi, i tuoi generali"): le quattro
   * con la loro immagine, quella scelta col filo bianco, e cosa dà. Restituisce dove finisce.
   */
  private fillPower(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number, big = false): number {
    const p = this.profile, civ = activeCiv(p);
    y = this.head(items, L, y, w, 'Power', civChoice(p) ? 'tap to change' : `chosen after ${BALANCE.progression.civChoiceAfterRuns} campaigns`);
    const cw = (w - 3 * 8) / 4, ch = Math.round(cw * (big ? 1.25 : 0.7)); // grande: carte in piedi
    CIV_IDS.forEach((id, k) => {
      const info = civInfo(id), open = civChoice(p) && civUnlocked(p, id), sel = id === civ, cx = L + k * (cw + 8);
      items.push(coverImage(this, civImage(id), cx, y, cw, ch, 0.4).setTint(sel ? 0xffffff : open ? 0x8a949c : 0x3c444c),
        fade(this, cx, y + ch * 0.45, cw, ch * 0.55, PALETTE.inchiostro, 0, 0.95),
        this.add.rectangle(cx, y, cw, ch, 0, 0).setOrigin(0).setStrokeStyle(sel ? 2 : 1, sel ? 0xffffff : OPS.edge, sel ? 1 : 0.35),
        icon(this, `civ-${id}`, cx + 14, y + 14, 14, CIV_STYLE[id].fill),
        fit(heading(this, cx + 8, y + ch - 22, info.name, 13, sel ? OPS.text : OPS.body), cw - 16));
      if (!civUnlocked(p, id)) items.push(icon(this, 'ui-lucchetto', cx + cw - 12, y + 12, 10, OPS.label));
      if (open && !sel) items.push(this.add.rectangle(cx, y, cw, ch, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerup', () => { p.civ = id; saveProfile(p); this.openPanel('comando'); }));
    });
    y += ch + 10;
    const info = civInfo(civ);
    if (big) { // pagina del Comando: cosa dà la potenza scelta, in chiaro
      items.push(heading(this, L, y + 4, info.name, 22));
      const rows: [string, string][] = [['Bonus', info.bonus], ['Unique unit', unitInfo(info.unit).name]];
      let ry = y + 40;
      for (const [k, v] of rows) {
        const t = body(this, L + 110, ry, v, 13, OPS.text, w - 110);
        items.push(label(this, L, ry + 2, k, OPS.label, 10), t);
        ry = t.y + t.height + 10;
      }
      return ry + 14;
    }
    const t = body(this, L, y, `${info.name}: ${info.bonus}, unique unit ${unitInfo(info.unit).name}`, 12, OPS.body, w);
    items.push(t);
    return t.y + t.height + 22;
  }

  /** Sala Radar: il registro in numeri, in cima al fascicolo (campagne, vittorie, fronte più alto, territorio record). */
  /**
   * Profilo a tutta pagina (Nico: "migliora schermata profilo"): chi sei e come stai andando. A sinistra il comandante
   * (ritratto grande, nome, cambia nome); a destra il servizio in numeri, la potenza che guidi (le quattro, con cosa dà
   * quella scelta) e le ultime campagne.
   */
  private fillProfile(items: Phaser.GameObjects.GameObject[]) {
    const p = this.profile, { width: W, height: H } = view(this);
    // in verticale (telefono) la foto sta in alto e il resto sotto a tutta larghezza: affiancati i numeri si accavallavano
    const P = this.portrait, X = P ? PAD + 16 : PAD + 40, top = NAV_H + (P ? 20 : 36);
    // comandante
    const pw = P ? Math.min(170, W * 0.45) : Math.min(320, W * 0.22), ph = Math.round(pw * 1.3);
    items.push(coverImage(this, 'comandante', X, top, pw, ph, 0.2), this.add.rectangle(X, top, pw, ph, 0, 0).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.5),
      fade(this, X, top + ph * 0.55, pw, ph * 0.45, 0x05080d, 0, 0.9));
    const nm = value(this, X + 14, top + ph - 44, p.name || 'Nameless', 30);
    fit(nm, pw - 28);
    items.push(label(this, X + 16, nm.getTopLeft().y - 4, 'Commander', OPS.label, 10).setOrigin(0, 1)); // sopra il nome, senza toccarlo
    // badge di chi ha comprato la Cassa di sostegno (Nico, 9 dicembre 2026), in alto a sinistra sulla foto
    if ((p.cosmetics ?? []).includes('supporter')) {
      const b = caps(this, X + 18, top + 16, 'Supporter', 11, 0x0b1622, '700').setOrigin(0, 0.5);
      items.push(this.add.rectangle(X + 10, top + 16, b.width + 16, b.height + 8, 0xdfe8ef).setOrigin(0, 0.5), b);
    }
    items.push(nm, this.btn('CHANGE NAME', X, top + ph + 12, pw, true, () => this.editName(), 12));
    // destra
    const RX = P ? X : X + pw + 56, RW = P ? W - 2 * X : W - RX - PAD - 40;
    let y = P ? top + ph + 12 + 44 + 28 : top;
    // servizio: cinque numeri
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    const best = Math.max(0, ...[p.bestTiles, ...p.history.map((r) => r.tiles)].filter(num));
    const stats: [string, string][] = [
      ['Campaigns', String(p.runs)], ['Victories', String(p.wins)], ['Win rate', p.runs ? `${Math.round((p.wins / p.runs) * 100)}%` : '—'],
      ['Highest front', ROMAN[p.frontMax ?? 0]], ['Territory record', String(best)],
    ];
    items.push(label(this, RX, y, 'Service', OPS.label, 11));
    const cols = P ? 3 : stats.length; // in verticale due righe (3 + 2)
    stats.forEach(([k, v], i) => {
      const sx = RX + (i % cols) * (RW / cols), sy = y + Math.floor(i / cols) * 80;
      items.push(tech(this, sx, sy + 20, v, 36), label(this, sx, sy + 66, k, OPS.label, 10));
    });
    y += 110 + (Math.ceil(stats.length / cols) - 1) * 80;
    // account, Frammenti e estetiche (Nico: "nel profilo i dati, l'account, le risorse che si comprano, le skin"); la
    // potenza sta nel Centro di Comando
    const half = (RW - 32) / 2;
    const app = isStoreApp; // nell'app (iOS, Steam) niente Gemme
    items.push(label(this, RX, y, app ? 'Privacy' : gemsOn ? 'Account and Gems' : 'Account', OPS.label, 11));
    let ya = y + 24;
    if (premiumOn) ya = this.fillLume(items, RX, ya, half);
    else if (app) { // App Store: l'informativa sulla privacy si apre dall'app (regola 5.1.1), nel browser di sistema
      items.push(this.btn('PRIVACY POLICY', RX, ya, Math.min(half, 260), true, () => window.open('https://archeonwar.com/privacy.html', '_blank'), 12));
      ya += 44;
    } else {
      const t = body(this, RX, ya, 'Purchases are not active in this version. Here you will buy Gems to finish timers and resource packs.', 13, OPS.body, half);
      items.push(t);
      ya = t.y + t.height;
    }
    const SX = RX + half + 32;
    items.push(label(this, SX, y, 'Cosmetics', OPS.label, 11));
    const cos = Object.keys(PREMIUM.cosmetics).map((c) => (c.startsWith('skin:') ? storeText.mapSkins.find((k) => `skin:${k.id}` === c)?.title : storeText.cosmetics.find((k) => k.id === c)?.title) ?? c);
    const ct = body(this, SX, y + 24, cos.length ? cos.join(', ') : 'No cosmetics on sale yet: insignia, flags and colours will arrive here.', 13, OPS.body, half);
    items.push(ct);
    y = Math.max(ya, ct.y + ct.height) + 30;
    // ultime campagne
    items.push(label(this, RX, y, 'Recent campaigns', OPS.label, 11));
    y += 24;
    const OUT: Record<string, [string, number]> = { victory: ['Victory', OPS.gain], retreat: ['Retreat', PALETTE.allerta], eliminated: ['Eliminated', OPS.loss], timeout: ['Time up', OPS.label] };
    const rows = p.history.slice(0, Math.max(3, Math.floor((H - y - 40) / 34)));
    if (!rows.length) items.push(body(this, RX, y, 'No campaigns yet: go to PLAY.', 13, OPS.body));
    rows.forEach((r, i) => {
      const ry = y + i * 34, d = new Date(r.at), [o, oc] = OUT[r.outcome] ?? [r.outcome, OPS.label];
      const when = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      items.push(this.add.rectangle(RX, ry, RW, 28, OPS.row, i % 2 ? 0.25 : 0.45).setOrigin(0),
        tech(this, RX + 12, ry + 14, o, 14, oc).setOrigin(0, 0.5),
        label(this, RX + RW * 0.3, ry + 14, CIV_IDS.includes(r.civ) ? civInfo(r.civ).name : '—', OPS.body, 10).setOrigin(0, 0.5),
        label(this, RX + RW * 0.55, ry + 14, num(r.tiles) ? `${r.tiles} territory` : '—', OPS.body, 10).setOrigin(0, 0.5),
        label(this, RX + RW * 0.78, ry + 14, num(r.timeMs) ? fmtTime(r.timeMs) : '—', OPS.body, 10).setOrigin(0, 0.5),
        label(this, RX + RW - 12, ry + 14, when, OPS.label, 10).setOrigin(1, 0.5));
    });
  }

  // ——— Sala Radar ———

  /**
   * Sala Radar = amici e clan (Nico, 9 dicembre 2026: "togli la roba della campagna, il log, l'archivio e usa la grafica, le
   * foto che scorrevano"): a tutta pagina i riquadri 3D di luce con le scie, quelli con la foto sono i tuoi amici (scheda
   * Amici) o i clan della classifica (scheda Clan); col mouse si ingrandiscono e sotto si legge chi è. Le colonne stanno ai lati.
   */
  private makeRadar(x: number, y: number, w: number, h: number): Phaser.GameObjects.GameObject[] {
    const objs: Phaser.GameObjects.GameObject[] = [];
    if (this.textures.exists('registry-radar')) this.textures.remove('registry-radar');
    const entries = this.radarEntries();
    let view3: RegistryRadar | ArchiveMap, hot: () => RadarEntry | null, focus: (id: string | null) => void;
    if (this.radarTab === 'clans') {
      // carta del mondo a tutta pagina; ogni clan su una città vera fissa (scelta dal suo id), il tuo in bianco; le sedi non cadono
      // sotto le due colonne né sotto le schede in alto
      const cid = this.social.friends?.me?.clan_id, map = new ArchiveMap(w, h, this.cameras.main.zoom, [], 'world');
      const LX = PAD + 12, R = w - PAD, cw = Math.min(560, (R - LX) * 0.42), wide = this.social.state === 'ok' && !this.portrait;
      const spots = clanSpots(entries.map((e) => e.id!), (lon, lat) => {
        const p = map.screenOf(lon, lat), sy = p.y - 90; // stemma e sigla stanno sopra il punto
        return p.x > 20 && p.x < w - 20 && sy > 120 && p.y < h - 50 && (!wide || p.x < R - cw - 50);
      });
      const em = this.emb;
      map.addPins(entries.map((e, i) => ({ ...spots[i], found: true, label: e.tag, color: e.id === cid ? 0xffffff : undefined,
        icon: em ? em.drawEmblem(e.emblem ?? '', e.color ?? 0, 128) : undefined })));
      // rotella e dito ingrandiscono e spostano la carta (Nico, 10 dicembre 2026: "che si può un po' zoomare sulla mappa"),
      // non sopra il pannello
      const onMap = (px: number, py: number) => {
        const P = this.clanPanel;
        return px >= x && px <= x + w && py >= y + 100 && py <= y + h && !(px >= P.x && px <= P.x + P.w && py >= P.y && py <= P.y + P.h);
      };
      const wheel = (ptr: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        const z = this.cameras.main.zoom, px = ptr.x / z, py = ptr.y / z;
        if (onMap(px, py)) map.zoomBy(Math.exp(-dy * 0.0015), px - x, py - y);
      };
      let pinch = 0;
      const drag = (ptr: Phaser.Input.Pointer) => {
        const z = this.cameras.main.zoom, a = this.input.pointer1, b = this.input.pointer2;
        if (a.isDown && b.isDown) { // due dita: pizzico
          const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y), mx = (a.x + b.x) / 2 / z, my = (a.y + b.y) / 2 / z;
          if (pinch && onMap(mx, my)) map.zoomBy(d / pinch, mx - x, my - y);
          pinch = d;
          return;
        }
        pinch = 0;
        if (!ptr.isDown) return;
        const px = ptr.prevPosition.x / z, py = ptr.prevPosition.y / z;
        if (onMap(px, py)) map.panBy(px - x, py - y, ptr.x / z - px, ptr.y / z - py);
      };
      this.panelWheels.push(wheel);
      this.panelDrags.push(drag);
      this.input.on('wheel', wheel);
      this.input.on('pointermove', drag);
      view3 = map;
      let fid: string | null = null; // clan della riga sotto il mouse: il suo punto pulsa e sotto si legge chi è
      hot = () => (fid ? entries.find((e) => e.id === fid) : entries[map.hot]) ?? null;
      focus = (id) => { fid = id; map.setSelected(entries.findIndex((e) => e.id === (id ?? cid))); };
      focus(null);
    } else {
      const reg = new RegistryRadar(w, h, this.cameras.main.zoom, entries);
      view3 = reg;
      hot = () => reg.hot;
      focus = (id) => reg.setFocus(entries.find((e) => e.id === id) ?? null);
    }
    const tex = this.textures.addCanvas('registry-radar', view3.canvas)!;
    const cap = label(this, x + w / 2, y + h - 40, '', OPS.text, 12).setOrigin(0.5, 1);
    this.radar = { view: view3, tex, x, y, w, h, cap, shown: null, hot, focus };
    objs.push(this.add.image(x, y, 'registry-radar').setOrigin(0).setDisplaySize(w, h), cap);
    // cosa vogliono dire le luci (Nico, 9 dicembre 2026: "fai che le luci dietro hanno un senso")
    if (this.radarTab === 'friends' && entries.length) objs.push(label(this, x + w / 2, y + h - 14, 'You are in the centre. Inner ring: friends online (blue: asking to be your friend). Outer ring: offline. Bigger = more points', OPS.label, 10).setOrigin(0.5, 1));
    // (schede FRIENDS e CLANS accanto al titolo tolte: c'erano già nella barra in alto; Nico, 10 dicembre 2026: "hanno anche la loro
    // tab apposta, quindi sceglierne una")
    return objs;
  }

  /** Riquadri con la foto: gli amici (scheda Amici) o i clan (scheda Clan); la foto è una delle stanze e potenze del gioco, fissa per ognuno. */
  /** Foto fissa di un amico o di un clan: una delle stanze e potenze del gioco, scelta dal suo id. */
  private picKey(id: string): string | null {
    const pool = ['room-radar', 'room-comando', 'room-laboratorio', 'room-arsenale', 'room-mercato', 'room-fronte', ...CIV_IDS.map(civImage)].filter((k) => this.textures.exists(k));
    let hsh = 0;
    for (const ch of id) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
    return pool.length ? pool[Math.abs(hsh) % pool.length] : null;
  }

  private radarEntries(): (RadarEntry & { tag?: string; emblem?: string; color?: number })[] {
    const S = this.social, k0 = this.picKey('x');
    if (!k0) return [];
    const pic = (id: string) => this.textures.get(this.picKey(id) ?? k0).getSourceImage() as TexImageSource;
    if (this.radarTab === 'clans') return S.clans.map((c, i) => ({ id: c.id, tag: c.tag, emblem: c.emblem, color: c.color, img: pic(c.id), title: `${i + 1}. [${c.tag}] ${c.name}`, line: `${c.members} of 30 members, ${c.score.toLocaleString('en-US')} points` }));
    const f = S.friends;
    if (!f) return [];
    const top = Math.max(1, ...f.friends.map((p) => p.score), ...f.incoming.map((p) => p.score));
    const me = f.me ? [{ id: f.me.user_id, img: pic(f.me.user_id), title: `${tagged(f.me)} (you)`, me: true, on: true, weight: 1,
      line: `${f.me.score.toLocaleString('en-US')} points, ${f.friends.filter(isOnline).length} friends online` }] : [];
    return [...me, ...[...f.friends, ...f.incoming].map((p) => ({ id: p.user_id, img: pic(p.user_id), title: tagged(p),
      on: isOnline(p), ask: f.incoming.includes(p), weight: p.score / top,
      line: `${f.incoming.includes(p) ? 'wants to be your friend, ' : isOnline(p) ? 'online, ' : 'offline, '}${p.score.toLocaleString('en-US')} points` }))];
  }

  // ---------- amici e clan (Nico, 9 dicembre 2026: "amici e clan sì, il multiplayer competitivo no"; nella Sala Radar) ----------
  private social: { state: 'idle' | 'loading' | 'out' | 'ok'; friends: Friends | null; clans: ClanRow[]; members: PlayerRow[]; chat: Message[]; confirm: string | null;
    search: PlayerRow[] | null } = { state: 'idle', friends: null, clans: [], members: [], chat: [], confirm: null, search: null };

  private onInvite = (who: string) => {
    if (!this.scene.isActive()) return;
    this.toast(`${who} invited you to a match\nOpen Base, Radar Room, Friends to join.`, PALETTE.ok);
    if (this.panelSpot === 'radar' && this.radarTab === 'friends') void this.loadSocial();
  };

  private redrawSocial() {
    if (this.scene.isActive() && this.panelSpot === 'radar') this.openPanel('radar');
  }

  /** Rilegge amici (e, nella scheda Clan, classifica, membri e chat) e ridisegna. Senza account: la pagina chiede l'accesso. */
  private async loadSocial() {
    const S = this.social;
    if (!premiumOn) { S.state = 'out'; return this.redrawSocial(); }
    if (S.state !== 'ok') { S.state = 'loading'; this.redrawSocial(); }
    const f = await loadFriends().catch(() => null);
    if (!this.scene.isActive()) return;
    if (!f) { S.state = 'out'; S.friends = null; watchChat(null, () => undefined); return this.redrawSocial(); }
    S.friends = f;
    void watchInvites(this.onInvite); // accesso fatto dopo l'apertura della base: l'avviso degli inviti parte da qui
    if (this.radarTab === 'clans') {
      const cid = f.me?.clan_id ?? null;
      const [clans, members, chat, em, ask] = await Promise.all([loadClans(), cid ? loadMembers(cid) : [], cid ? loadChat(cid) : [],
        this.emb ? null : import('../ui/clanEmblem'), this.emb ? null : import('../ui/askEmblem')]);
      if (em && ask) this.emb = { ...em, ...ask };
      if (!this.scene.isActive()) return;
      S.clans = clans; S.members = members; S.chat = chat;
      watchChat(cid, (m) => {
        if (S.chat.some((x) => x.id === m.id)) return;
        S.chat = [...S.chat, m].slice(-40);
        this.redrawSocial();
      });
    }
    S.state = 'ok';
    this.redrawSocial();
  }

  /** Senza dati pronti: "caricamento" o la richiesta dell'accesso. Null = si può disegnare. */
  private socialGate(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number | null {
    const st = this.social.state;
    if (st === 'ok') return null;
    if (st !== 'out') { items.push(label(this, L, y, 'Connecting to the radar...', OPS.body, 13)); return y + 24; }
    // riquadro dell'accesso (Nico, 9 dicembre 2026: "fallo più figo"): icona e titolo, cosa si può fare in tre righe, tasto pieno
    items.push(lineIcon(this, 'users', L + 18, y + 18, 34, OPS.text), caps(this, L + 50, y + 4, 'Friends and clans', 24, OPS.text, '700'));
    y += 50;
    const sub = body(this, L, y, premiumOn ? 'Sign in to play with people you know.' : 'Friends and clans need an account. For now accounts are on the web version: archeonwar.com', 14, OPS.body, w);
    items.push(sub);
    y = sub.y + sub.height + 18;
    const rows: [LineIcon, string][] = [['user', 'Add friends with their code, see who is online'], ['swords', 'Invite them to a private match with one tap'],
      ['flag', 'Create or join a clan, chat, climb the clan ranking']];
    const g = this.add.graphics();
    items.push(g);
    for (const [ic, t] of rows) {
      glass(g, L, y, w, 44);
      items.push(lineIcon(this, ic, L + 22, y + 22, 18, OPS.text), fit(label(this, L + 44, y + 22, t, OPS.text, 13).setOrigin(0, 0.5), w - 56));
      y += 50;
    }
    if (!premiumOn) return y;
    y += 10;
    items.push(this.btn('SIGN IN', L, y, w, true, () => void this.lumeLogin(), 18, true));
    y += 50;
    items.push(label(this, L + w / 2, y + 4, 'With Google or a 6-digit code by email', OPS.label, 11).setOrigin(0.5, 0));
    return y + 22;
  }

  /** Orizzontale: due colonne sotto le schede (Amici: codice e richieste | classifica; Clan: il tuo clan e la chat | classifica). */
  private fillSocialWide(items: Phaser.GameObjects.GameObject[]) {
    const { width, height } = view(this), LX = PAD + 12, R = width - PAD, top = NAV_H + 110, bottom = height - PAGE_BM - this.safe.bottom;
    const col = (x: number, w: number, key: string, fill: (L: number, y: number, w: number) => number) => {
      const g = this.add.graphics();
      items.push(g);
      const from = items.length, ey = fill(x + IN, top + IN, w - 2 * IN), over = ey + IN - bottom;
      if (over > 4) this.scrollPart(items, from, key, x, top, w, bottom - top, over);
      panel(g, x, top, w, Math.min(bottom - top, ey + IN - top), 0.9);
    };
    if (this.social.state !== 'ok') {
      // riquadro dell'accesso al centro della pagina, sopra la grafica (Nico: "centra il cartello sign in")
      const cw0 = Math.min(520, R - LX), cx = (width - cw0) / 2, g = this.add.graphics();
      items.push(g);
      const from = items.length, ey = this.socialGate(items, cx + IN + 4, 0, cw0 - 2 * IN - 8) ?? 0, ch = ey + 2 * IN + 8;
      const cy = Math.max(top, (top + bottom - ch) / 2), dy = cy + IN + 4;
      for (const o of items.slice(from)) (o as unknown as { y: number }).y += dy;
      panel(g, cx, cy, cw0, ch, 1.1);
      g.fillStyle(0xffffff, 1).fillRect(cx, cy, cw0, 2); // filo bianco in alto, come le schede scelte
      return;
    }
    const cw = Math.min(460, (R - LX) * 0.32), bx = R - cw; // colonne ai lati, il 3D dei riquadri resta libero al centro
    if (this.radarTab === 'friends') {
      col(LX, cw, 'friends:a', (L, y, w) => this.fillFriendsSide(items, L, y, w));
      col(bx, R - bx, 'friends:b', (L, y, w) => this.fillFriendsList(items, L, y, w));
    } else {
      // un pannello solo a destra con le schede IL TUO CLAN, CHAT, CLASSIFICA: la carta resta libera a sinistra
      // più largo delle colonne di Amici (a sinistra non c'è niente): il nome del clan non si taglia (Nico, 10 dicembre 2026)
      const cx = R - Math.min(560, (R - LX) * 0.42);
      this.clanPanel = { x: cx, y: top, w: R - cx, h: bottom - top };
      col(cx, R - cx, `clans:${this.clanTab}`, (L, y, w) => this.fillClanTabs(items, L, y, w));
    }
  }

  /** Verticale: in cima al fascicolo le schede Stanza, Amici, Clan; sotto la scheda scelta. */
  private fillRadarPortrait(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const tab = this.radarRoom ? 'room' : this.radarTab;
    const tabs: ['room' | 'friends' | 'clans', string][] = [['room', 'ROOM'], ['friends', 'FRIENDS'], ['clans', 'CLANS']];
    this.choice(items, L, y, w, 36, tabs.map(([k, t]) => ({ text: t, on: tab === k, ok: true, pick: () => {
      this.radarRoom = k === 'room';
      if (k !== 'room') this.radarTab = k;
      this.openPanel('radar');
      if (k !== 'room') void this.loadSocial();
    } })));
    y += 52;
    if (tab === 'room') return this.fillLevels(items, 'radar', L, y, w);
    const gate = this.socialGate(items, L, y, w);
    if (gate !== null) return gate;
    if (tab === 'friends') return this.fillFriendsList(items, L, this.fillFriendsSide(items, L, y, w) + 16, w);
    return this.fillClanTabs(items, L, y, w);
  }

  /** Clan: schede IL TUO CLAN, CHAT (solo nel clan), CLASSIFICA; sotto quella scelta. */
  private fillClanTabs(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const cid = this.social.friends?.me?.clan_id;
    if (!cid && this.clanTab === 'chat') this.clanTab = 'mine';
    const tabs: ['mine' | 'chat' | 'board', string][] = [['mine', 'YOUR CLAN'], ...(cid ? [['chat', 'CHAT'] as ['chat', string]] : []), ['board', 'RANKING']];
    this.choice(items, L, y, w, 36, tabs.map(([k, t]) => ({ text: t, on: this.clanTab === k, ok: true, pick: () => { this.clanTab = k; this.redrawSocial(); } })));
    y += 52;
    if (this.clanTab === 'board') return this.fillClanBoard(items, L, y, w);
    if (this.clanTab === 'chat') return this.fillClanChat(items, L, y, w);
    return this.fillClanSide(items, L, y, w);
  }

  /** Stemma del clan (o, finché gli stemmi non sono caricati, il riquadro bianco con la sigla). */
  private clanBadge(items: Phaser.GameObjects.GameObject[], x: number, y: number, s: number, c: { tag: string; emblem?: string; color?: number }, mine = false) {
    if (this.emb) { items.push(this.add.image(x, y, this.emb.emblemKey(this, c.emblem ?? '', c.color ?? 0, 128)).setOrigin(0).setDisplaySize(s, s)); return; }
    items.push(this.add.rectangle(x, y, s, s, mine ? 0xffffff : 0x0b1622, 0.95).setOrigin(0).setStrokeStyle(1.5, mine ? 0xffffff : OPS.edge, 0.8),
      fit(tech(this, x + s / 2, y + s / 2, c.tag, s > 40 ? 20 : 13, mine ? 0x0b1622 : OPS.text).setOrigin(0.5), s - 6));
  }

  /** Riga di un comandante: pallino online, nome col tag, una riga sotto, tasti a destra. */
  private playerRow(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number, p: PlayerRow, sub: string,
    btns: [string, () => void, boolean?][], onClick?: () => void, lead = '', mine = false): number {
    const h = 54, bw = 92;
    const row = this.rowBox(items, L, y, w, h, onClick, mine ? 0xffffff : undefined);
    // la riga sotto il mouse porta avanti il suo riquadro nel 3D (grafica migliorata, Nico 9 dicembre 2026)
    if (!onClick) row.setInteractive();
    row.on('pointerover', () => this.radar?.focus(p.user_id)).on('pointerout', () => this.radar?.focus(null));
    let x = L + 10;
    if (lead) { const top3 = Number(lead) <= 3; items.push(tech(this, x + 10, y + h / 2, lead, top3 ? 20 : 16, top3 ? OPS.text : OPS.label).setOrigin(0.5)); x += 28; }
    // foto (la stessa del suo riquadro nel 3D) col pallino online sull'angolo
    const pk = this.picKey(p.user_id), ps = h - 14;
    if (pk) items.push(coverImage(this, pk, x, y + 7, ps, ps, 0.5).setTint(0xd4dce4), this.add.rectangle(x, y + 7, ps, ps).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.6));
    items.push(this.add.circle(x + ps - 2, y + 9, 5, isOnline(p) ? 0x6fd08a : 0x5a6570).setStrokeStyle(2, 0x05080d));
    x += pk ? ps + 12 : 14;
    const tw = L + w - 12 - btns.length * (bw + 6) - x;
    items.push(fit(heading(this, x, y + 18, `${tagged(p)}${mine ? '  (you)' : ''}`, 15).setOrigin(0, 0.5), tw),
      fit(label(this, x, y + 38, sub, OPS.body, 11).setOrigin(0, 0.5), tw));
    btns.forEach(([t, fn, primary], i) => items.push(this.btn(t, L + w - 8 - (btns.length - i) * (bw + 6) + 6, y + 7, bw, true, fn, 12, !!primary)));
    return y + h + 6;
  }

  private ago(at: number): string {
    const m = Math.floor((Date.now() - at) / 60_000);
    return m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
  }

  /** Amici, colonna sinistra: il tuo codice, AGGIUNGI, inviti alle partite, richieste ricevute e mandate. */
  private fillFriendsSide(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const f = this.social.friends!, code = f.me?.code ?? '';
    y = this.head(items, L, y, w, 'Your friend code', f.me ? `you are ${f.me.name}` : 'give it to your friends');
    items.push(tech(this, L, y - 4, code || '------', 40).setLetterSpacing(6));
    if (code) items.push(this.btn('COPY', L + w - 96, y + 2, 96, true, () => {
      void navigator.clipboard?.writeText(code).then(() => this.toast('Code copied', PALETTE.ok), () => this.toast(`Code: ${code}`, OPS.label));
    }, 13));
    y += 60;
    // ricerca (Nico, 9 dicembre 2026: "se scrivo il nome non lo trova"): nome anche a metà o codice, poi si sceglie dalla lista
    items.push(this.btn('ADD A FRIEND', L, y, w, true, () => askField({ title: 'Find a commander', note: 'Write their name, or part of it, or their 6-character friend code.',
      placeholder: 'Name or code', type: 'text', maxLength: 16, check: async (v) => {
        const r = await searchPlayers(v);
        if (typeof r === 'string') return r;
        if (!r.length) return 'No commander found. Ask them for their friend code: it is in their Radar Room, under Friends.';
        this.social.search = r;
        return null;
      } }, (v) => { if (v) this.redrawSocial(); }), 16, true));
    y += 58;
    const found = this.social.search;
    if (found) {
      y = this.head(items, L, y, w, 'Search results', `${found.length} found`);
      const ids = (a: PlayerRow[]) => new Set(a.map((p) => p.user_id)), fr = ids(f.friends), sent = ids(f.outgoing), asks = ids(f.incoming);
      for (const p of found) {
        const st = fr.has(p.user_id) ? 'already your friend' : sent.has(p.user_id) ? 'request sent' : `${p.score.toLocaleString('en-US')} points, ${p.runs} matches`;
        const add: [string, () => void, boolean?][] = fr.has(p.user_id) || sent.has(p.user_id) ? [] : [[asks.has(p.user_id) ? 'ACCEPT' : 'ADD', () => void requestFriend(p.user_id).then((ok) => {
          if (!this.scene.isActive()) return;
          this.toast(ok ? `Request sent to ${p.name}\nThey see it in their Radar Room.` : 'Not sent\nTry again in a moment.', ok ? PALETTE.ok : OPS.loss);
          void this.loadSocial();
        }), true]];
        y = this.playerRow(items, L, y, w, p, st, add);
      }
      items.push(this.btn('CLOSE RESULTS', L, y + 2, w, true, () => { this.social.search = null; this.redrawSocial(); }, 12));
      y += 54;
    }
    if (f.invites.length) {
      y = this.head(items, L, y, w, 'Match invites', String(f.invites.length), PALETTE.ok);
      for (const inv of f.invites) y = this.playerRow(items, L, y, w, inv.from, `invited you to a match, ${this.ago(inv.at)}`, [['JOIN', () => {
        void dropInvite(inv.id);
        if (this.mp) { this.mp.tr.close(); this.mp = null; }
        this.joinRoom(inv.room, false);
      }, true]]);
      y += 10;
    }
    if (f.incoming.length) {
      y = this.head(items, L, y, w, 'Friend requests', String(f.incoming.length), PALETTE.ok);
      for (const p of f.incoming) y = this.playerRow(items, L, y, w, p, `${p.score.toLocaleString('en-US')} points`, [
        ['ACCEPT', () => void acceptFriend(p.user_id).then(() => this.loadSocial()), true],
        ['DECLINE', () => void removeFriend(p.user_id).then(() => this.loadSocial())]]);
      y += 10;
    }
    if (f.outgoing.length) {
      y = this.head(items, L, y, w, 'Sent requests', 'waiting for an answer');
      for (const p of f.outgoing) y = this.playerRow(items, L, y, w, p, 'request sent', [['CANCEL', () => void removeFriend(p.user_id).then(() => this.loadSocial())]]);
    }
    return y;
  }

  /** Amici, classifica: tu e i tuoi amici per punti; INVITA (online) apre una stanza privata e manda il codice. Tocca la riga per toglierlo. */
  private fillFriendsList(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const f = this.social.friends!, S = this.social;
    const all = [...f.friends, ...(f.me ? [f.me] : [])].sort((a, b) => b.score - a.score);
    // tre numeri grandi in cima (grafica migliorata, Nico 9 dicembre 2026): amici, online adesso, la tua posizione
    const stats: [string, string, number][] = [[String(f.friends.length), 'Friends', OPS.text], [String(f.friends.filter(isOnline).length), 'Online now', 0x6fd08a],
      [f.friends.length ? `#${all.findIndex((p) => p.user_id === f.me?.user_id) + 1}` : '-', 'Your rank', OPS.text]];
    stats.forEach(([v, k, col], i) => {
      const sx = L + i * (w / 3);
      items.push(this.add.rectangle(sx, y + 4, 3, 42, col).setOrigin(0), tech(this, sx + 12, y, v, 30, col), label(this, sx + 14, y + 38, k, OPS.label, 10));
    });
    y += 64;
    y = this.head(items, L, y, w, 'Friends ranking', 'by points');
    if (!f.friends.length) {
      items.push(lineIcon(this, 'users', L + w / 2, y + 26, 32, OPS.label));
      const t = body(this, L + w / 2, y + 52, 'No friends yet. Tap ADD A FRIEND and search their name or code: you see when they are online, compare scores and invite them to private matches.', 13, OPS.body, w - 20).setOrigin(0.5, 0).setAlign('center');
      items.push(t);
      return t.y + t.height + 8;
    }
    all.forEach((p, i) => {
      const mine = p.user_id === f.me?.user_id, sub = `${p.score.toLocaleString('en-US')} points, ${p.wins} wins in ${p.runs} matches${mine ? '' : isOnline(p) ? ', online' : ''}`;
      const btns: [string, () => void, boolean?][] = mine ? [] : S.confirm === p.user_id
        ? [['REMOVE', () => { S.confirm = null; void removeFriend(p.user_id).then(() => this.loadSocial()); }], ['KEEP', () => { S.confirm = null; this.redrawSocial(); }]]
        : isOnline(p) ? [['INVITE', () => this.inviteFriend(p), true]] : [];
      y = this.playerRow(items, L, y, w, p, sub, btns, mine ? undefined : () => { S.confirm = S.confirm === p.user_id ? null : p.user_id; this.redrawSocial(); }, String(i + 1), mine);
    });
    items.push(fit(label(this, L, y + 2, 'Points: 100 per victory, 10 per match. Tap a friend to remove them.', OPS.label, 10), w));
    return y + 20;
  }

  /** Invito: apre (o usa) una stanza privata del multiplayer e manda il suo codice all'amico. */
  private inviteFriend(p: PlayerRow) {
    if (!this.mp) this.joinRoom(newRoomCode(), true);
    else this.openPanel('multi');
    const code = this.mp!.code;
    void sendInvite(p.user_id, code).then((ok) => {
      if (this.scene.isActive()) this.toast(ok ? `Invite sent to ${p.name}\nWait in the room: they join with one tap.` : 'Invite not sent\nTry again.', ok ? PALETTE.ok : OPS.loss);
    });
  }

  /** Clan, scheda IL TUO CLAN: stemma, nome, membri e uscita; senza clan, CREA (nome, sigla, stemma). */
  private fillClanSide(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const S = this.social, me = S.friends?.me, cid = me?.clan_id;
    if (!cid) {
      y = this.head(items, L, y, w, 'Your clan', 'none');
      const t = body(this, L, y, 'You are not in a clan. Join one from the ranking, or create your own: a name, a tag of 2 to 4 letters that shows next to your name, and an emblem.', 13, OPS.body, w);
      items.push(t);
      y = t.y + t.height + 16;
      items.push(this.btn('CREATE A CLAN', L, y, w, true, () => askField({ title: 'Create a clan', note: 'The name of your clan, 3 to 24 characters.', placeholder: 'Clan name', type: 'text', maxLength: 24,
        check: async (v) => (v.trim().length < 3 ? 'At least 3 characters.' : null) }, (name) => {
        if (!name) return;
        askField({ title: 'Clan tag', note: '2 to 4 letters or digits. It shows next to the name of every member, like [ARC].', placeholder: 'ARC', type: 'text', maxLength: 4,
          check: (tag) => createClan(name, tag) }, (tag) => {
          if (!tag) return;
          this.toast(`Clan created\n${name} is yours.`, PALETTE.ok);
          // poi lo stemma (si può cambiare quando si vuole dalla scheda del clan)
          this.emb?.askEmblem({ title: 'Pick your emblem', emblem: 'eagle-emblem', color: 0, ok: 'SAVE', check: (e, c) => setClanEmblem(e, c) }, () => void this.loadSocial());
          void this.loadSocial();
        });
      }), 16, true));
      return y + 58;
    }
    const at = S.clans.findIndex((c) => c.id === cid), clan = S.clans[at], lead = clan?.owner === me?.user_id;
    y = this.head(items, L, y, w, 'Your clan', clan ? `rank ${at + 1} of ${S.clans.length}` : '');
    // stemma grande, accanto nome, sigla e numeri
    const tag = clan?.tag ?? me?.clans?.tag ?? '', bs = 72;
    this.clanBadge(items, L, y, bs, { tag, emblem: clan?.emblem, color: clan?.color }, true);
    items.push(fit(caps(this, L + bs + 14, y + 4, clan?.name ?? '', 20, OPS.text, '700'), w - bs - 14),
      fit(tech(this, L + bs + 14, y + 32, `[${tag}]`, 14, OPS.label), w - bs - 14));
    if (clan) items.push(fit(label(this, L + bs + 14, y + 54, `${clan.members} of 30 members, ${clan.score.toLocaleString('en-US')} points`, OPS.body, 12), w - bs - 14));
    y += bs + 14;
    if (lead && clan && this.emb) {
      items.push(this.btn('CHANGE EMBLEM', L, y, w, true, () => this.emb?.askEmblem({ title: 'Clan emblem', emblem: clan.emblem, color: clan.color, ok: 'SAVE',
        check: (e, c) => setClanEmblem(e, c) }, (saved) => { if (saved) void this.loadSocial(); }), 13));
      y += 46;
    }
    // membri
    y = this.head(items, L, y + 6, w, 'Members', String(S.members.length));
    S.members.forEach((p, i) => {
      y = this.playerRow(items, L, y, w, p, `${p.score.toLocaleString('en-US')} points${p.user_id === clan?.owner ? ', leader' : ''}${isOnline(p) ? ', online' : ''}`, [], undefined, String(i + 1), p.user_id === me?.user_id);
    });
    y += 8;
    if (S.confirm === 'leave') {
      items.push(this.btn('YES, LEAVE', L, y, (w - 8) / 2, true, () => { S.confirm = null; void leaveClan().then(() => this.loadSocial()); }, 13),
        this.btn('STAY', L + (w + 8) / 2, y, (w - 8) / 2, true, () => { S.confirm = null; this.redrawSocial(); }, 13));
    } else items.push(this.btn('LEAVE THE CLAN', L, y, w, true, () => { S.confirm = 'leave'; this.redrawSocial(); }, 13));
    return y + 46;
  }

  /** Clan, scheda CHAT: scrivi in cima, il messaggio nuovo per primo. */
  private fillClanChat(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const S = this.social, me = S.friends?.me, cid = me?.clan_id;
    if (!cid) return y;
    y = this.head(items, L, y, w, 'Clan chat', S.chat.length ? `${S.chat.length} messages` : '');
    items.push(this.btn('WRITE A MESSAGE', L, y, w, true, () => askField({ title: 'Message to your clan', placeholder: 'Write here', type: 'text', maxLength: 200,
      check: async (v) => ((await sendChat(cid, v)) ? null : 'Not sent. Wait a moment and try again.') }, (v) => { if (v) void this.loadSocial(); }), 14, true));
    y += 52;
    const names = new Map(S.members.map((m) => [m.user_id, m.name]));
    if (!S.chat.length) { items.push(label(this, L, y, 'No messages yet.', OPS.label, 11)); y += 24; }
    for (const m of [...S.chat].reverse().slice(0, 15)) {
      items.push(caps(this, L, y, names.get(m.user_id) ?? 'Former member', 11, m.user_id === me?.user_id ? OPS.text : 0xc9d1d6, '600'),
        label(this, L + w, y + 1, this.ago(Date.parse(m.created_at)), OPS.label, 10).setOrigin(1, 0));
      const t = body(this, L, y + 18, m.text, 13, OPS.body, w);
      items.push(t);
      y = t.y + t.height + 12;
    }
    return y;
  }

  /** Clan, classifica: i primi 50 per punti (somma dei membri); ENTRA se non hai un clan. */
  private fillClanBoard(items: Phaser.GameObjects.GameObject[], L: number, y: number, w: number): number {
    const S = this.social, cid = S.friends?.me?.clan_id;
    y = this.head(items, L, y, w, 'Clan ranking', `${S.clans.length} clans`);
    if (!S.clans.length) { items.push(body(this, L, y, 'No clans yet. Create the first one.', 13, OPS.body, w)); return y + 30; }
    S.clans.forEach((c, i) => {
      const h = 54, mine = c.id === cid, canJoin = !cid && c.members < 30, narrow = w < 540; // stretto: i punti nella riga sotto (il nome non si taglia)
      const row = this.rowBox(items, L, y, w, h, undefined, mine ? 0xffffff : undefined).setInteractive();
      row.on('pointerover', () => this.radar?.focus(c.id)).on('pointerout', () => this.radar?.focus(null)); // accende il suo punto sulla carta
      // stemma del clan (Nico, 10 dicembre 2026), la sigla accanto al nome
      const bx = L + 38, bs = h - 12, top3 = i < 3;
      items.push(tech(this, L + 20, y + h / 2, String(i + 1), top3 ? 20 : 16, top3 ? OPS.text : OPS.label).setOrigin(0.5));
      this.clanBadge(items, bx, y + 6, bs, c, mine);
      const nx = bx + bs + 12, tw = L + w - 12 - (canJoin ? 98 : 0) - (narrow ? 0 : 110) - nx, pts = c.score.toLocaleString('en-US');
      items.push(fit(heading(this, nx, y + 18, `[${c.tag}] ${c.name}`, 15).setOrigin(0, 0.5), tw),
        fit(label(this, nx, y + 38, `${c.members} of 30 members${narrow ? `, ${pts} points` : ''}${mine ? ', your clan' : ''}`, OPS.body, 11).setOrigin(0, 0.5), tw));
      if (!narrow) items.push(tech(this, L + w - 12 - (canJoin ? 98 : 0), y + h / 2, pts, 18).setOrigin(1, 0.5));
      if (canJoin) items.push(this.btn('JOIN', L + w - 98, y + 7, 90, true, () => void joinClan(c.id).then((e) => {
        if (!this.scene.isActive()) return;
        this.toast(e ? `Could not join\n${e}` : `Welcome to ${c.name}`, e ? OPS.loss : PALETTE.ok);
        void this.loadSocial();
      }), 12, true));
      y += h + 6;
    });
    return y;
  }

  private renderRadar() {
    const R = this.radar;
    if (!R) return;
    if (!this.textures.exists('registry-radar')) { this.radar = null; return; } // texture già tolta (Sentry: refresh su una texture senza sorgente)
    const ptr = this.input.activePointer, z = this.cameras.main.zoom, mx = ptr.x / z - R.x, my = ptr.y / z - R.y;
    R.view.setPointer(mx, my, mx >= 0 && my >= 0 && mx <= R.w && my <= R.h);
    if (R.view.render()) R.tex.refresh();
    const hot = R.hot();
    if (hot !== R.shown) { R.shown = hot; R.cap.setText(hot ? `${hot.title}\n${hot.line}` : '').setAlign('center'); } // chi è il riquadro (o il punto) sotto il mouse
  }

  private dropRadar() {
    if (!this.radar) return;
    this.radar.view.dispose();
    this.radar = null;
    if (this.textures.exists('registry-radar')) this.textures.remove('registry-radar');
  }







  /** Albero della ricerca a tutto schermo, sopra l'HQ. */
  /** Ricerca e Arsenale: l'albero subito, sotto la barra (Nico: "si dovrebbe vedere subito l'albero"). */
  openTree(mode: 'ricerca' | 'arsenale') {
    this.closePanel();
    this.scene.stop('Tree');
    this.nav.setActive(null, mode === 'ricerca' ? 'Research' : 'Arsenal'); // fuori dalla barra (Nico, 9 dicembre 2026)
    this.scene.launch('Tree', { mode });
    this.scene.bringToTop('Tree');
  }

  /** L'albero si è chiuso (ESC): come "← Home" in alto, si torna alla home (prima finiva in Base anche arrivando dalla home). */
  treeClosed() {
    this.goHome();
  }

  /** Nome del comandante: si vede sulla mappa, nell'elenco delle potenze e nei rapporti. */
  private editName(first = false) {
    const p = this.profile;
    askName(first ? 'WHAT IS YOUR NAME, COMMANDER?' : 'COMMANDER NAME', p.name ?? '', (name) => {
      p.nameAsked = true;
      if (name) p.name = name;
      saveProfile(p);
      // si ridisegna solo la pagina aperta (Nico, 1 dicembre 2026: ripartendo la scena si vedeva un fotogramma della base)
      if (name && this.panelSpot) this.openPanel(this.panelSpot);
    });
  }

  /** Dall'albero: apre la scheda di una postazione (per migliorarla). */
  openBuilding(id: BuildingId) {
    this.backTo = 'base';
    this.openPanel(id);
  }

  /** Dopo l'albero: scorta e moduli aggiornati. */
  refreshAfterTree() {
    this.updateStash();
    for (const id of BUILDINGS) this.redrawSpot(id);
    this.refreshNav();
  }



  private btn(label: string, x: number, y: number, w: number, enabled: boolean, onClick: () => void, size = 16, primary = false) {
    const b = new Button(this, label, w, 40, () => enabled && onClick(), size);
    b.setPosition(x, y).setAlpha(enabled ? 1 : 0.45);
    if (primary && enabled) b.setPrimary();
    return b;
  }

  private toast(msg: string, color: number) {
    const { width } = view(this);
    // con l'albero aperto (Ricerca, Arsenale) l'avviso va disegnato nella sua scena, altrimenti resta sotto e non si vede
    const S: Phaser.Scene = this.scene.isActive('Tree') ? this.scene.get('Tree') : this;
    this.lastToast?.destroy();
    const ty = this.portrait ? 160 : 90;
    // avviso: vetro scuro con una barretta del colore del messaggio, testo normale (prima riga come titolo)
    const w = Math.min(440, width - 40), [first, ...rest] = msg.split('\n');
    const head = heading(S, 18, 12, first.charAt(0) + first.slice(1).toLowerCase(), 14).setWordWrapWidth(w - 30);
    const more = rest.length ? body(S, 18, head.y + head.height + 4, rest.join('\n'), 12, OPS.body, w - 30) : null;
    const h = (more ? more.y + more.height : head.y + head.height) + 12;
    const bg = S.add.rectangle(0, 0, w, h, OPS.panel, 0.94).setOrigin(0).setStrokeStyle(1, OPS.edge, 0.4);
    const bar = S.add.rectangle(0, 0, 3, h, color).setOrigin(0);
    const t = (this.lastToast = S.add.container(width / 2 - w / 2, ty - 20, [bg, bar, head, ...(more ? [more] : [])]).setDepth(60).setAlpha(0));
    S.tweens.add({ targets: t, alpha: 1, y: ty - 10, duration: 220 });
    S.tweens.add({ targets: t, alpha: 0, delay: 2800, duration: 400, onComplete: () => t.destroy() });
  }

}
