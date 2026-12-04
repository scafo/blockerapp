// Controllo delle missioni della campagna senza browser: per ogni missione costruisce la carta e la partita come in gioco e
// stampa di chi sono le mete degli obiettivi all'inizio (una meta già tua = obiettivo fatto al secondo zero), province e reparti
// per fazione, pozzi. Poi fa girare la partita da sola per qualche minuto senza ordini e dice se finisce da sé.
// Uso: npx vite-node scripts/mission-check.ts c2m1 c2m2 ...   (senza argomenti: tutte)
import { setRegion } from '../src/map/region';
import { loadWorld, preloadWorld } from '../src/map/worldAsset';
import { generateMap } from '../src/map/generate';
import { RunState } from '../src/game/RunState';
import { MISSIONS, missionById, missionMapSpec, nearestProvince } from '../src/game/mission';
import { missionOptions } from '../src/game/camp';
import { freshProfile } from '../src/save/storage';
import { BALANCE, type UnitType } from '../src/config/balance';

setRegion('europa');
await preloadWorld('europa');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : MISSIONS.map((m) => m.id);
for (const id of ids) {
  const M = missionById(id)!;
  const p = { ...freshProfile(), runs: 5 };
  const opts = missionOptions(p, M);
  const st = new RunState(generateMap(`m-${id}`, loadWorld(), 0, 0, opts.front.aiDistance, false, missionMapSpec(loadWorld(), M)), opts);
  const goals = [M.goal, ...(M.phases ?? [])].map((g) => `${g.kind}${(g.at ?? []).map((a) => { const q = nearestProvince(st.map, a); return ` ${q}:${st.provOwner[q]}`; }).join('')}`);
  const provs: Record<number, number> = {}, units: Record<number, number> = {};
  st.provOwner.forEach((o) => { if (o >= 0) provs[o] = (provs[o] ?? 0) + 1; });
  st.units.forEach((u) => { if (u.hp > 0) units[u.owner] = (units[u.owner] ?? 0) + 1; });
  // passi (province) dalla tua partenza alla prima meta e da una meta alla successiva: quanto è profonda la missione
  const hop = (a: number, b: number) => {
    const d = new Map([[a, 0]]), q = [a];
    for (let h = 0; h < q.length; h++) { if (q[h] === b) return d.get(b)!; for (const n of st.map.provinces[q[h]].neighbors) if (!d.has(n) && st.provPassable(n)) { d.set(n, d.get(q[h])! + 1); q.push(n); } }
    return -1;
  };
  const chain = [st.capitalProv[0], ...[M.goal, ...(M.phases ?? [])].flatMap((g) => (g.at ?? []).map((a) => nearestProvince(st.map, a)))];
  const hops = chain.slice(1).map((q, k) => hop(chain[k], q)).join('+');
  const gar = (M.garrisons ?? []).map((g) => { const q = nearestProvince(st.map, g.at); return `${q}:${st.provOwner[q]}`; }).join(' ');
  // AT="lon,lat;lon,lat": di chi è la provincia di ogni luogo e quanti passi dista dalla tua partenza (per scegliere mete e presidi)
  if (process.env.AT) { for (const t of process.env.AT.split(';')) { const [x, y] = t.split(',').map(Number), q = nearestProvince(st.map, [x, y]); console.log(`  ${t} provincia ${q} di ${st.provOwner[q]} passi ${hop(st.capitalProv[0], q)}${st.isCity(q) ? ' città' : ''}`); } continue; }
  // forze in campo in truppe (costo dei reparti): le tue all'inizio più quelle che arruoli in due minuti, contro tutte quelle
  // scritte per i nemici (esercito, presidi, ondate) più quelle che arruolano loro. Il rapporto dice quanto margine hai
  const cost = (a?: Record<string, number>) => Object.entries(a ?? {}).reduce((n, [t, k]) => n + BALANCE.units[t as UnitType].cost * k, 0);
  const flow = (f: number) => (st as unknown as { growth(f: unknown): number }).growth(st.factions[f]) * (1000 / BALANCE.tick.ms);
  const SEC = 120;
  st.step(); // la crescita si conosce dopo il primo passo
  const mine2 = cost(M.you.army as Record<string, number>) + st.player.troops + flow(0) * SEC;
  const waves = (M.script ?? []).flatMap((b) => b.do).reduce((n, a) => n + (a.a === 'spawn' ? (a.side > 0 ? 1 : 0) * cost(a.army as Record<string, number>) : 0), 0);
  const help = (M.script ?? []).flatMap((b) => b.do).reduce((n, a) => n + (a.a === 'spawn' && a.side === 0 ? cost(a.army as Record<string, number>) : 0), 0);
  const theirs = M.enemies.reduce((n, e, k) => n + cost(e.army as Record<string, number>) + (M.noRaise ? 0 : st.factions[k + 1].troops + flow(k + 1) * SEC), 0) + (M.garrisons ?? []).reduce((n, g) => n + cost(g.army as Record<string, number>), 0) + waves;
  const force = `forze ${Math.round(mine2 + help)}/${Math.round(theirs)} = ${((mine2 + help) / Math.max(1, theirs)).toFixed(2)} (tuo flusso ${flow(0).toFixed(1)}/s, loro ${M.enemies.map((_, k) => (M.noRaise ? 0 : flow(k + 1)).toFixed(1)).join('+')}/s)`;
  const bad = [M.goal, ...(M.phases ?? [])].some((g) => (g.kind === 'take' || g.kind === 'reach') && (g.at ?? []).some((a) => st.provOwner[nearestProvince(st.map, a)] === 0));
  // tre minuti di gioco senza ordini: una missione non deve vincersi da sola
  const T = [M.goal, ...(M.phases ?? [])].flatMap((g) => (g.at ?? []).map((a) => nearestProvince(st.map, a)));
  while (!st.over && st.gameTimeMs < 180_000) {
    st.step();
    // TRACE=1: ogni 15 secondi mete, province e reparti, per capire perché una missione finisce da sola
    if (process.env.TRACE && st.gameTimeMs % 15_000 < 50) console.log(`  ${Math.round(st.gameTimeMs / 1000)}s mete ${T.map((q) => st.provOwner[q]).join(',')} tue ${st.player.provinces} reparti ${st.unitsOf(0).length} nemici ${st.units.filter((u) => u.owner !== 0 && u.hp > 0).length} fase ${(st as unknown as { mis: { phase: number } }).mis.phase}`);
  }
  console.log(`${id} ${bad ? 'TARGET-ALREADY-YOURS' : 'ok'} goals=[${goals.join(', ')}] passi=${hops} ${force} presidi=[${gar}] teatro=${st.map.provinces.filter((x) => x.tiles.length && x.anchor >= 0).length} provs=${JSON.stringify(provs)} units=${JSON.stringify(units)} after3min=${st.over ?? 'running'} obj="${st.objectives[0]?.text} ${st.objectives[0]?.progress}/${st.objectives[0]?.target}"`);
}
