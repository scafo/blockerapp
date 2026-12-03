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
  const bad = [M.goal, ...(M.phases ?? [])].some((g) => (g.kind === 'take' || g.kind === 'reach') && (g.at ?? []).some((a) => st.provOwner[nearestProvince(st.map, a)] === 0));
  // tre minuti di gioco senza ordini: una missione non deve vincersi da sola
  const T = [M.goal, ...(M.phases ?? [])].flatMap((g) => (g.at ?? []).map((a) => nearestProvince(st.map, a)));
  while (!st.over && st.gameTimeMs < 180_000) {
    st.step();
    // TRACE=1: ogni 15 secondi mete, province e reparti, per capire perché una missione finisce da sola
    if (process.env.TRACE && st.gameTimeMs % 15_000 < 50) console.log(`  ${Math.round(st.gameTimeMs / 1000)}s mete ${T.map((q) => st.provOwner[q]).join(',')} tue ${st.player.provinces} reparti ${st.unitsOf(0).length} nemici ${st.units.filter((u) => u.owner !== 0 && u.hp > 0).length} fase ${(st as unknown as { mis: { phase: number } }).mis.phase}`);
  }
  console.log(`${id} ${bad ? 'TARGET-ALREADY-YOURS' : 'ok'} goals=[${goals.join(', ')}] provs=${JSON.stringify(provs)} units=${JSON.stringify(units)} after3min=${st.over ?? 'running'} obj="${st.objectives[0]?.text} ${st.objectives[0]?.progress}/${st.objectives[0]?.target}"`);
}
