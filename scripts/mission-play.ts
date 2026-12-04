// Giocatore automatico della campagna: gioca ogni missione senza browser con ordini semplici (come un giocatore che segue il
// tutorial) e dice se si vince, in quanto tempo, con quante perdite e quali battute della regia non sono mai scattate.
// Non misura il divertimento: trova le missioni che non si possono vincere, che si vincono da sole o troppo in fretta, e i
// passi del tutorial che restano bloccati.
// Uso: npx vite-node scripts/mission-play.ts [id ...]   (senza argomenti: tutte)
//   PLAY=move   tutti i reparti sulle mete (default)   PLAY=nation   ATTACCA NAZIONE contro chi tiene la meta
//   PLAY=careful   un terzo dei reparti resta a casa e insegue chi entra nella tua terra, gli altri sulle mete
//   GARR=6,2,1  prova: presidio di fanteria, artiglieria, corazzati su ogni meta (senza toccare campaign.json)
//   ES=1.25     prova: tutte le forze nemiche scritte (esercito, presidi, ondate) moltiplicate, per vedere il margine
//   SHORT=1     una riga corta per missione
//   MAX_MIN=30  minuti di gioco al massimo   TRACE=1  una riga ogni 30 secondi
import { setRegion } from '../src/map/region';
import { loadWorld, preloadWorld } from '../src/map/worldAsset';
import { generateMap } from '../src/map/generate';
import { RunState, NEUTRAL } from '../src/game/RunState';
import { MISSIONS, missionById, missionMapSpec, type Beat, type MissionGoal } from '../src/game/mission';
import { missionOptions } from '../src/game/camp';
import { freshProfile } from '../src/save/storage';
import { isNaval, type Unit } from '../src/game/units';
import { hexDistance } from '../src/map/hexGrid';
import type { UnitType } from '../src/config/balance';

interface Mis { targets: number[]; wells: number[]; kills: number; lost: number; pocket: number; phase: number; fired: Set<number>; firedAt: Map<string, number> }

const PLAY = process.env.PLAY ?? 'move', MAX = Number(process.env.MAX_MIN ?? 30) * 60_000, THINK = 2000;
setRegion('europa');
await preloadWorld('europa');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : MISSIONS.map((m) => m.id);
const mmss = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

for (const id of ids) {
  const M = structuredClone(missionById(id)!);
  if (process.env.ES) {
    const k = Number(process.env.ES), scale = (a?: Record<string, number>) => { for (const t in a ?? {}) a![t] = Math.max(1, Math.round(a![t] * k)); };
    M.enemies.forEach((e) => scale(e.army as Record<string, number>));
    (M.garrisons ?? []).forEach((g) => scale(g.army as Record<string, number>));
    (M.script ?? []).forEach((b) => b.do.forEach((a) => { if (a.a === 'spawn' && a.side > 0) scale(a.army as Record<string, number>); }));
  }
  if (process.env.GARR) {
    const [f, a, c] = process.env.GARR.split(',').map(Number);
    M.garrisons = [M.goal, ...(M.phases ?? [])].flatMap((g) => (g.kind === 'take' ? g.at ?? [] : [])).map((at) => ({ at, army: { fanteria: f, artiglieria: a || 0, corazzati: c || 0 } }));
  }
  const opts = missionOptions({ ...freshProfile(), runs: 5 }, M);
  const st = new RunState(generateMap(`m-${id}`, loadWorld(), 0, 0, opts.front.aiDistance, false, missionMapSpec(loadWorld(), M)), opts);
  const S = st as unknown as { mis: Mis; missionGoal(): MissionGoal; locked: Set<string> };
  const R = S.mis, me = 0, P = st.map.provinces;
  const anchor = (p: number) => P[p].anchor;
  const mine = (p: number) => st.provOwner[p] === me;
  const army = () => st.unitsOf(me).filter((u) => u.hp > 0 && !isNaval(u.type));
  const idle = (u: Unit) => !u.path.length && !u.inCombat;
  const here = (u: Unit) => st.provOf(u.tile);
  const foes = () => st.units.filter((u) => u.owner !== me && u.hp > 0 && st.atWar(me, u.owner));
  const nearest = (from: number, ps: number[]) => ps.reduce((a, b) => (hexDistance(from, anchor(a)) <= hexDistance(from, anchor(b)) ? a : b));
  const send = (us: Unit[], p: number) => { const go = us.filter((u) => here(u) !== p); if (go.length) st.exec({ k: 'move', units: go.map((u) => u.id), to: anchor(p) }); };
  const phaseAt: string[] = [];
  let next = 0, phase = 0, deployed = 0, peak = army().length, did = new Set<string>();

  // gesti che la regia aspetta (zoom, trascina, scegli, LINEA, COSTRUISCI, REGIONI, GRUPPO): fatti appena chiesti
  const gestures = () => (M.script ?? []).forEach((b: Beat, i) => {
    if (R.fired.has(i) || (b.need && !R.firedAt.has(b.need))) return;
    const T = b.on, us = army();
    if (T.on === 'zoom') st.camView.zoom = T.min ?? T.max ?? st.camView.zoom;
    else if (T.on === 'pan') st.camView.panned = (T.px ?? 400) + 1;
    else if (T.on === 'selected') st.camView.sel = T.n;
    else if (T.on === 'cmd' && !did.has(T.k) && us.length) {
      did.add(T.k);
      if (T.k === 'hold') st.exec({ k: 'hold', units: us.map((u) => u.id), posts: us.map((u) => u.tile) });
      else if (T.k === 'wall') st.exec({ k: 'wall', provs: P.map((_, p) => p).filter(mine).slice(0, 3), work: 'bunker' });
      else if (T.k === 'zone') st.exec({ k: 'zone', units: us.map((u) => u.id), provs: R.targets });
      else if (T.k === 'band') st.exec({ k: 'band', units: us.slice(0, 3).map((u) => u.id) });
      else did.delete(T.k); // muovi, schiera: arrivano dal gioco normale
    }
  });

  // schiera finché ci sono truppe (il reparto più caro che ci si può permettere, a giro)
  const deploy = () => {
    if (M.noDeploy || S.locked.has('units')) return;
    const at = anchor(st.capitalProv[me]);
    for (let n = 0; n < 6; n++) {
      const t = (opts.units as UnitType[]).filter((u) => !isNaval(u) && !st.deployBlock(me, u, at))[deployed % Math.max(1, opts.units.length)] ?? (opts.units as UnitType[]).find((u) => !isNaval(u) && !st.deployBlock(me, u, at));
      if (!t || !st.exec({ k: 'deploy', type: t, tile: at })) break;
      deployed++;
    }
  };

  const orders = () => {
    const G = S.missionGoal(), all = army();
    if (!all.length) return;
    // prudente: i reparti più vicini a casa restano di guardia e inseguono chi entra nella tua terra; se entrano in tanti
    // torna a casa tutto l'esercito (come farebbe un giocatore: prima si respinge, poi si riparte)
    const home = anchor(st.capitalProv[me]), byHome = [...all].sort((a, b) => hexDistance(a.tile, home) - hexDistance(b.tile, home) || a.id - b.id);
    const intr = foes().filter((e) => st.owner[e.tile] === me);
    const nGuards = PLAY !== 'careful' ? 0 : intr.length * 1.3 > all.length / 3 ? all.length : Math.ceil(all.length / 3);
    const guards = byHome.slice(0, nGuards), us = byHome.slice(guards.length), free = us.filter(idle);
    for (const u of guards.filter(idle)) {
      if (intr.length) st.exec({ k: 'chase', units: [u.id], target: intr.reduce((a, b) => (hexDistance(a.tile, u.tile) <= hexDistance(b.tile, u.tile) ? a : b)).id });
      else if (hexDistance(u.tile, home) > 6) send([u], st.capitalProv[me]);
    }
    if (!us.length) return;
    const centre = us[0].tile;
    switch (G.kind) {
      case 'take': case 'reach': {
        const open = R.targets.filter((p) => (G.kind === 'take' ? !mine(p) : !us.some((u) => here(u) === p)));
        if (!open.length) break;
        const goal = nearest(centre, open), owner = st.provOwner[goal];
        if (PLAY === 'nation' && owner !== NEUTRAL && owner !== me && !S.locked.has('orders')) {
          const lazy = us.filter((u) => u.front !== owner);
          if (lazy.length) st.exec({ k: 'front', units: lazy.map((u) => u.id), faction: owner, attack: true });
        } else if (PLAY === 'careful') {
          // a ondate: ci si raduna sulla tua provincia più vicina alla meta e si parte insieme (mai un reparto alla volta)
          const stage = nearest(anchor(goal), P.map((_, p) => p).filter((p) => mine(p) && anchor(p) >= 0));
          const far = (u: Unit) => hexDistance(u.tile, anchor(goal)) > 9 && !u.inCombat && !(u.path.length && st.provOf(u.path[u.path.length - 1]) === goal);
          const waiting = us.filter(far), ready = waiting.filter((u) => idle(u) && hexDistance(u.tile, anchor(stage)) <= 7);
          // si parte solo in più dei difensori (reparti nemici attorno alla meta): un giocatore li conta prima di attaccare
          const pieces = (l: Unit[]) => l.reduce((n, u) => n + u.size, 0);
          const need = Math.max(4, Math.ceil(pieces(foes().filter((e) => hexDistance(e.tile, anchor(goal)) <= 8)) * 1.3));
          if (pieces(ready) + pieces(us.filter((u) => !far(u))) >= need && ready.length >= Math.min(4, waiting.length)) send(ready, goal);
          else send(waiting.filter((u) => idle(u) && here(u) !== stage), stage);
          send(us.filter((u) => !far(u) && idle(u)), goal); // chi è già lì continua
        } else send(free, goal);
        break;
      }
      case 'hold': {
        // metà sulle mete (le riprende se cadono), l'altra metà contro i reparti nemici più vicini
        const lostT = R.targets.filter((p) => !mine(p));
        if (lostT.length) { send(free, nearest(centre, lostT)); break; }
        free.forEach((u, k) => {
          const t = R.targets[k % R.targets.length];
          if (k % 2 === 0 || !foes().length) { if (here(u) !== t) send([u], t); return; }
          const e = foes().reduce((a, b) => (hexDistance(a.tile, anchor(t)) <= hexDistance(b.tile, anchor(t)) ? a : b));
          if (hexDistance(e.tile, anchor(t)) <= 14) st.exec({ k: 'chase', units: [u.id], target: e.id }); else if (here(u) !== t) send([u], t);
        });
        break;
      }
      case 'kills': {
        // solo i nemici vicini (entrati nella tua terra o a pochi passi dai tuoi reparti): i presidi lontani non si inseguono
        const F = foes().filter((e) => st.owner[e.tile] === me || all.some((u) => hexDistance(u.tile, e.tile) <= 10));
        if (!F.length) break;
        for (const u of free) { const e = F.reduce((a, b) => (hexDistance(a.tile, u.tile) <= hexDistance(b.tile, u.tile) ? a : b)); st.exec({ k: 'chase', units: [u.id], target: e.id }); }
        break;
      }
      case 'provinces': case 'wells': case 'pocket': {
        const pool = G.kind === 'wells' ? R.wells.filter((p) => !mine(p)) : P.map((_, p) => p).filter((p) => P[p].tiles.length && anchor(p) >= 0 && !mine(p) && st.provPassable(p) && P[p].neighbors.some(mine));
        if (!pool.length) break;
        // i reparti si spartiscono le province più vicine (due per meta: una sola si fa respingere)
        free.forEach((u, k) => { if (k % 2 === 0 || !free[k - 1]) send([u, ...(free[k + 1] ? [free[k + 1]] : [])], nearest(u.tile, pool)); });
        break;
      }
      case 'works': {
        const own = P.map((_, p) => p).filter((p) => mine(p) && st.provWork[p] < 0 && !st.workBlock(p, 'fabbrica'));
        if (own.length) st.exec({ k: 'wall', provs: own.slice(0, 1), work: 'fabbrica' });
        break;
      }
    }
  };

  const limit = M.timeMs || MAX;
  while (!st.over && st.gameTimeMs < limit) {
    st.step();
    if (R.phase !== phase) { phase = R.phase; phaseAt.push(mmss(st.gameTimeMs)); }
    if (st.gameTimeMs < next) continue;
    next = st.gameTimeMs + THINK;
    gestures(); deploy(); orders();
    peak = Math.max(peak, army().length);
    if (process.env.TRACE && st.gameTimeMs % (Number(process.env.TRACE) * 1000 || 30_000) < THINK) console.log(`  ${mmss(st.gameTimeMs)} fase ${R.phase} obj ${st.objectives[0].progress}/${st.objectives[0].target} tue ${st.player.provinces} reparti ${army().length} nemici ${foes().length} persi ${R.lost} uccisi ${R.kills} truppe ${Math.round(st.player.troops)} vita ${Math.round(army().reduce((n, u) => n + u.hp, 0))}/${Math.round(foes().reduce((n, u) => n + u.hp, 0))} nemici in casa ${foes().filter((e) => st.owner[e.tile] === me).length} pezzi ${army().reduce((n, u) => n + u.size, 0)}/${foes().reduce((n, u) => n + u.size, 0)}`);
  }
  const stuck = (M.script ?? []).filter((b, i) => !R.fired.has(i) && b.id && (b.on.on === 'cmd' || b.on.on === 'zoom' || b.on.on === 'pan' || b.on.on === 'selected' || b.on.on === 'after')).map((b) => b.id);
  const phases = 1 + (M.phases?.length ?? 0);
  if (process.env.SHORT) { console.log(`${id} ${PLAY.padEnd(7)} ES=${process.env.ES ?? 1} ${st.over === 'victory' ? 'WIN ' : st.over ? 'LOSS' : 'OPEN'} ${mmss(st.gameTimeMs)} fase ${R.phase + 1}/${phases} persi ${R.lost} uccisi ${R.kills}`); continue; }
  console.log(`${id} ${(st.over ?? 'RUNNING').toUpperCase().padEnd(8)} ${mmss(st.gameTimeMs)} fase ${R.phase + 1}/${phases}${phaseAt.length ? ` (${phaseAt.join(', ')})` : ''} persi ${R.lost} uccisi ${R.kills} reparti ${army().length} (max ${peak}, schierati ${deployed}) nemici ${foes().length} tue ${st.player.provinces} obj ${st.objectives[0].progress}/${st.objectives[0].target}${stuck.length ? ` MAI SCATTATE: ${stuck.join(',')}` : ''}  — ${M.title}`);
}
