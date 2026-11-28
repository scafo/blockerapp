// Prova del lockstep in rete senza rete: tre computer finti, messaggi in ritardo a caso (anche fuori ordine), ordini casuali.
// Alla fine le tre partite devono avere la stessa impronta. Uso: npx vite-node scripts/mp-net-check.ts
import { loadWorld } from '../src/map/worldAsset';
import { generateMap } from '../src/map/generate';
import { RunState, NEUTRAL } from '../src/game/RunState';
import { BALANCE } from '../src/config/balance';
import { DEFAULT_OPTIONS, type RunOptions } from '../src/game/camp';
import { BASE_MODS } from '../src/game/mods';
import { createRng } from '../src/map/rng';
import { Lockstep } from '../src/net/lockstep';
import type { Transport, NetMsg, Member } from '../src/net/transport';
const world = loadWorld();
const humans = [0, 1, 2];
const rnd = createRng('net');
let clock = 0;
const wire: { at: number; to: number; m: NetMsg }[] = [];
const handlers: ((m: NetMsg) => void)[][] = [[], [], []];
const fake = (k: number): Transport => ({
  id: 'c' + k, online: false,
  send: (msg) => { for (let j = 0; j < 3; j++) if (j !== k) wire.push({ at: clock + 30 + rnd() * 700, to: j, m: { ...msg, from: 'c' + k } as NetMsg }); },
  onMessage: (f) => { handlers[k].push(f); },
  onMembers: (_f: (m: Member[]) => void) => {},
  close: () => {},
});
const map = () => generateMap('net1', world, 30, 60, BALANCE.difficulty[1].aiDistance, true);
const sandbox = { troops: 2000, resources: 800, front: 0, minutes: 30, civ: 'republica', units: ['fanteria', 'ricognitori'], level: 0, speed: 1, doctrine: 'none', map: 'world' };
const opts = { ...DEFAULT_OPTIONS, sandbox, humans, front: BALANCE.difficulty[1], frontIndex: 0, mods: { ...BASE_MODS }, endMs: 30 * 60_000 } as unknown as RunOptions;
const st = humans.map((h) => { const s = new RunState(map(), opts); s.view(h); return s; });
const ls = humans.map((h, k) => new Lockstep(st[k], fake(k), h, humans, k === 0));
const P = st[0].map.provinces;
const free = P.map((_, q) => q).filter((q) => P[q].anchor >= 0 && st[0].provOwner[q] === NEUTRAL && P[q].neighbors.length >= 5);
humans.forEach((h, k) => ls[k].queue({ k: 'place', p: free[200 + k * 900] }));
let results = 0;
for (let t = 0; t < 6 * 60_000; t += 50) {
  clock = t;
  for (let i = wire.length - 1; i >= 0; i--) if (wire[i].at <= clock) { const w = wire.splice(i, 1)[0]; for (const f of handlers[w.to]) f(w.m); }
  humans.forEach((h, k) => {
    const s = st[k];
    if (rnd() < 0.01) {
      const own = P.map((_, q) => q).filter((q) => s.provOwner[q] === h && s.canRecruitAt(q, h));
      if (own.length) ls[k].queue({ k: 'deploy', type: 'fanteria', tile: P[own[0]].anchor }, (r) => { if (r) results++; });
    }
    if (rnd() < 0.005) { const mine = s.units.filter((u) => u.owner === h).map((u) => u.id); const fr = s.frontier(h); if (mine.length && fr.length) ls[k].queue({ k: 'zone', units: mine, provs: fr.slice(0, 6) }); }
    ls[k].update(50);
  });
}
const hs = st.map((s) => s.hash());
console.log(`turni ${ls.map((l) => l.turn).join('/')} tempo ${st.map((s) => s.gameTimeMs / 1000).join('/')}s province ${humans.map((h) => st[0].factions[h].provinces).join('/')} pedine schierate ${results} desync ${ls.map((l) => l.desync).join('/')} ${new Set(hs).size === 1 ? 'IDENTICAL' : 'DIVERSI ' + hs.join(' ')}`);
