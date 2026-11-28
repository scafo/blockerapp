// Prova del multiplayer a lockstep: due giocatori umani (fazioni 0 e 1) nella sandbox, ordini casuali di tutti e due.
// Due copie del motore ricevono gli stessi ordini nello stesso passo ma "guardano" da giocatori diversi (view): l'impronta
// deve restare uguale. Controlla anche che ognuno comandi solo i suoi reparti.
// Uso: npx vite-node scripts/mp-check.ts
import { loadWorld } from '../src/map/worldAsset';
import { generateMap } from '../src/map/generate';
import { RunState, NEUTRAL } from '../src/game/RunState';
import { BALANCE } from '../src/config/balance';
import { DEFAULT_OPTIONS, type RunOptions } from '../src/game/camp';
import { BASE_MODS } from '../src/game/mods';
import { createRng } from '../src/map/rng';
import type { Cmd } from '../src/game/commands';
const world = loadWorld();
const humans = [0, 1];
const mk = (viewer: number) => {
  const sandbox = { troops: 2000, resources: 800, front: 0, minutes: 30, civ: 'republica', units: ['fanteria', 'ricognitori'], level: 0, speed: 1, doctrine: 'none', map: 'world' };
  const opts = { ...DEFAULT_OPTIONS, sandbox, humans, front: BALANCE.difficulty[1], frontIndex: 0, mods: { ...BASE_MODS }, endMs: 30 * 60_000 } as unknown as RunOptions;
  const st = new RunState(generateMap('mp1', world, 30, 60, opts.front.aiDistance, true), opts);
  st.view(viewer);
  return st;
};
const A = mk(0), B = mk(1), rnd = createRng('mpcmds');
const P = A.map.provinces;
// partenze: due province libere lontane
const free = P.map((_, q) => q).filter((q) => P[q].anchor >= 0 && A.provOwner[q] === NEUTRAL && P[q].neighbors.length >= 5);
const send = (by: number, c: Cmd) => { A.exec(c, by); B.exec(c, by); };
send(0, { k: 'place', p: free[100] });
send(1, { k: 'place', p: free[free.length - 100] });
console.log('posti', A.factions[0].provinces, A.factions[1].provinces, A.placingAny);
let bad = 0, steps = 0, foreign = 0;
while (!A.over && A.gameTimeMs < 10 * 60_000) {
  for (const h of humans) {
    if (rnd() < 0.06) {
      const own = P.map((_, q) => q).filter((q) => A.provOwner[q] === h && A.canRecruitAt(q, h));
      if (own.length) send(h, { k: 'deploy', type: rnd() < 0.5 ? 'fanteria' : 'ricognitori', tile: P[own[0]].anchor });
    }
    if (rnd() < 0.03) {
      const mine = A.units.filter((u) => u.owner === h).map((u) => u.id);
      const fr = A.frontier(h);
      if (mine.length && fr.length) send(h, { k: 'zone', units: mine, provs: fr.slice(0, 8) });
    }
    if (rnd() < 0.01) {
      // ordine ai reparti dell'altro: deve essere ignorato
      const theirs = A.units.filter((u) => u.owner !== h && humans.includes(u.owner)).map((u) => u.id);
      if (theirs.length) { const before = A.units.find((u) => u.id === theirs[0])!.zone; send(h, { k: 'zone', units: theirs, provs: A.frontier(h).slice(0, 3) }); if (A.units.find((u) => u.id === theirs[0])?.zone !== before) foreign++; }
    }
    if (rnd() < 0.002) send(h, { k: 'war', f: 1 - h });
  }
  A.step(); B.step(); steps++;
  if (steps % 120 === 0) console.log(`  ${A.gameTimeMs / 1000}s province ${A.factions[0].provinces}/${A.factions[1].provinces} vivi ${A.factions[0].alive}/${A.factions[1].alive} pedine ${A.units.filter((u) => u.owner === 0).length}/${A.units.filter((u) => u.owner === 1).length} truppe ${Math.round(A.factions[0].troops)}/${Math.round(A.factions[1].troops)}`);
  // chi guarda cambia a caso (come due schermi diversi): non deve cambiare nulla
  B.view(rnd() < 0.5 ? 0 : 1);
  if (steps % 20 === 0 && A.hash() !== B.hash()) { bad++; if (bad < 3) console.log('DIVERSI a', A.gameTimeMs); }
}
const prov = (f: number) => A.factions[f].provinces;
console.log(`t ${A.gameTimeMs} province ${prov(0)}/${prov(1)} pedine ${A.units.filter((u) => u.owner === 0).length}/${A.units.filter((u) => u.owner === 1).length} guerra ${A.atWar(0, 1)} ordini ${A.cmdLog.length} reparti altrui comandati ${foreign} ${bad ? 'DIVERSI ' + bad : 'IDENTICAL'}`);
