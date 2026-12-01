// Scenari della sandbox (Nico, 29 novembre 2026: "scenari tipo seconda guerra mondiale, con gli imperi che partono già pronti,
// tu ne scegli uno"): l'Europa con le nazioni vere raggruppate come all'epoca (confini di oggi), ogni potenza già padrona delle
// sue province con esercito e truppe. Le grandi si possono guidare; le piccole sono milizie che difendono casa. Si gioca con
// la macchina delle missioni (teatro, partenze, terre per nazione) ma come sandbox: niente bottino, niente stelle.
import data from '../data/scenarios.json';
import type { CivId } from '../config/balance';
import { REGIONS, type MapId } from '../map/region';
import type { Army, MissionDef, MissionSide } from './mission';
import { provCenters } from '../map/generate';
import type { WorldAsset } from '../map/worldAsset';

export interface ScenarioSide { name: string; countries: string[]; areas?: [number, number][][]; at: [number, number]; kind: 'empire' | 'bot'; playable: boolean; civ?: CivId; army?: Army; troops?: number }
// guerre e alleanze dell'epoca per nome della fazione: chi non c'è parte in pace (Nico: "in guerra con tutti non è storico")
export interface Scenario { id: string; title: string; year: string; desc: string; map?: MapId; sides: ScenarioSide[]; wars: [string, string][]; allies: [string, string][] }

export const SCENARIOS = data.scenarios as Scenario[];
export const scenarioById = (id: string | undefined) => SCENARIOS.find((s) => s.id === id) ?? null;

/** Missione dello scenario guidando `nation` (indice in sides). Si vince con metà delle province d'Europa (`total`), o, per chi
 *  ne ha già tante (`mine`, l'Unione Sovietica ha mezza carta), con un terzo di quelle degli altri in più. */
export function scenarioMission(sc: Scenario, nation: number, total: number, mine: number, minutes: number): MissionDef {
  const me = sc.sides[nation] ?? sc.sides.find((s) => s.playable)!;
  const side = (s: ScenarioSide): MissionSide => ({ kind: s.kind, civ: s.civ, at: s.at, land: 1, army: s.army, troops: s.troops, countries: s.countries, areas: s.areas, name: s.name });
  // fazioni come nella missione: 0 = tu, poi le altre nell'ordine dello scenario
  const order = [me, ...sc.sides.filter((s) => s !== me)], idx = (name: string) => order.findIndex((s) => s.name === name);
  const pairs = (l: [string, string][]) => l.map(([a, b]) => [idx(a), idx(b)] as [number, number]).filter(([a, b]) => a >= 0 && b >= 0);
  const n = Math.min(total - 1, Math.max(Math.round(total / 2), Math.round(mine + (total - mine) / 3)));
  return {
    id: `scenario-${sc.id}`, title: `${sc.title}, ${sc.year}`, kind: 'conquista', place: 'Europe', image: 'room-fronte', briefing: [sc.desc],
    area: { countries: REGIONS[sc.map ?? 'europa'].countries ?? [] }, map: sc.map ?? 'europa', diplomacy: { wars: pairs(sc.wars), allies: pairs(sc.allies) },
    you: { at: me.at, land: 1, army: me.army, troops: me.troops, countries: me.countries, areas: me.areas, name: me.name },
    enemies: sc.sides.filter((s) => s !== me).map(side),
    level: 0, timeMs: minutes * 60_000,
    goal: { kind: 'provinces', n, text: `Rule ${n} provinces of ${REGIONS[sc.map ?? 'europa'].name}` },
    stars: [], reward: { metallo: 0, benzina: 0, cibo: 0 },
  };
}

/** Pari/dispari: il punto (lon, lat) sta nel contorno? */
function inPoly(r: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Province della carta (`total`) e quelle con cui parte `nation` (`mine`), con la stessa regola della partita: prima i
 *  contorni storici, poi le nazioni intere. Servono all'obiettivo dello scenario. */
export function scenarioCounts(world: WorldAsset, sc: Scenario, nation: number, names: Set<string> | null): { total: number; mine: number } {
  const C = provCenters(world), me = sc.sides[nation] ?? sc.sides[0], order = [me, ...sc.sides.filter((s) => s !== me)];
  let total = 0, mine = 0;
  world.provCountry.forEach((c, p) => {
    const lon = C[p * 2], lat = C[p * 2 + 1];
    if (c < 0 || Number.isNaN(lon) || names && !names.has(world.names[c])) return;
    total++;
    const own = order.find((s) => s.areas?.some((r) => inPoly(r, lon, lat))) ?? order.find((s) => s.countries.includes(world.names[c]));
    if (own === me) mine++;
  });
  return { total, mine };
}
