// Genera la mappa di una run a partire dal seed: rovine, partenze (terreno e province vengono dalla carta pronta).
import { BALANCE, type Resource, type Terrain, type TileType } from '../config/balance';
import { createRng, randInt, type Rng } from './rng';
import { neighbors, center, hexDistance, lonLat, pixelToIndex, HEX_W, WORLD_H } from './hexGrid';
import { region as regionDef } from './region';
import { vToLat } from './projection';
import type { WorldAsset } from './worldAsset';
import { buildShapes, provinceAtPoint } from './provinceShapes';
import { isWall, setWall } from './theatre';

export interface Tile {
  i: number;
  type: TileType;
  terrain: Terrain;
  defense: number;
  loot: number;
  lootType: Resource;
  country: number; // nazione reale (−1 se sconosciuta)
  province: number; // provincia (−1 se nessuna)
  city: boolean;
  capital: boolean;
}

export interface Province {
  country: number; // nazione reale (−1 se nessuna)
  city: number; // casella della città (−1 se la provincia non ne ha)
  tiles: number[];
  /** province confinanti via terra */
  neighbors: number[];
  /** passaggio verso ogni vicina (stesso ordine di `neighbors`): la casella in mezzo al confine comune, o al guado. La strada
   *  e il collegamento disegnato vanno centro → passaggio → centro, così restano dentro le due province */
  via: number[];
  /** strada verso ogni vicina (stesso ordine di `neighbors`): le tappe fra il centro e il centro della vicina, esclusi i
   *  centri. Ogni tratto dritto fra due tappe resta sulla terra delle due province (o sul guado) */
  route: number[][];
  /** casella di riferimento: la città, o la casella più interna */
  anchor: number;
  /** terreno prevalente (dà la risorsa prodotta) */
  terrain: Terrain;
}

export const TERRAINS: Terrain[] = ['pianura', 'colline', 'montagne', 'deserto'];

export interface Nation {
  id: number; // indice nella CountryMap
  name: string;
  capital: number; // casella della capitale (−1 se nessuna)
  size: number;
  label: number; // casella dove scrivere il nome
}

/** Giocatore, impero (IA forte che si espande) o milizia provinciale (bot debole che difende la sua zona). */
export type FactionKind = 'player' | 'empire' | 'bot';

export interface RunMap {
  seed: string;
  tiles: (Tile | null)[]; // null = mare
  land: number[]; // indici delle caselle di terra
  starts: number[]; // [giocatore, ...imperi, ...milizie]
  kinds: FactionKind[]; // tipo di ogni fazione (stesso ordine di starts)
  regionSize: number; // caselle attraversabili raggiungibili dalla partenza del giocatore
  provinces: Province[];
  nations: Nation[];
  /** guadi: caselle di mare negli stretti brevi tra due province, attraversabili a piedi (1 = guado) */
  ford: Uint8Array;
  /** 1 = casella di passaggio fra due province (vedi Province.via) */
  linkTile: Uint8Array;
  /** dove si disegna una tappa della strada (x, y per casella; NaN = al centro della casella): le porte sui confini stretti */
  stopPos: Float32Array;
  /** centro (lon, lat) di ogni provincia della carta, anche fuori dal teatro (NaN = nessuna casella): pozzi di petrolio e
   *  luoghi delle missioni. Solo dove serve (carte coi giacimenti, missioni) */
  provLL?: Float32Array;
}

/** Missione (src/game/mission.ts): province in gioco (1 = dentro il teatro), partenze e tipi delle fazioni decisi a mano. */
export interface MissionMapSpec { theatre: Uint8Array; starts: number[]; kinds: FactionKind[] }

const M = BALANCE.map;

/** Centro (lon, lat) di ogni provincia della carta cotta: media delle sue caselle. */
export function provCenters(world: WorldAsset): Float32Array {
  const n = world.provCountry.length, sum = new Float64Array(n * 3);
  for (let i = 0; i < world.tileProv.length; i++) {
    const p = world.tileProv[i];
    if (p < 0) continue;
    const [lon, lat] = lonLat(i);
    sum[p * 3] += lon; sum[p * 3 + 1] += lat; sum[p * 3 + 2]++;
  }
  const out = new Float32Array(n * 2).fill(NaN);
  for (let p = 0; p < n; p++) if (sum[p * 3 + 2]) { out[p * 2] = sum[p * 3] / sum[p * 3 + 2]; out[p * 2 + 1] = sum[p * 3 + 1] / sum[p * 3 + 2]; }
  return out;
}


/**
 * Mappa alla Call of War: ogni casella di terra appartiene a una provincia (unità di conquista) dentro la sua nazione reale.
 * La griglia esagonale resta sotto, invisibile: serve per le forme, le pedine e le navi.
 */
export function generateMap(seed: string, world: WorldAsset, aiCount: number = BALANCE.ai.count, botCount: number = BALANCE.bots.count,
  aiDistance: [number, number] = BALANCE.fronts[0].aiDistance, spread = false, mission?: MissionMapSpec): RunMap {
  const rng = createRng(seed);
  const tp = world.tileProv;
  const tiles: (Tile | null)[] = new Array(tp.length).fill(null);
  const land: number[] = [];
  // missione: la terra fuori dal teatro resta muro (non mare), prima di cercare guadi e vicini
  const wall = mission ? Uint8Array.from(tp, (p) => (p >= 0 && !mission.theatre[p] ? 1 : 0)) : null;
  setWall(wall);
  let allLand = 0;

  for (let i = 0; i < tp.length; i++) {
    if (tp[i] < 0) continue;
    allLand++;
    if (wall?.[i]) continue;
    tiles[i] = {
      i, type: 'terra', terrain: TERRAINS[Math.max(0, world.tileTerrain[i])], defense: 0, loot: 0, lootType: 'metallo',
      country: world.provCountry[tp[i]], province: tp[i], city: false, capital: false,
    };
    land.push(i);
  }

  const { provinces, nations, ford, linkTile, stopPos } = buildProvinces(tiles, land, world);

  // Rovine sparse (insediamenti): in una missione in proporzione alla terra del teatro
  const ruins = Math.round((M.ruinsCount * land.length) / Math.max(1, allLand));
  for (let k = 0; k < ruins; k++) {
    const t = tiles[land[Math.floor(rng() * land.length)]]!;
    if (!t.city) t.type = 'rovine';
  }

  for (const i of land) {
    const t = tiles[i]!;
    t.defense = Math.max(1, Math.round(rollDefense(rng, t.type) * BALANCE.terrain[t.terrain].defense)); // colline e montagne si difendono meglio
    if (t.type === 'rovine') {
      t.lootType = pickWeighted(rng, BALANCE.loot.weights);
      t.loot = randInt(rng, BALANCE.loot[t.lootType][0], BALANCE.loot[t.lootType][1]);
    }
  }

  const starts = mission ? [...mission.starts] : pickStarts(rng, tiles, land, aiCount, provinces, aiDistance, spread);
  const dist = bfs(tiles, starts[0]);
  const region = land.filter((i) => dist[i] >= 0);
  const bots = mission ? [] : pickBots(rng, tiles, land, botCount, starts, dist, spread);
  const kinds: FactionKind[] = mission ? [...mission.kinds] : [...starts.map((_, k): FactionKind => (k === 0 ? 'player' : 'empire')), ...bots.map((): FactionKind => 'bot')];
  starts.push(...bots);
  // città e capitali più difese
  const P = BALANCE.provinces;
  for (const p of provinces) {
    if (p.city < 0) continue;
    const t = tiles[p.city]!;
    t.defense = Math.round(t.defense * P.cityDefenseMult) + P.cityDefenseBonus + (t.capital ? P.capitalDefenseBonus : 0);
  }
  const provLL = mission || BALANCE.oilFields[regionDef().id] ? provCenters(world) : undefined;
  return { seed, tiles, land, starts, kinds, regionSize: region.length, provinces, nations, ford, linkTile, stopPos, provLL };
}

/**
 * Province fisse della carta (scripts/build-map.ts): città nella casella più centrale di ogni provincia, capitale = la città
 * più vicina al cuore della nazione, confini tra province dalle caselle vicine.
 */
function buildProvinces(tiles: (Tile | null)[], land: number[], world: WorldAsset) {
  const P = BALANCE.provinces;
  const provinces: Province[] = world.provRings.map((_, p) => ({ country: world.provCountry[p], city: -1, tiles: [], neighbors: [], via: [], route: [], anchor: -1, terrain: 'pianura' }));
  for (const i of land) provinces[tiles[i]!.province].tiles.push(i);
  for (const p of provinces) {
    // terreno prevalente della provincia
    const n: Record<Terrain, number> = { pianura: 0, colline: 0, montagne: 0, deserto: 0 };
    for (const i of p.tiles) n[tiles[i]!.terrain]++;
    p.terrain = TERRAINS.reduce((a, b) => (n[b] > n[a] ? b : a), 'pianura');
  }
  const nearest = (list: number[], m: { x: number; y: number }) => list.reduce((a, b) => {
    const pa = center(a), pb = center(b);
    return Math.hypot(pb.x - m.x, pb.y - m.y) < Math.hypot(pa.x - m.x, pa.y - m.y) ? b : a;
  });
  for (const p of provinces) {
    if (!p.tiles.length) continue;
    p.anchor = nearest(p.tiles, centroid(p.tiles));
    if (p.tiles.length >= P.minTilesForCity) {
      p.city = p.anchor;
      tiles[p.city]!.city = true;
    }
  }
  // nazioni: nome sul cuore della parte principale, capitale = la città più vicina
  const nations: Nation[] = [];
  const byCountry = new Map<number, number[]>();
  for (const i of land) {
    const c = tiles[i]!.country;
    (byCountry.get(c) ?? byCountry.set(c, []).get(c)!).push(i);
  }
  for (const [c, all] of byCountry) {
    const seen = new Set<number>();
    let main: number[] = [];
    for (const i of all) {
      if (seen.has(i)) continue;
      const list = [i];
      seen.add(i);
      for (let h = 0; h < list.length; h++) {
        for (const n of neighbors(list[h])) if (n >= 0 && tiles[n]?.country === c && !seen.has(n)) { seen.add(n); list.push(n); }
      }
      if (list.length > main.length) main = list;
    }
    const label = nearest(main, centroid(main));
    const cities = provinces.filter((p) => p.country === c && p.city >= 0).map((p) => p.city);
    const capital = cities.length ? nearest(cities, center(label)) : -1;
    if (capital >= 0) tiles[capital]!.capital = true;
    nations.push({ id: c, name: world.names[c], capital, size: all.length, label });
  }
  // vicine = province con un tratto di confine in comune sulla carta disegnata (Nico, 28 novembre 2026: "fix province, la mappa
  // deve combaciare"): prima bastavano due caselle attaccate, e ai bordi la griglia univa province che sulla carta non si
  // toccano (una terza in mezzo), così la strada la tagliava
  const nb = provinces.map(() => new Set<number>());
  for (const ch of world.chains) {
    const { a, b } = ch;
    if (a < 0 || b < 0 || a === b || !provinces[a].tiles.length || !provinces[b].tiles.length) continue;
    nb[a].add(b); nb[b].add(a);
  }
  // stretti brevi (fino a FORD caselle di mare): le province ai due lati diventano vicine e il mare in mezzo si passa a piedi
  // (Nico, 27 novembre 2026: "non ci siano province irraggiungibili", in Danimarca un'isola accanto risultava irraggiungibile)
  // (Nico, 9 dicembre 2026: "corridoi che vanno sopra il mare non hanno senso"): niente più guadi, lo stretto si passa in nave
  const FORD = 0, ford = new Uint8Array(tiles.length), joined = new Set<number>(), fordVia = new Map<number, number>();
  const parent = new Map<number, number>(), fordBest = new Map<number, { d: number; sea: number[]; p: number; q: number }>();
  for (const i of land) {
    const p = tiles[i]!.province;
    if (p < 0 || !neighbors(i).some((n) => n >= 0 && !tiles[n] && !isWall(n))) continue; // solo dalla costa (il muro del teatro non è mare)
    parent.clear();
    let ring = [i];
    parent.set(i, -1);
    for (let depth = 0; depth < FORD && ring.length; depth++) {
      const next: number[] = [];
      for (const c of ring) for (const n of neighbors(c)) {
        if (n < 0 || parent.has(n)) continue;
        parent.set(n, c);
        const t = tiles[n];
        if (!t) { if (!isWall(n)) next.push(n); continue; }
        const q = t.province;
        if (q < 0 || q === p || depth === 0) continue; // terra subito accanto: confine normale, non un guado
        const key = Math.min(p, q) * 65536 + Math.max(p, q);
        if (nb[p].has(q)) continue;
        // il guado più corto fra le due province (prima il primo trovato, da una costa qualsiasi: la strada girava al largo)
        const sea: number[] = [];
        for (let k = c; k >= 0 && !tiles[k]; k = parent.get(k) ?? -1) sea.push(k);
        const a0 = center(i), b0 = center(n), d = sea.length * 1e4 + Math.hypot(a0.x - b0.x, a0.y - b0.y);
        if (sea.length && d < (fordBest.get(key)?.d ?? Infinity)) fordBest.set(key, { d, sea, p, q });
      }
      ring = next;
    }
  }
  for (const [key, { sea, p, q }] of fordBest) {
    joined.add(key);
    nb[p].add(q); nb[q].add(p);
    for (const k of sea) ford[k] = 1;
    fordVia.set(key, sea[sea.length >> 1]); // passaggio: a metà del guado
  }
  // passaggi (Nico, 28 novembre 2026: "le linee hanno connessioni troppo distanti e strane, devono collegare solo la provincia
  // vicina"): prima la strada andava dritta da centro a centro e tagliava le province in mezzo. Ora passa dal confine comune:
  // la casella del confine più vicina al centro dei punti di contatto
  const key = (p: number, q: number) => Math.min(p, q) * 65536 + Math.max(p, q);
  const sum = new Map<number, number[]>(); // coppia → [somma x, somma y, contatti]
  for (const i of land) {
    const p = tiles[i]!.province;
    if (p < 0) continue;
    const a = center(i);
    for (const n of neighbors(i)) {
      const q = n >= 0 ? tiles[n]?.province ?? -1 : -1;
      if (q < 0 || q <= p) continue;
      const b = center(n), k = key(p, q), v = sum.get(k) ?? (sum.set(k, [0, 0, 0]).get(k)!);
      v[0] += (a.x + b.x) / 2; v[1] += (a.y + b.y) / 2; v[2]++;
    }
  }
  const best = new Map<number, number>(), bestD = new Map<number, number>();
  for (const i of land) {
    const p = tiles[i]!.province;
    if (p < 0) continue;
    const a = center(i);
    for (const n of neighbors(i)) {
      const q = n >= 0 ? tiles[n]?.province ?? -1 : -1;
      if (q < 0 || q === p) continue;
      const k = key(p, q), v = sum.get(k)!, d = Math.hypot(a.x - v[0] / v[2], a.y - v[1] / v[2]);
      if (d < (bestD.get(k) ?? Infinity)) { bestD.set(k, d); best.set(k, i); }
    }
  }
  // isolette minuscole (al più 4 caselle, nessuna terra di un'altra provincia attaccata): non si prendono (Nico, 28 novembre
  // 2026: "piccolezze come queste isole vanno rimosse, fanno solo casino"). Restano sulla carta come terra, senza caselle né
  // centro: niente collegamenti, non si attaccano, non ci si schiera
  provinces.forEach((p, k) => {
    if (!p.tiles.length || p.tiles.length > 4) return;
    if (!p.tiles.every((i) => neighbors(i).every((n) => n < 0 || !tiles[n] || tiles[n]!.province === k))) return;
    if (p.city >= 0) tiles[p.city]!.city = false;
    p.tiles = []; p.anchor = -1; p.city = -1;
    for (const q of nb[k]) nb[q].delete(k);
    nb[k].clear();
  });
  const linkTile = new Uint8Array(tiles.length);
  provinces.forEach((p, k) => {
    p.neighbors = [...nb[k]];
    p.via = p.neighbors.map((q) => best.get(key(k, q)) ?? fordVia.get(key(k, q)) ?? -1);
  });
  // strade (Nico, 28 novembre 2026: "le truppe passano sopra il mare senza imbarcarsi", "la ragnatela", "la mappa deve
  // combaciare"): prima centro → passaggio → centro in linea retta, che tagliava golfi e terze province (7 su 100). Ora la
  // strada più corta sulle caselle delle due province (e del guado, se sono divise da uno stretto), poi semplificata in
  // tratti dritti che restano su quelle caselle
  const routes = new Map<number, number[]>(), shapes = buildShapes(world);
  // porta sul confine disegnato: il punto a metà del tratto comune più lungo. Nelle province minuscole il confine comune è
  // più stretto di una casella e nessun centro di casella ci sta sopra: la casella più vicina si disegna sulla porta
  // (`stopPos`), così la strada passa davvero dal confine e non dalla terza provincia accanto
  const stopPos = new Float32Array(tiles.length * 2).fill(NaN);
  const pos = (i: number) => (Number.isNaN(stopPos[2 * i]) ? center(i) : { x: stopPos[2 * i], y: stopPos[2 * i + 1] });
  const gate = new Map<number, { x: number; y: number; len: number }>(), used = new Uint8Array(tiles.length); // caselle già tappa di una strada
  for (const ch of world.chains) {
    if (ch.a < 0 || ch.b < 0 || ch.a === ch.b) continue;
    const pt = ch.pts, n = pt.length / 2;
    let len = 0;
    for (let k = 1; k < n; k++) len += Math.hypot(pt[2 * k] - pt[2 * k - 2], pt[2 * k + 1] - pt[2 * k - 1]);
    const k0 = key(ch.a, ch.b);
    if ((gate.get(k0)?.len ?? -1) >= len) continue;
    let run = 0, g = { x: pt[0], y: pt[1], len };
    for (let k = 1; k < n; k++) {
      const d = Math.hypot(pt[2 * k] - pt[2 * k - 2], pt[2 * k + 1] - pt[2 * k - 1]);
      if (run + d >= len / 2 && d > 0) { const f = (len / 2 - run) / d; g = { x: pt[2 * k - 2] + (pt[2 * k] - pt[2 * k - 2]) * f, y: pt[2 * k - 1] + (pt[2 * k + 1] - pt[2 * k - 1]) * f, len }; break; }
      run += d;
    }
    gate.set(k0, g);
  }
  const setRoute = (k: number, r: number[]) => { routes.set(k, r); for (const t of r) used[t] = 1; };
  provinces.forEach((P0, p) => {
    if (P0.anchor < 0) return;
    P0.neighbors.forEach((q) => {
      if (q < p || provinces[q].anchor < 0) return;
      const fordPair = fordVia.has(key(p, q)) && !gate.has(key(p, q)); // nessun confine disegnato in comune: si passa dal guado
      // ogni punto del tratto dentro le sagome disegnate delle due province (o sul guado): la strada combacia con la carta
      const inShape = (x: number, y: number) => provinceAtPoint(shapes, [p, q], x, y) >= 0 || fordPair && ford[pixelToIndex(x, y)] === 1;
      // casella buona = sua o del vicino col centro dentro la sagoma disegnata (griglia e carta combaciano al 99,5%: ai bordi
      // no); `loose` = basta la casella (province sottili, dove i centri dentro la sagoma non si toccano)
      const okIn = (i: number, mine: number[], loose: boolean) => { const t = tiles[i]; return t ? mine.includes(t.province) && (loose || i === P0.anchor || i === provinces[q].anchor || inShape(center(i).x, center(i).y)) : fordPair && ford[i] === 1; };
      const A = P0.anchor, B = provinces[q].anchor, g = fordPair ? undefined : gate.get(key(p, q));
      if (g) {
        // casella della porta: la più vicina al punto, delle due province, non un centro né tappa di un'altra strada
        let gt = -1, gd = Infinity;
        for (const i of [...P0.tiles, ...provinces[q].tiles]) {
          if (i === A || i === B || used[i]) continue;
          const c = center(i), d = (c.x - g.x) ** 2 + (c.y - g.y) ** 2;
          if (d < gd) { gd = d; gt = i; }
        }
        const viaGate = (loose: boolean) => {
          const ok1 = (i: number) => i === gt || okIn(i, [p], loose), ok2 = (i: number) => i === gt || okIn(i, [q], loose);
          const h1 = gt >= 0 ? tilePath(A, gt, ok1) : [], h2 = h1.length ? tilePath(gt, B, ok2) : [];
          if (!h2.length) return false;
          stopPos[2 * gt] = g.x; stopPos[2 * gt + 1] = g.y;
          setRoute(key(p, q), [...simplify(h1, ok1, inShape, pos), gt, ...simplify(h2, ok2, inShape, pos)]);
          return true;
        };
        if (viaGate(false)) return;
        // caselle delle due province che non si toccano (confine più stretto della griglia): dritto centro → porta → centro,
        // se i due tratti restano nelle due sagome
        const seg = (a: { x: number; y: number }, b: { x: number; y: number }) => {
          const n = Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) / HEX_W) * 6);
          for (let k = 1; k < n; k++) if (!inShape(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)) return false;
          return true;
        };
        if (gt >= 0 && seg(center(A), g) && seg(g, center(B))) {
          stopPos[2 * gt] = g.x; stopPos[2 * gt + 1] = g.y;
          setRoute(key(p, q), [gt]);
          return;
        }
        if (viaGate(true)) return;
        // caselle staccate anche così: almeno dal punto del confine comune
        if (gt >= 0) { stopPos[2 * gt] = g.x; stopPos[2 * gt + 1] = g.y; setRoute(key(p, q), [gt]); return; }
      }
      for (const loose of [false, true]) {
        const ok = (i: number) => okIn(i, [p, q], loose), path = tilePath(A, B, ok);
        if (path.length) { setRoute(key(p, q), simplify(path, ok, inShape, pos)); return; }
      }
      setRoute(key(p, q), [(fordPair ? fordVia.get(key(p, q)) : undefined) ?? P0.via[P0.neighbors.indexOf(q)]].filter((v) => v >= 0));
    });
  });
  provinces.forEach((P0, p) => {
    P0.route = P0.neighbors.map((q) => { const r = routes.get(key(p, q)) ?? []; return q > p ? r : [...r].reverse(); });
    for (const r of P0.route) for (const t of r) linkTile[t] = 1;
  });
  return { provinces, nations, ford, linkTile, stopPos };
}

/** Strada più corta fra due caselle passando solo dove `ok` (ricerca in ampiezza: le province sono piccole). [] se non c'è. */
function tilePath(a: number, b: number, ok: (i: number) => boolean): number[] {
  const prev = new Map<number, number>([[a, -1]]), q = [a];
  for (let h = 0; h < q.length && q.length < 4000; h++) {
    const c = q[h];
    if (c === b) break;
    for (const n of neighbors(c)) if (n >= 0 && !prev.has(n) && ok(n)) { prev.set(n, c); q.push(n); }
  }
  if (!prev.has(b)) return [];
  const out: number[] = [];
  for (let c = b; c >= 0; c = prev.get(c)!) out.push(c);
  return out.reverse();
}

/** Tratto dritto da a a b (campionato come straightPath delle pedine) tutto su caselle `ok`. */
function lineOk(a: number, b: number, ok: (i: number) => boolean, inShape: (x: number, y: number) => boolean, pos: (i: number) => { x: number; y: number }): boolean {
  const A = pos(a), B = pos(b), steps = Math.ceil((Math.hypot(B.x - A.x, B.y - A.y) / HEX_W) * 6);
  let last = a;
  for (let k = 1; k <= steps; k++) {
    const x = A.x + ((B.x - A.x) * k) / steps, y = A.y + ((B.y - A.y) * k) / steps;
    if (k < steps && !inShape(x, y)) return false; // l'ultimo punto può stare sul confine (la porta)
    const i = k === steps ? b : pixelToIndex(x, y);
    if (i === last) continue;
    if (i < 0 || !ok(i) || !neighbors(last).includes(i)) return false;
    last = i;
  }
  return true;
}

/** Tappe della strada (esclusi i due estremi): ogni tappa la più lontana raggiungibile in linea retta dalla precedente. */
function simplify(path: number[], ok: (i: number) => boolean, inShape: (x: number, y: number) => boolean, pos: (i: number) => { x: number; y: number }): number[] {
  const out: number[] = [];
  let cur = 0;
  while (cur < path.length - 1) {
    let j = cur + 1;
    while (j + 1 < path.length && lineOk(path[cur], path[j + 1], ok, inShape, pos)) j++;
    if (j < path.length - 1) out.push(path[j]);
    cur = j;
  }
  return out;
}

function centroid(list: number[]): { x: number; y: number } {
  let x = 0, y = 0;
  for (const i of list) {
    const p = center(i);
    x += p.x;
    y += p.y;
  }
  return { x: x / list.length, y: y / list.length };
}

function pickWeighted<K extends string>(rng: Rng, weights: Record<K, number>): K {
  const keys = Object.keys(weights) as K[];
  let r = rng() * keys.reduce((a, k) => a + weights[k], 0);
  for (const k of keys) if ((r -= weights[k]) <= 0) return k;
  return keys[0];
}

/**
 * Milizie provinciali (alla OpenFront): tante piccole forze sparse con molta terra libera attorno. La maggior parte nella
 * regione del giocatore, a distanze diverse (le prime prede), le altre nel resto del mondo.
 */
function pickBots(rng: Rng, tiles: (Tile | null)[], land: number[], count: number, starts: number[], dist: Int32Array, spread = false): number[] {
  const B = BALANCE.bots;
  if (count <= 0) return [];
  // una casella buona per provincia: si sceglie per provincia, non per casella (Nico: troppe milizie in Africa, dove le
  // province sono enormi e le caselle tante)
  const seenProv = new Set<number>();
  const all = land.filter((i) => goodStart(tiles, i) && !seenProv.has(tiles[i]!.province) && !!seenProv.add(tiles[i]!.province));
  const near = all.filter((i) => dist[i] >= B.near[0] && dist[i] <= B.near[1]);
  const out: number[] = [];
  const used = new Set(starts.map((s) => tiles[s]!.province));
  // sparse: distanza in km veri (al nord una casella vale meno strada), così la densità è uguale ovunque
  const apart = spread
    ? (i: number) => { const k = Math.sqrt(areaWeight(i)); return [...starts, ...out].every((s) => hexDistance(s, i) * k >= B.minApart * 0.6); }
    : (i: number) => [...starts, ...out].every((s) => hexDistance(s, i) >= B.minApart);
  const take = (pool: number[], n: number, weighted = false) => {
    for (let k = 0; k < n && pool.length; k++) {
      for (let t = 0; t < 300; t++) {
        const i = pool[Math.floor(rng() * pool.length)];
        if (weighted && rng() > areaWeight(i)) continue;
        if (used.has(tiles[i]!.province) || !apart(i)) continue;
        used.add(tiles[i]!.province);
        out.push(i);
        break;
      }
    }
  };
  // sandbox: la partenza si sceglie dopo, quella provvisoria non conta (Nico: America del Nord vuota, tutte vicino all'Europa)
  if (!spread) take(near, Math.round(count * B.nearShare));
  take(all, count - out.length, true);
  return out;
}

function rollDefense(rng: Rng, type: TileType): number {
  const base = BALANCE.defense[type];
  const v = BALANCE.defense.variance;
  return Math.max(1, Math.round(base * (1 - v + rng() * 2 * v)));
}

const passable = (t: Tile | null): t is Tile => !!t;

/** Distanze in passi esagonali da `from` sulle caselle attraversabili (−1 = irraggiungibile). */
function bfs(tiles: (Tile | null)[], from: number): Int32Array {
  const dist = new Int32Array(tiles.length).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h];
    for (const n of neighbors(c)) {
      if (n >= 0 && dist[n] < 0 && passable(tiles[n])) {
        dist[n] = dist[c] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

// carta in Mercatore: al nord una provincia copre poca terra vera, quindi Canada, Groenlandia e Russia avevano tantissime
// province e si prendevano quasi tutte le milizie (Nico: Alaska piena, Stati Uniti vuoti). Peso = area vera (cos² lat).
const areaWeight = (i: number) => Math.cos((vToLat(center(i).y / WORLD_H) * Math.PI) / 180) ** 2;

const goodStart = (tiles: (Tile | null)[], i: number) =>
  tiles[i]!.type === 'terra' && neighbors(i).every((n) => passable(tiles[n] ?? null));

/**
 * Partenza del giocatore casuale in una regione grande (niente isolette);
 * le IA partono nella stessa regione, a distanza giusta per incontrarsi presto.
 */
function pickStarts(rng: Rng, tiles: (Tile | null)[], land: number[], count: number, provinces: Province[], [dMin, dMax]: [number, number], spread = false): number[] {
  const pick = <T>(a: T[]) => a[Math.floor(rng() * a.length)];
  // provincia di partenza abbastanza grande e con più vie d'uscita
  const roomy = (i: number) => {
    const p = provinces[tiles[i]!.province];
    return !p || (p.tiles.length >= 8 && p.neighbors.length >= 3);
  };
  // partenza equa: provincia di pianura o colline, con vicine che crescono bene (niente avvio in montagna o nel deserto)
  const growth = (p: Province) => BALANCE.terrain[p.terrain].growth;
  const fertile = (i: number) => {
    const p = provinces[tiles[i]!.province];
    if (!p || growth(p) < BALANCE.start.minGrowth || !p.neighbors.length) return false;
    return p.neighbors.reduce((s, q) => s + growth(provinces[q]), 0) / p.neighbors.length >= BALANCE.start.minNearGrowth;
  };
  // una casella buona per provincia: si sceglie per provincia, non per casella (Nico: troppe milizie in Africa, dove le
  // province sono enormi e le caselle tante)
  const seenProv = new Set<number>();
  const all = land.filter((i) => goodStart(tiles, i) && !seenProv.has(tiles[i]!.province) && !!seenProv.add(tiles[i]!.province));
  const pools = [all.filter((i) => roomy(i) && fertile(i)), all.filter(roomy), all];
  const ok = pools.find((a) => a.length > 50) ?? all;
  let player = -1;
  let dist: Int32Array = new Int32Array(0);
  // partenza scelta prima per nazione, poi una casella dentro: pescando tra le caselle la Russia (28% della terra)
  // usciva quasi sempre (Nico: "perché si spawna sempre in Russia?"). Peso = radice delle caselle: i grandi paesi
  // escono un po' più spesso, ma non sempre.
  const byNation = new Map<number, number[]>();
  for (const i of ok) {
    const c = provinces[tiles[i]!.province]?.country ?? -1;
    const a = byNation.get(c);
    if (a) a.push(i); else byNation.set(c, [i]);
  }
  const nationsOk = [...byNation.values()].filter((a) => a.length >= 20);
  const pickTile = () => {
    if (!nationsOk.length) return pick(ok);
    const w = nationsOk.map((a) => Math.sqrt(a.length)), tot = w.reduce((x, y) => x + y, 0);
    let r = rng() * tot, k = 0;
    while (k < w.length - 1 && (r -= w[k]) > 0) k++;
    return pick(nationsOk[k]);
  };
  for (let tries = 0; tries < 40; tries++) {
    player = pickTile();
    dist = bfs(tiles, player);
    let size = 0;
    for (const d of dist) if (d >= 0) size++;
    if (size >= BALANCE.map.minStartRegion) break;
  }

  const { minDistanceBetween } = BALANCE.ai;
  const reachable = ok.filter((i) => dist[i] > 6);
  const starts = [player];
  const aiDist: Int32Array[] = [];
  const prov = (i: number) => tiles[i]!.province;
  // sandbox e multiplayer (Nico: "come OpenFront, stessa densità ovunque"): imperi sparsi per il mondo, ognuno il più
  // lontano possibile dagli altri, non attorno alla partenza provvisoria (quella vera si sceglie dopo)
  if (spread) {
    for (let k = 0; k < count; k++) {
      let best = -1, bestD = -1;
      for (let t = 0; t < 60; t++) {
        const i = pick(ok);
        if (rng() > areaWeight(i) || starts.some((s) => prov(s) === prov(i))) continue;
        const d = Math.min(...starts.map((s) => hexDistance(s, i)));
        if (d > bestD) { bestD = d; best = i; }
      }
      if (best >= 0) starts.push(best);
    }
    return starts;
  }
  for (let k = 0; k < count; k++) {
    const apart = (i: number) => aiDist.every((d) => d[i] >= minDistanceBetween);
    const band = reachable.filter((i) => dist[i] >= dMin && dist[i] <= dMax && !starts.some((s) => prov(s) === prov(i)));
    const tries = [band.filter(apart), band, reachable.filter((i) => !starts.includes(i))];
    const pool = tries.find((t) => t.length);
    if (!pool) break;
    starts.push(pick(pool));
    aiDist.push(bfs(tiles, starts[starts.length - 1]));
  }
  return starts;
}
