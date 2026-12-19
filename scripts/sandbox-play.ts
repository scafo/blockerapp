// Giocatore automatico della sandbox: misura quanto è difficile ogni livello (Nico, 4 dicembre 2026: "sandbox in mega difficile,
// senza truppe potenziate, è stato mega facile"). Opzioni come le sceglie la pagina della sandbox (profilo nuovo, nessuna ricerca).
// Uso: npx vite-node scripts/sandbox-play.ts            (tutte le difficoltà, giocatore attivo e passivo)
//   DIFF=3  solo quella difficoltà   PLAY=active|passive   MIN=20 minuti   RUNS=2   MAP=world|europa
//   TROOPS=500 RES=200 LEVEL=0  scelte della pagina (truppe iniziali, risorse, livello delle truppe)
import { setRegion, region, REGIONS, type MapId } from '../src/map/region';
import { loadWorld, preloadWorld } from '../src/map/worldAsset';
import { generateMap } from '../src/map/generate';
import { RunState, NEUTRAL } from '../src/game/RunState';
import { sandboxOptions, type SandboxConfig } from '../src/game/camp';
import { freshProfile } from '../src/save/storage';
import { BALANCE, type UnitType } from '../src/config/balance';
import { setupFactions } from '../src/game/factions';
import { isNaval, type Unit } from '../src/game/units';
import { hexDistance } from '../src/map/hexGrid';

const MAP = (process.env.MAP ?? 'world') as MapId, MIN = Number(process.env.MIN ?? 20), RUNS = Number(process.env.RUNS ?? 2);
const diffs = process.env.DIFF ? [Number(process.env.DIFF)] : [0, 1, 2, 3];
const plays = process.env.PLAY ? [process.env.PLAY] : ['active', 'passive'];
await preloadWorld(MAP);
setRegion(MAP);
const fill = region().provinces / REGIONS.world.provinces;
const mmss = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

for (const d of diffs) for (const play of plays) for (let r = 0; r < RUNS; r++) {
  const cfg: SandboxConfig = { troops: Number(process.env.TROOPS ?? 500), resources: Number(process.env.RES ?? 200), front: d, minutes: MIN, civ: 'republica',
    units: ['fanteria', 'ricognitori', 'artiglieria'], level: Number(process.env.LEVEL ?? 0), speed: 1, doctrine: 'none', map: MAP };
  const opts = sandboxOptions({ ...freshProfile(), runs: 5 }, cfg);
  const seed = `sb${d}-${r}`;
  const map = generateMap(seed, loadWorld(), Math.round(BALANCE.ai.sandboxCount * fill), Math.round(BALANCE.bots.sandboxCount * fill), opts.front.aiDistance, true);
  setupFactions(map.kinds, opts.civ, 'Bot', seed);
  const st = new RunState(map, opts);
  const P = st.map.provinces, me = 0;
  // partenza: come un giocatore, una provincia libera di pianura con molti vicini
  const start = P.findIndex((p, q) => p.anchor >= 0 && p.neighbors.length >= 5 && st.provOwner[q] === NEUTRAL);
  st.exec({ k: 'place', p: start });
  const anchor = (p: number) => P[p].anchor;
  const army = () => st.unitsOf(me).filter((u) => u.hp > 0 && !isNaval(u.type));
  const idle = (u: Unit) => !u.path.length && !u.inCombat;
  let next = 0, deployed = 0, peak = 0, lostP = 0;
  const marks: string[] = [];
  let mk = 5 * 60_000;
  while (!st.over && st.gameTimeMs < MIN * 60_000) {
    st.step();
    if (st.gameTimeMs >= mk) { marks.push(`${mk / 60_000}m ${st.player.provinces}p ${army().length}u`); mk += 5 * 60_000; }
    if (play === 'passive' || st.gameTimeMs < next) continue;
    next = st.gameTimeMs + 2000;
    // schiera dalla capitale finché bastano le truppe (a giro i tre reparti)
    const at = anchor(st.capitalProv[me]);
    for (let n = 0; n < 6; n++) {
      const t = (opts.units as UnitType[])[deployed % opts.units.length];
      if (st.deployBlock(me, t, at) || !st.exec({ k: 'deploy', type: t, tile: at })) break;
      deployed++;
    }
    // dichiara guerra al vicino più debole di lui, uno alla volta (come fa un giocatore che vuole crescere)
    if (!st.factions.some((f) => f.id !== me && f.alive && st.atWar(me, f.id))) {
      const near = new Set<number>();
      for (const q of st.owned[me] ?? []) for (const n of P[q].neighbors) { const o = st.provOwner[n]; if (o >= 0 && o !== me) near.add(o); }
      const weak = [...near].filter((o) => st.strengthOf(o) < st.strengthOf(me) * 0.8).sort((a, b) => st.strengthOf(a) - st.strengthOf(b))[0];
      if (weak !== undefined) st.exec({ k: 'war', f: weak });
    }
    // reparti fermi a coppie sulla provincia di confine più vicina: libera, milizia o di chi è in guerra con te
    const pool = P.map((_, p) => p).filter((p) => anchor(p) >= 0 && st.provPassable(p) && st.provOwner[p] !== me
      && (st.provOwner[p] === NEUTRAL || st.atWar(me, st.provOwner[p])) && P[p].neighbors.some((n) => st.provOwner[n] === me));
    const free = army().filter(idle);
    if (pool.length) free.forEach((u, k) => {
      if (k % 2) return;
      const g = pool.reduce((a, b) => (hexDistance(u.tile, anchor(a)) <= hexDistance(u.tile, anchor(b)) ? a : b));
      st.exec({ k: 'move', units: [u.id, ...(free[k + 1] ? [free[k + 1].id] : [])], to: anchor(g) });
    });
    peak = Math.max(peak, army().length);
  }
  const bag = st.backpack, home = Math.round((bag.metallo + bag.benzina + bag.cibo) * BALANCE.sandboxWorld.lootHome);
  const wars = st.factions.filter((f) => f.id !== me && f.alive && st.atWar(me, f.id)).length;
  const rank = 1 + st.factions.filter((f) => f.id !== me && f.alive && f.provinces > st.player.provinces).length;
  console.log(`${BALANCE.difficulty[d].name.padEnd(9)} ${play.padEnd(7)} run ${r}: ${(st.over ?? 'running').toUpperCase().padEnd(10)} ${mmss(st.gameTimeMs)} province ${st.player.provinces} (posto ${rank}, primo ${Math.max(...st.factions.filter((f) => f.id !== me && f.alive).map((f) => f.provinces))}) reparti ${army().length} (max ${peak}) guerre ${wars} bottino a casa ${home} | ${marks.join(', ')}${lostP ? ` perse ${lostP}` : ''}`);
}
