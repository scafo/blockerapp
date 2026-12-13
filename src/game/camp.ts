// Accampamento: edifici, cantiere, spedizioni e ciò che cambiano nelle run. Niente Phaser.
import type { MapId } from '../map/region';
import { BALANCE, type AbilityType, type Resource, type CampaignId, type CivId, type FrontDef, type UnitType } from '../config/balance';
import { civMods, civUnlocked, civInfo } from './civs';
import { BASE_MODS, combine, type Mods } from './mods';
import { techMods } from './tech';
import type { BuildingId, ExpeditionKind, Profile } from '../save/storage';
import type { LoadData } from '../scenes/LoadScene';
import { RESOURCES, bagTotal, type Bag } from './resources';
import { nextMission, type MissionDef } from './mission';
import { scenarioById, scenarioMission } from './scenarios';

export const BUILDINGS: BuildingId[] = ['arsenale', 'laboratorio', 'comando', 'radar', 'deposito'];
export const EXPEDITIONS: ExpeditionKind[] = ['breve', 'media', 'lunga'];
const C = BALANCE.camp;

/** Opzioni di una run decise dall'accampamento. */
export interface RunOptions {
  stake: Bag; // risorse messe in gioco (già tolte dal Deposito all'avvio)
  stakeMult: number; // moltiplicatore del guadagno oltre la puntata
  exitFee: number; // ritirata: quota dello zaino persa
  stakeInsurance: number; // quota della puntata che torna se non vinci (Deposito)
  playerName: string; // nome del comandante ('' = TU)
  humans?: number[]; // multiplayer: fazioni giocate da persone (la prima è l'ospite); assente = solo tu (fazione 0)
  net?: { me: number; host: boolean; names: string[]; ids: string[]; empires: number; militias: boolean }; // multiplayer: io, nomi dei giocatori (come `humans`), IA scelte
  units: UnitType[];
  unitHpMult: number;
  unitBoost: Partial<Record<UnitType, UnitBoost>>; // potenziamenti dell'Arsenale per reparto
  events: number; // 0 nessuno, 1 comuni, 2 anche rari
  eliminatedLoss: number;
  retreatBonus: number;
  tutorial: boolean; // prima run guidata
  fog: boolean; // nebbia di guerra
  civ: CivId; // civiltà del giocatore
  campaign: CampaignId;
  endMs: number; // durata della campagna (Centro di Comando: un po' di tempo in più)
  front: FrontDef; // difficoltà: forza delle IA
  frontIndex: number;
  techs: string[]; // ricerche fatte (sbloccano costruzioni)
  campaignLootMult: number; // campagne lunghe = più risorse a casa
  mods: Mods;
  abilities: AbilityType[]; // abilità a ricarica sbloccate
  maxUnitsBonus: number;
  abilityCdMult: number;
  world?: WorldCarry; // impero persistente: cosa riporti dalla campagna precedente in questo mondo
  sandbox?: SandboxConfig; // partita libera: niente bottino a casa, si sceglie dove partire
  mission?: MissionDef; // campagna a capitoli: la missione da giocare (src/game/mission.ts)
}

/** Sandbox (Nico, 25 novembre 2026): si cala sulla mappa, si sceglie dove mettersi, con truppe e risorse scelte prima. */
export interface SandboxConfig {
  troops: number; resources: number; front: number; minutes: number;
  // (Nico: "quali truppe vuoi avere, la velocità, che nazione vuoi essere, quale dottrina, il livello delle truppe")
  civ: CivId; units: UnitType[]; level: number; speed: number; doctrine: SandboxDoctrine;
  map?: MapId; // carta (Nico, 26 novembre 2026: "mappe più specifiche, Europa o i continenti"); senza = mondo
  scenario?: string; // scenario storico (game/scenarios.ts): l'Europa con le potenze già schierate
  nation?: number; // potenza guidata nello scenario (indice nelle sue fazioni)
  daily?: string; // Fronte del Giorno: il giorno (YYYY-MM-DD UTC), stesse regole e carta per tutti (online/daily.ts)
}
export type SandboxDoctrine = 'none' | 'assalto' | 'difesa' | 'logistica';

/** Dottrine della sandbox: un modo di fare la guerra, coi moltiplicatori del gioco. */
export const SANDBOX_DOCTRINES: Record<SandboxDoctrine, { name: string; desc: string; mods: Partial<Mods> }> = {
  none: { name: 'None', desc: 'No doctrine', mods: {} },
  assalto: { name: 'Assault', desc: 'Units hit 15% harder, attacks cost 25% less', mods: { unitAttackMult: 1.15, attackCostMult: 0.75 } },
  difesa: { name: 'Defence', desc: 'Your provinces hold 30% better', mods: { ownedDefenseMult: 1.3, bunkerMult: 1.3 } },
  logistica: { name: 'Logistics', desc: 'Units cost 15% less, faster advances', mods: { unitCostMult: 0.85, flowSpeedMult: 1.3 } },
};

/** Livello delle truppe della sandbox: vita e attacco dei reparti (come i potenziamenti dell'Arsenale). */
export const SANDBOX_LEVELS = [1, 1.15, 1.3, 1.5];

/** Opzioni della sandbox: quelle del profilo (armi, ricerche), ma niente puntata, niente nebbia, durata scelta (0 = senza limite). */
export function sandboxOptions(p: Profile, cfg: SandboxConfig, mp = false): RunOptions {
  const o = runOptions(p), lv = SANDBOX_LEVELS[cfg.level] ?? 1;
  // potenza, dottrina e livello scelti qui. Contro le IA valgono anche Ricerca e Arsenale del profilo; in multiplayer partono
  // tutti uguali: niente potenziamenti né base di chi apre la stanza, tutte le costruzioni e abilità per tutti (Nico, 3 dicembre 2026)
  const mods = combine(...civMods(cfg.civ), ...(mp ? [] : techMods(p)), SANDBOX_DOCTRINES[cfg.doctrine].mods, { unitHpMult: lv, unitAttackMult: lv });
  const unique = BALANCE.civs[cfg.civ].unit as UnitType;
  const units = cfg.units.filter((u) => !Object.values(BALANCE.civs).some((c) => c.unit === u) || u === unique);
  // difficoltà: quattro livelli suoi (BALANCE.difficulty), non i fronti della campagna
  const level = Math.min(BALANCE.difficulty.length - 1, Math.max(0, cfg.front));
  const fair: Partial<RunOptions> = mp ? {
    techs: Object.values(BALANCE.works).map((w) => w.tech).filter(Boolean),
    abilities: [...new Set(Object.values(BALANCE.tech).map((t) => t.ability).filter((a): a is AbilityType => !!a))],
    maxUnitsBonus: C.comandoMaxUnitsBonus[0], abilityCdMult: C.comandoAbilityCdMult[0], events: C.comandoEvents[0],
  } : {};
  return { ...o, ...fair, tutorial: false, fog: false, sandbox: cfg, stake: emptyStake(), exitFee: 0, front: BALANCE.difficulty[level], frontIndex: level,
    endMs: cfg.minutes ? cfg.minutes * 60_000 : Number.MAX_SAFE_INTEGER, world: undefined,
    civ: cfg.civ, mods, units: units.length ? units : ['fanteria'],
    unitHpMult: mp ? lv : lv * C.arsenaleHpMult[p.buildings.arsenale], unitBoost: mp ? {} : unitBoosts(p.techs) };
}

/** Sandbox con uno scenario: le opzioni della sandbox più la missione dello scenario (`total` = province d'Europa, `mine` = le tue). */
export function scenarioOptions(p: Profile, cfg: SandboxConfig, total: number, mine: number): RunOptions {
  const o = sandboxOptions(p, cfg), sc = scenarioById(cfg.scenario);
  if (!sc) return o;
  const M = scenarioMission(sc, cfg.nation ?? 0, total, mine, cfg.minutes);
  const units = [...new Set<UnitType>([...o.units, ...(Object.keys(M.you.army ?? {}) as UnitType[])])];
  return { ...o, mission: M, units, endMs: M.timeMs || Number.MAX_SAFE_INTEGER };
}

/** Opzioni di una missione della campagna: base, armi e ricerche del profilo; teatro, forza delle IA, durata e obiettivi della
 *  missione. Niente puntata né eventi a carta; la prima missione usa le regole della run guidata. */
export function missionOptions(p: Profile, M: MissionDef): RunOptions {
  const o = runOptions(p), lv = Math.min(BALANCE.fronts.length - 1, Math.max(0, M.level));
  const front: FrontDef = { ...BALANCE.fronts[lv], ...(M.ai ?? {}) };
  // reparti della missione: quelli tuoi, quelli che insegna e quelli che ti presta (si schierano anche se non ricercati)
  const units = [...new Set<UnitType>([...o.units, ...(M.teach ?? []), ...(Object.keys(M.you.army ?? {}) as UnitType[])])];
  return { ...o, mission: M, tutorial: !!M.tutorial, fog: !M.tutorial && o.fog, stake: emptyStake(), stakeMult: 1, exitFee: 0, front, frontIndex: lv,
    endMs: M.timeMs || Number.MAX_SAFE_INTEGER, world: undefined, events: 0, campaignLootMult: front.lootMult, units };
}

/** Moltiplicatori di un reparto solo (vita, danni, costo in truppe). */
export interface UnitBoost { hp: number; atk: number; cost: number }

/** Potenziamenti per reparto dalle ricerche fatte dell'Arsenale (si moltiplicano). */
export function unitBoosts(techs: string[]): Partial<Record<UnitType, UnitBoost>> {
  const out: Partial<Record<UnitType, UnitBoost>> = {};
  for (const id of techs) {
    const b = BALANCE.tech[id]?.boost;
    if (!b) continue;
    const o = (out[b.unit] ??= { hp: 1, atk: 1, cost: 1 });
    o.hp *= b.hp ?? 1;
    o.atk *= b.atk ?? 1;
    o.cost *= b.cost ?? 1;
  }
  return out;
}

/** Quello che una campagna eredita dalla precedente nello stesso mondo. */
export interface WorldCarry {
  campaign: number; // campagne già chiuse in questo mondo (cambia il caso delle IA e degli eventi)
  core: number[]; // province del nucleo
  rivals: { id: number; relation: 'guerra' | 'pace' | 'alleanza'; opinion: number }[];
}

/** Tutto sbloccato, niente eventi: usato dal simulatore e come ripiego. */
export const DEFAULT_OPTIONS: RunOptions = {
  units: ['fanteria', 'ricognitori', 'artiglieria'], unitHpMult: 1, unitBoost: {}, events: 0,
  eliminatedLoss: BALANCE.end.eliminatedLoss, retreatBonus: 0, tutorial: false, fog: false,
  civ: 'republica', campaign: 'standard', playerName: '', stake: { metallo: 0, benzina: 0, cibo: 0 }, stakeMult: 1, exitFee: 0, stakeInsurance: 0, endMs: BALANCE.campaigns.standard.durationMs, campaignLootMult: 1, mods: BASE_MODS,
  front: BALANCE.fronts[0], frontIndex: 0, techs: [],
  abilities: [], maxUnitsBonus: 0, abilityCdMult: 1,
};

/** Truppe sbloccate dall'albero della ricerca (ramo Armamenti): Fanteria sempre, il resto si ricerca. */
export function unlockedUnits(p: Profile, civ: CivId = activeCiv(p)): UnitType[] {
  const units: UnitType[] = ['fanteria'];
  for (const id of p.techs) {
    const t = BALANCE.tech[id];
    if (t?.unit) units.push(t.unit);
    if (t?.unique) units.push(civInfo(civ).unit);
  }
  return units;
}

/** Abilità ricercate (Ricognizione aerea, Bombardamento). */
export const unlockedAbilities = (p: Profile): AbilityType[] =>
  p.techs.map((id) => BALANCE.tech[id]?.ability).filter((a): a is AbilityType => !!a);

/** Truppe della campagna: niente mazzo (2026-10-12, Nico), in campagna ci sono tutte quelle sbloccate. */
export function deckOf(p: Profile, civ: CivId = activeCiv(p)): UnitType[] {
  return unlockedUnits(p, civ);
}

/** Civiltà e durata davvero disponibili (le scelte si sbloccano con le campagne giocate). */
export const civChoice = (p: Profile) => p.runs >= BALANCE.progression.civChoiceAfterRuns;
export const campaignChoice = (p: Profile) => p.runs >= BALANCE.progression.campaignChoiceAfterRuns;
export const activeCiv = (p: Profile): CivId => (civChoice(p) && civUnlocked(p, p.civ) ? p.civ : 'republica');
export const activeCampaign = (p: Profile): CampaignId => (campaignChoice(p) ? p.campaign : 'standard');
/** Fronte scelto (mai oltre l'ultimo sbloccato). */
export const activeFront = (p: Profile): number => Math.max(0, Math.min(p.front ?? 0, frontOpen(p), BALANCE.fronts.length - 1));
/** Ultimo fronte giocabile: sbloccato vincendo il precedente, e serve il Centro di Comando almeno al numero del fronte − 1. */
export const frontOpen = (p: Profile): number => Math.min(p.frontMax ?? 0, Math.max(0, p.buildings.comando));

/** Potenza del giocatore: livelli delle postazioni e ricerche fatte (si confronta con quella consigliata del fronte). */
export function playerPower(p: Profile): number {
  const W = BALANCE.power;
  const b = p.buildings;
  return b.arsenale * W.arsenale + b.comando * W.comando + b.laboratorio * W.laboratorio + b.deposito * W.deposito + b.radar * W.radar
    + p.techs.filter((id) => id in BALANCE.tech).length * W.tech;
}

export const FRONT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** Fronte attivo pronto per la visualizzazione: indice, numero romano, i dati, la tua potenza, se sei più debole del consigliato. */
export function displayFront(p: Profile): { index: number; roman: string; def: FrontDef; power: number; weak: boolean } {
  const index = activeFront(p), def = BALANCE.fronts[index], power = playerPower(p);
  return { index, roman: FRONT_ROMAN[index], def, power, weak: power < def.power };
}

export interface PowerPlan {
  yours: number;
  recommended: number;
  gap: number; // quanto manca (0 se sei già pronto)
  ready: boolean;
}

/** Confronta la tua potenza con quella consigliata per un fronte (di base quello attivo). */
export function powerPlan(p: Profile, target: number = activeFront(p)): PowerPlan {
  const yours = playerPower(p);
  const clamped = Math.max(0, Math.min(target, BALANCE.fronts.length - 1));
  const recommended = BALANCE.fronts[clamped].power;
  return { yours, recommended, gap: Math.max(0, recommended - yours), ready: yours >= recommended };
}

/** Dati per avviare una missione della campagna (di base la prossima da vincere). Seme fisso per missione: rigiocandola la
 *  carta e i nemici partono uguali, come un livello. */
export function missionLoad(p: Profile, M: MissionDef = nextMission(p.missions)): LoadData {
  return { next: 'Run', data: { seed: `mission-${M.id}`, opts: missionOptions(p, M) } };
}

/** Dati per avviare subito la campagna (tasto GIOCA nelle schermate): la prossima missione. */
export function lastRunConfig(p: Profile): LoadData {
  return missionLoad(p);
}

export interface BaseAlert {
  id: 'cantiere-libero' | 'ricerca-ferma' | 'squadra-rientrata' | 'deposito-pieno';
  urgent: boolean;
}

/** Condizioni che meritano un avviso nella base: unica fonte, le schermate la leggono senza duplicarla. */
export function baseAlerts(p: Profile, now: number): BaseAlert[] {
  const out: BaseAlert[] = [];
  if (!p.construction) out.push({ id: 'cantiere-libero', urgent: false });
  if (!p.research) out.push({ id: 'ricerca-ferma', urgent: false });
  if (p.expedition && p.expedition.until <= now) out.push({ id: 'squadra-rientrata', urgent: true });
  const cap = stashCap(p);
  if (Number.isFinite(cap) && bagTotal(p.stash) >= cap * 0.9) out.push({ id: 'deposito-pieno', urgent: true });
  return out;
}

const emptyStake = (): Bag => ({ metallo: 0, benzina: 0, cibo: 0 });

/** Puntata scelta, ridotta a quella che il Deposito può coprire. */
export function stakeIndex(p: Profile): number {
  let k = Math.min(p.stake ?? 0, BALANCE.stake.options.length - 1);
  while (k > 0 && !canStake(p, k)) k--;
  return k;
}

/** Risorse di una puntata: divise in parti uguali tra le tre risorse, cresce col bottino del fronte e della durata. */
export function stakeOf(k: number, p: Profile): Bag {
  const mult = BALANCE.fronts[activeFront(p)].lootMult * BALANCE.campaigns[activeCampaign(p)].lootMult;
  const n = Math.floor((BALANCE.stake.options[k] * mult) / 3);
  return { metallo: n, benzina: n, cibo: n };
}

export const canStake = (p: Profile, k: number) => canAfford(p.stash, stakeOf(k, p));

export const stakeBag = (p: Profile): Bag => stakeOf(stakeIndex(p), p);

export function runOptions(p: Profile): RunOptions {
  const { arsenale, comando, deposito, radar } = p.buildings;
  const tutorial = p.runs === 0;
  const civ = activeCiv(p), campaign = activeCampaign(p), front = tutorial ? 0 : activeFront(p);
  // la run guidata resta semplice: niente bonus
  const mods = tutorial ? { ...BASE_MODS } : combine(...civMods(civ), ...techMods(p), { fogBonus: C.radarFogBonus[radar], fogIntel: C.radarIntel[radar] },
    ...supplyMods(p));
  const units = deckOf(p, civ);
  if (p.test) Object.assign(mods, { startTroops: mods.startTroops + BALANCE.test.startTroops });
  if (!tutorial) mods.growthMult *= C.comandoGrowthMult[comando]; // il Centro di Comando organizza la leva
  return {
    abilities: tutorial ? [] : unlockedAbilities(p),
    maxUnitsBonus: C.comandoMaxUnitsBonus[comando],
    abilityCdMult: C.comandoAbilityCdMult[comando] * (p.test ? BALANCE.test.abilityCdMult : 1),
    civ, campaign, mods, playerName: p.name ?? '',
    stake: tutorial ? emptyStake() : stakeBag(p), stakeMult: tutorial ? 1 : BALANCE.stake.mult[stakeIndex(p)],
    exitFee: tutorial ? 0 : Math.max(0, BALANCE.stake.exitFee - C.depositoRetreatBonus[deposito]),
    stakeInsurance: C.depositoStakeInsurance[deposito],
    endMs: BALANCE.campaigns[campaign].durationMs + C.comandoTimeBonusMs[comando],
    campaignLootMult: BALANCE.campaigns[campaign].lootMult * BALANCE.fronts[front].lootMult,
    front: BALANCE.fronts[front],
    frontIndex: front,
    techs: tutorial ? [] : [...p.techs],
    units,
    unitHpMult: C.arsenaleHpMult[arsenale] * mods.unitHpMult,
    unitBoost: tutorial ? {} : unitBoosts(p.techs),
    events: C.comandoEvents[comando],
    eliminatedLoss: C.depositoLoss[deposito],
    retreatBonus: C.depositoRetreatBonus[deposito],
    tutorial,
    fog: p.runs > 0, // niente nebbia nella run guidata: un sistema nuovo alla volta
  };
}

export const nextLevel = (p: Profile, id: BuildingId) => C.buildings[id][p.buildings[id]] ?? null;

export const canAfford = (stash: Bag, cost: Bag) => RESOURCES.every((r) => stash[r] >= cost[r]);

const pay = (stash: Bag, cost: Bag) => RESOURCES.forEach((r) => (stash[r] -= cost[r]));

export type BuildBlock = 'max' | 'busy' | 'cost' | 'comando';

export function buildBlock(p: Profile, id: BuildingId): BuildBlock | null {
  const lvl = nextLevel(p, id);
  if (!lvl) return 'max';
  if (id !== 'comando' && p.buildings[id] >= p.buildings.comando + 1) return 'comando'; // il Centro di Comando sblocca tutto
  if (p.construction) return 'busy';
  if (!canAfford(p.stash, lvl.cost)) return 'cost';
  return null;
}

export function startBuild(p: Profile, id: BuildingId, now: number): boolean {
  if (buildBlock(p, id)) return false;
  const lvl = nextLevel(p, id)!;
  pay(p.stash, lvl.cost);
  p.construction = { id, until: now + (p.test ? 0 : lvl.timeSec * 1000) };
  return true;
}

/** Chiude il cantiere se il tempo è passato; ritorna l'edificio completato. */
export function settle(p: Profile, now: number): BuildingId | null {
  if (!p.construction || p.construction.until > now) return null;
  const id = p.construction.id;
  p.buildings[id]++;
  p.construction = null;
  return id;
}

export const expeditionCost = (kind: ExpeditionKind) => C.expeditions[kind].cost;
/** Durata di una spedizione (la ricerca Estrazione+ la accorcia). */
export const expeditionTimeSec = (p: Profile, kind: ExpeditionKind) => Math.round(C.expeditions[kind].timeSec * combine(...techMods(p)).expeditionTimeMult);

export function startExpedition(p: Profile, kind: ExpeditionKind, now: number, rnd: () => number = Math.random): boolean {
  const E = C.expeditions[kind];
  if (p.expedition || p.stash.cibo < E.cost) return false;
  p.stash.cibo -= E.cost;
  const m = BALANCE.fronts[activeFront(p)].lootMult; // le squadre tornano con di più nei fronti avanzati
  const roll = (r: readonly [number, number]) => Math.round((r[0] + Math.floor(rnd() * (r[1] - r[0] + 1))) * m);
  p.expedition = { kind, until: now + (p.test ? 0 : expeditionTimeSec(p, kind) * 1000), reward: { metallo: roll(E.metallo), benzina: roll(E.benzina), cibo: roll(E.cibo) } };
  return true;
}

/** Capienza del Deposito per risorsa (modalità test: senza limite). */
export const stashCap = (p: Profile): number => (p.test ? Infinity : C.depositoCap[p.buildings.deposito] ?? C.depositoCap[0]);

/** Aggiunge alla scorta fino alla capienza; ritorna quanto va perso perché il Deposito è pieno. */
export function addToStash(p: Profile, bag: Bag): number {
  const cap = stashCap(p);
  let lost = 0;
  for (const r of RESOURCES) {
    const v = p.stash[r] + bag[r];
    lost += Math.max(0, v - Math.max(cap, p.stash[r]));
    p.stash[r] = Math.min(v, Math.max(cap, p.stash[r]));
  }
  return lost;
}

// ---------- mercato ----------

export type SupplyId = keyof typeof BALANCE.shop.supplies;
export const SUPPLIES = Object.keys(BALANCE.shop.supplies) as SupplyId[];
const supplyMods = (p: Profile): Partial<Mods>[] =>
  (p.supplies ?? []).filter((k): k is SupplyId => k in BALANCE.shop.supplies).map((k) => BALANCE.shop.supplies[k].mods as Partial<Mods>);

/** Scambio al Mercato: dai `give` di una risorsa, ricevi `get` di un'altra. */
export function trade(p: Profile, from: Resource, to: Resource): boolean {
  const T = BALANCE.shop.trade;
  if (from === to || p.stash[from] < T.give) return false;
  p.stash[from] -= T.give;
  addToStash(p, { metallo: 0, benzina: 0, cibo: 0, [to]: T.get });
  return true;
}

/** Rifornimento per la prossima campagna (uno per tipo). */
export function buySupply(p: Profile, k: SupplyId): boolean {
  const cost = BALANCE.shop.supplies[k].cost;
  if ((p.supplies ?? []).includes(k) || !canAfford(p.stash, cost)) return false;
  pay(p.stash, cost);
  p.supplies = [...(p.supplies ?? []), k];
  return true;
}

/** Col metallo si finiscono solo i lavori a cui manca poco (`shop.rushMaxMin`); quelli lunghi col Lume. */
export const rushable = (until: number, now: number) => until - now <= BALANCE.shop.rushMaxMin * 60_000;

/** Metallo per finire subito un lavoro che finisce a `until`. */
export const rushCost = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / 60_000)) * BALANCE.shop.rushPerMin;

/** Finisce subito il cantiere o la ricerca pagando metallo (poi settle/settleResearch li chiudono). */
export function rush(p: Profile, what: 'construction' | 'research', now: number): boolean {
  const job = p[what];
  if (!job || job.until <= now || !rushable(job.until, now)) return false;
  const cost = rushCost(job.until, now);
  if (p.stash.metallo < cost) return false;
  p.stash.metallo -= cost;
  job.until = now;
  return true;
}

/** Campagna lasciata a metà (app chiusa): la puntata rientra come in una ritirata. Ritorna quanto è rientrato (0 = niente). */
export function recoverStake(p: Profile): number {
  const a = p.activeStake;
  if (!a) return 0;
  p.activeStake = null;
  const back = Object.fromEntries(RESOURCES.map((r) => [r, Math.floor(a.bag[r] * (1 - a.fee))])) as Bag;
  addToStash(p, back);
  return RESOURCES.reduce((n, r) => n + back[r], 0);
}

export function collectExpedition(p: Profile, now: number): Bag | null {
  if (!p.expedition || p.expedition.until > now) return null;
  const r = p.expedition.reward;
  addToStash(p, r);
  p.expedition = null;
  p.expeditionsDone++;
  return r;
}

/** Modalità test: tutte le postazioni al massimo, tutte le ricerche, risorse piene, civiltà sbloccate, timer istantanei. */
export function enableTestMode(p: Profile) {
  const T = BALANCE.test;
  p.test = true;
  for (const id of BUILDINGS) p.buildings[id] = C.buildings[id].length;
  p.techs = Object.keys(BALANCE.tech);
  p.stash = { metallo: T.stash, benzina: T.stash, cibo: T.stash };
  p.runs = Math.max(p.runs, T.runs);
  p.wins = Math.max(p.wins, T.wins);
  p.expeditionsDone = Math.max(p.expeditionsDone, T.expeditions);
  p.construction = null;
  p.research = null;
  if (p.expedition) p.expedition.until = 0;
}

export const tents = (p: Profile) => Math.min(C.tentsMax, C.tentsBase + Math.floor(p.runs / 2));

export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(sec).padStart(2, '0')}`;
}
