// Campagna a capitoli (Nico, 28 novembre 2026: "conquisti solo dei pezzi di terra alla volta, ci saranno le missioni"; scelte:
// capitoli lineari come CoD, prima l'Europa, le prime missioni fanno da tutorial, contrattacchi e il Segnale tra una missione e
// l'altra). Ogni missione si gioca su un pezzo della carta d'Europa (il teatro): la terra fuori resta disegnata ma non si
// conquista (src/map/theatre.ts). Testi, luoghi e obiettivi in src/data/campaign.json, numeri generali in BALANCE.mission.
import type { MapId } from '../map/region';
import data from '../data/campaign.json';
import type { CivId, FrontDef, UnitType } from '../config/balance';
import type { Bag } from './resources';
import { provCenters, type FactionKind, type MissionMapSpec, type RunMap } from '../map/generate';
import type { WorldAsset } from '../map/worldAsset';
import { lonLat } from '../map/hexGrid';

export type LonLat = [number, number];
/** Obiettivo principale: prendere dei luoghi, tenerli fino allo scadere, avere N province, tenere N pozzi per un po',
 *  distruggere N reparti, far arrendere N reparti accerchiati. */
export type GoalKind = 'take' | 'hold' | 'provinces' | 'wells' | 'kills' | 'pocket' | 'reach' | 'works'; // works: N costruzioni finite nelle tue province
/** Stelle in più: finire in tempo, perdere pochi reparti, distruggerne tanti, prendere città, non perdere la partenza, far
 *  arrendere reparti in una sacca. */
export type StarKind = 'time' | 'losses' | 'kills' | 'cities' | 'keep' | 'pocket';
export type MissionKind = 'conquista' | 'difesa' | 'sfondamento' | 'sacca' | 'raid' | 'frammento' | 'assedio';
export type Army = Partial<Record<UnitType, number>>;

/**
 * Regia della missione: ogni battuta scatta una volta quando succede `on` e fa le sue `do`. Le azioni che toccano il gioco
 * (rinforzi, risorse, vittoria) le fa la partita; le altre (camera, cartellini, frecce, il generale che parla, la mano che
 * mostra il gesto) le mostra l'interfaccia. Luoghi in [lon, lat]: la provincia più vicina.
 */
export type BeatTrigger =
  | { on: 'start' } | { on: 'time'; ms: number } | { on: 'after'; beat: string; ms?: number } | { on: 'phase'; n: number }
  | { on: 'take' | 'lose' | 'reach'; at: LonLat } | { on: 'contact' } | { on: 'battle' } | { on: 'lost' }
  | { on: 'units' | 'kills' | 'provinces'; n: number } | { on: 'cmd'; k: string }
  // tutorial della camera (Nico, 1 dicembre 2026: "mostrare cosa vuol dire se si zooma fino dentro"): zoom fra min e max,
  // carta trascinata per almeno px pixel
  | { on: 'zoom'; min?: number; max?: number } | { on: 'pan'; px?: number } | { on: 'selected'; n: number }; // selected: reparti scelti insieme
export type CoachDo = 'select' | 'move' | 'deploy' | 'line' | 'nation' | 'zone' | 'divide' | 'merge' | 'build' | 'pause' | 'note' | 'none'; // note: solo la scritta in alto; build: COSTRUISCI passo passo; pause: mano sul tasto pausa, poi la scritta
export type BeatAction =
  | { a: 'say'; title: string; text: string; touch?: string; pose?: AdvisorPose; who?: string; low?: boolean } // touch: testo per chi gioca col dito; low: scheda in basso
  | { a: 'banner'; title: string; sub?: string }
  | { a: 'camera'; at: LonLat; zoom?: number; high?: boolean } // high: il luogo in alto, sopra la scheda del generale
  | { a: 'mark'; id: string; at: LonLat; text: string; tone?: 'goal' | 'enemy' | 'info' }
  | { a: 'unmark'; id: string }
  | { a: 'arrow'; id: string; from: LonLat; to: LonLat; tone?: 'goal' | 'enemy' }
  | { a: 'unarrow'; id: string }
  | { a: 'coach'; do: CoachDo; at?: LonLat; text?: string; touch?: string }
  | { a: 'spawn'; side: number; at: LonLat; army: Army; guard?: boolean } // guard: restano a presidiare la provincia
  | { a: 'give'; troops?: number; loot?: number }
  | { a: 'ai'; on: boolean } // sveglia (o ferma) i nemici
  | { a: 'unlock'; ui: HudLock[] } // mostra pezzi dell'interfaccia appena spiegati
  | { a: 'win' } | { a: 'fail'; text: string };
/** Pezzi dell'interfaccia che una missione può tenere nascosti finché non li spiega. */
export type HudLock = 'economy' | 'build' | 'lines' | 'extract' | 'pause' | 'speed' | 'map' | 'units' | 'orders' | 'group';
/** need: la battuta aspetta che sia già scattata quella con questo id (passi del tutorial in fila). */
export interface Beat { id?: string; need?: string; on: BeatTrigger; do: BeatAction[] }

export interface MissionGoal { kind: GoalKind; at?: LonLat[]; n?: number; holdMs?: number; text: string }
export interface MissionStar { kind: StarKind; ms?: number; n?: number; text: string }
/** Una fazione della missione: dove parte, quante province ha già, reparti, bunker sul lato verso di te. */
export interface MissionSide { kind: 'empire' | 'bot'; civ?: CivId; at: LonLat; land: number; army?: Army; bunkers?: number; troops?: number; countries?: string[]; areas?: [number, number][][]; name?: string }

export interface MissionDef {
  id: string;
  title: string;
  kind: MissionKind;
  place: string; // dove, per il briefing
  image: string; // foto del briefing
  briefing: string[]; // intercettazioni e ordini, in ordine
  area: { countries: string[]; box?: [number, number, number, number] }; // nazioni (nomi di Natural Earth) e riquadro lon/lat
  you: { at: LonLat; land: number; army?: Army; troops?: number; loot?: number; countries?: string[]; areas?: [number, number][][]; name?: string }; // countries: parte con tutte le province di quelle nazioni (scenari della sandbox)
  enemies: MissionSide[];
  level: number; // forza delle IA: indice di BALANCE.fronts
  ai?: Partial<FrontDef>; // ritocchi alla forza (offensive più fitte in difesa, ecc.)
  timeMs: number; // 0 = senza limite
  goal: MissionGoal;
  stars: MissionStar[];
  reward: Bag;
  tutorial?: boolean; // regole della vecchia run guidata (province comprate con le truppe): nessuna missione le usa più
  guide?: boolean; // frecce della guida sui reparti (prima missione): schiera, manda, prendi (Nico, 28 novembre 2026: niente province comprate)
  teach?: UnitType[]; // reparti nuovi della missione (Nico, 28 novembre 2026: "la campagna fa il tutorial delle truppe piano piano"):
  // si schierano anche se non ancora ricercati e all'inizio compare la loro scheda col video
  hints?: MissionHint[]; // consigli: spiegano il gioco un pezzo alla volta
  // regia della campagna (Nico, 29 novembre 2026: "il gioco stesso deve aprirti le mappe, mettere dei cartellini"): fasi dopo
  // l'obiettivo iniziale, battute a tempo o su ciò che succede, e niente reparti nuovi se la missione è a reparti contati
  phases?: MissionGoal[];
  script?: Beat[];
  noDeploy?: boolean;
  calm?: boolean; // nemici fermi finché una battuta non li sveglia ({ a: 'ai', on: true })
  lock?: HudLock[]; // interfaccia nascosta all'inizio ({ a: 'unlock' } la mostra)
  // presidi (Nico, 3 dicembre 2026: "battaglie più grandi, nemici seri"; giocate tutte con scripts/mission-play.ts: l'esercito
  // nemico partiva tutto dalla sua capitale e le mete, vuote, cadevano in mezzo minuto): reparti fermi su un luogo, della
  // fazione che lo tiene all'inizio. Non vanno all'attacco: la meta si prende battendo loro
  garrisons?: { at: LonLat; army: Army; side?: number }[]; // side: se il luogo è terra libera, lo prende questa fazione (1 = enemies[0])
  noRaise?: boolean; // i nemici non arruolano reparti nuovi: si combatte solo contro quelli scritti (esercito, presidi, ondate della regia)
  // noCut: niente resa dei reparti tagliati fuori dai rifornimenti (prime missioni: la regola si spiega più avanti; Nico, 1 dicembre
  // 2026, i reparti a Lucerna si arrendevano senza che nessuno avesse detto perché)
  noCut?: boolean;
  // scenari della sandbox: carta e rapporti di partenza (indici delle fazioni: 0 = tu, k + 1 = enemies[k]); senza = guerra con tutti
  map?: MapId;
  diplomacy?: { wars: [number, number][]; allies: [number, number][] };
}

/** Consiglio della missione: a tempo (atMs) o quando succede qualcosa: primo contatto coi reparti nemici, primo assalto tuo,
 *  offensiva nemica annunciata. Uno alla volta, nell'ordine scritto. */
/** pose: che foto del generale accompagna il consiglio (di base indica la mappa; all'offensiva nemica è allarmato). */
export interface MissionHint { atMs?: number; when?: 'contact' | 'siege' | 'offensive'; title: string; text: string; pose?: AdvisorPose }
export type AdvisorPose = 'brief' | 'point' | 'warn' | 'proud';

export interface ChapterDef { id: string; title: string; place: string; intro: string; missions: MissionDef[] }

export const CHAPTERS = data.chapters as ChapterDef[];
export const MISSIONS: MissionDef[] = CHAPTERS.flatMap((c) => c.missions);
export const missionById = (id: string) => MISSIONS.find((m) => m.id === id) ?? null;
export const chapterOf = (id: string) => CHAPTERS.find((c) => c.missions.some((m) => m.id === id)) ?? null;
/** Nomi delle potenze rivali nella campagna (uno per civiltà, restano da una missione all'altra). */
export const POWERS = data.powers as Record<CivId, { name: string; short: string; leader: string }>;

// ---------- carta della missione ----------

/** Distanza al quadrato in gradi, con la longitudine accorciata dalla latitudine. */
const d2 = (lon: number, lat: number, [x, y]: LonLat) => ((lon - x) * Math.cos((y * Math.PI) / 180)) ** 2 + (lat - y) ** 2;

/** Province in gioco: nazioni scelte, dentro il riquadro se c'è. */
export function theatreOf(world: WorldAsset, M: MissionDef): Uint8Array {
  const C = provCenters(world), names = new Set(M.area.countries), b = M.area.box;
  return Uint8Array.from(world.provCountry, (c, p) => {
    const lon = C[p * 2], lat = C[p * 2 + 1];
    if (Number.isNaN(lon) || names.size && !names.has(world.names[c])) return 0; // nessuna nazione indicata = tutta la terra della carta
    return !b || (lon >= b[0] && lat >= b[1] && lon <= b[2] && lat <= b[3]) ? 1 : 0;
  });
}

/** Teatro, partenze (una casella per fazione, nella provincia più vicina al luogo scelto) e tipi delle fazioni. */
export function missionMapSpec(world: WorldAsset, M: MissionDef): MissionMapSpec {
  const theatre = theatreOf(world, M), C = provCenters(world), used = new Set<number>();
  const sides: LonLat[] = [M.you.at, ...M.enemies.map((e) => e.at)];
  const provs = sides.map((at) => {
    let best = -1, bd = Infinity;
    for (let p = 0; p < theatre.length; p++) {
      if (!theatre[p] || used.has(p)) continue;
      const d = d2(C[p * 2], C[p * 2 + 1], at);
      if (d < bd) { bd = d; best = p; }
    }
    used.add(best);
    return best;
  });
  // casella di partenza: quella della provincia più vicina al suo centro
  const starts = provs.map((p) => {
    let best = -1, bd = Infinity;
    const c: LonLat = [C[p * 2], C[p * 2 + 1]];
    for (let i = 0; i < world.tileProv.length; i++) {
      if (world.tileProv[i] !== p) continue;
      const [lon, lat] = lonLat(i), d = d2(lon, lat, c);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  });
  const kinds: FactionKind[] = ['player', ...M.enemies.map((e) => e.kind)];
  return { theatre, starts, kinds };
}

/** Provincia in gioco più vicina a un luogo (obiettivi della missione). */
export function nearestProvince(map: RunMap, at: LonLat): number {
  let best = -1, bd = Infinity;
  map.provinces.forEach((p, k) => {
    if (!p.tiles.length || p.anchor < 0) return;
    const [lon, lat] = lonLat(p.anchor), d = d2(lon, lat, at);
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}

// ---------- progressi ----------

/** Stato della campagna nel profilo (`profile.missions`): stelle per missione (0 = mai vinta). */
export interface CampaignSave { stars: Record<string, number> }

/** Missioni aperte: tutte quelle vinte più la prima non ancora vinta (in ordine, come i capitoli di CoD). */
export function missionOpen(save: CampaignSave | undefined, id: string): boolean {
  const k = MISSIONS.findIndex((m) => m.id === id);
  return k === 0 || (k > 0 && (save?.stars[MISSIONS[k - 1].id] ?? 0) > 0);
}

/** Prossima missione da giocare: la prima non vinta (o l'ultima se sono tutte vinte). */
export function nextMission(save: CampaignSave | undefined): MissionDef {
  return MISSIONS.find((m) => !(save?.stars[m.id] ?? 0)) ?? MISSIONS[MISSIONS.length - 1];
}
