// Lockstep: tutti i computer fanno girare lo stesso motore con gli stessi ordini nello stesso passo.
// Ogni passo (tick, 500 ms di gioco) è un "turno". I miei ordini partono per il turno attuale + DELAY: così fanno in tempo
// ad arrivare agli altri prima che ci arrivino. Ogni computer manda il suo pacchetto per ogni turno, anche vuoto: un turno
// si gioca solo quando ci sono i pacchetti di tutti i giocatori. Ogni tanto si confronta l'impronta dello stato (hash)
// per accorgersi se due partite si sono separate.
import { BALANCE } from '../config/balance';
import type { RunState } from '../game/RunState';
import type { Cmd } from '../game/commands';
import type { Transport, NetMsg } from './transport';

export const DELAY = 2; // turni di ritardo degli ordini (2 × 500 ms)
const HASH_EVERY = 20; // turni fra due confronti dell'impronta
const WAIT_WARN_MS = 3000; // dopo quanto si segnala chi non risponde
const ASK_MS = 1000; // fermi da tanto così: si chiede di rispedire il pacchetto che manca
const KEEP = 240; // pacchetti miei tenuti per rispedirli (2 minuti di gioco)

type Then = (r: unknown) => void;

export class Lockstep {
  /** Prossimo turno da giocare. */
  turn = 0;
  private acc = 0;
  private inbox = new Map<number, Map<number, Cmd[]>>(); // turno → giocatore → ordini
  private mine: { c: Cmd; then?: Then }[] = [];
  private thens = new Map<number, Then[]>(); // turno → richiami dei miei ordini, in ordine
  private hashes = new Map<number, number>(); // mie impronte (turno → hash)
  private dropped = new Map<number, number>(); // giocatore uscito → dal turno
  private missing = new Map<number, number>(); // ospite: giocatore assente dalla stanza → da quando
  private sent = new Map<number, Omit<NetMsg, 'from'>>(); // turno → mio pacchetto (per rispedirlo se si è perso)
  private waitingSince = 0;
  private askedAt = 0;
  /** Giocatori che si aspettano da più di qualche secondo (per l'interfaccia). */
  waiting: number[] = [];
  /** La partita si è separata da quella di un altro (turno), null se tutto bene. */
  desync: number | null = null;

  /** `exec`: l'esecuzione vera degli ordini (la scena sostituisce `state.exec` con la coda: gli ordini passano tutti da qui). */
  constructor(readonly state: RunState, readonly tr: Transport, readonly me: number, readonly humans: number[], readonly host: boolean,
    private exec: (c: Cmd, by: number) => unknown = (c, by) => state.exec(c, by), ids?: string[]) {
    tr.onMessage((m) => this.receive(m));
    // ospite: chi esce dalla stanza (chiude la scheda, perde la rete) non si aspetta più
    // (dopo 6 s di assenza: un attimo di rete che balla non basta)
    if (host && ids) tr.onMembers((list) => {
      const now = performance.now();
      ids.forEach((id, f) => {
        if (f === me || !humans.includes(f)) return;
        if (list.some((m) => m.id === id)) this.missing.delete(f);
        else if (!this.missing.has(f)) this.missing.set(f, now);
      });
    });
    // i primi DELAY turni sono vuoti per tutti: nessuno ha ancora dato ordini
    for (let t = 0; t < DELAY; t++) this.inbox.set(t, new Map(humans.map((h) => [h, [] as Cmd[]])));
  }

  /** Ordine del giocatore locale: parte fra DELAY turni; `then` riceve il risultato quando viene eseguito. */
  queue(c: Cmd, then?: Then) {
    this.mine.push({ c, then });
  }

  private receive(m: NetMsg) {
    if (m.t === 'in') {
      const turn = m.turn as number, f = m.f as number;
      if (!this.humans.includes(f) || f === this.me || turn < this.turn) return; // turno già giocato: copia rispedita
      let row = this.inbox.get(turn);
      if (!row) this.inbox.set(turn, (row = new Map()));
      row.set(f, m.cmds as Cmd[]);
      const h = m.h as [number, number] | undefined;
      if (h) { const mine = this.hashes.get(h[0]); if (mine !== undefined && mine !== h[1] && this.desync === null) this.desync = h[0]; }
    } else if (m.t === 'need') {
      // a un altro manca un mio pacchetto (il broadcast non garantisce la consegna: la partita restava ferma per sempre,
      // feedback del 15 dicembre 2026): si rispediscono quello e i successivi
      if (m.f === this.me) return;
      for (const [t, msg] of this.sent) if (t >= (m.turn as number)) this.tr.send(msg);
    } else if (m.t === 'drop') {
      this.dropped.set(m.f as number, m.turn as number);
    }
  }

  /** Il giocatore `f` ha lasciato la partita (lo decide l'ospite): dal turno indicato non lo si aspetta più. */
  drop(f: number) {
    if (!this.host || this.dropped.has(f)) return;
    const turn = this.turn + DELAY + 1;
    this.dropped.set(f, turn);
    this.tr.send({ t: 'drop', f, turn });
  }

  private ready(turn: number): boolean {
    const row = this.inbox.get(turn);
    return this.humans.every((h) => h === this.me ? !!row?.has(h) : row?.has(h) || (this.dropped.get(h) ?? Infinity) <= turn);
  }

  /** Avanza col tempo vero; ritorna i passi giocati. Se manca il pacchetto di qualcuno si aspetta (la partita si ferma). */
  update(deltaMs: number): number {
    const st = this.state, tick = BALANCE.tick.ms;
    for (const [f, since] of this.missing) if (performance.now() - since > 6000) { this.missing.delete(f); this.drop(f); }
    this.acc = Math.min(this.acc + deltaMs * (st.speed || 1), tick * 4); // dopo un'attesa non si recupera tutto di colpo
    let n = 0;
    while (this.acc >= tick) {
      if (!this.ready(this.turn)) {
        const now = performance.now();
        if (!this.waitingSince) this.waitingSince = now;
        if (now - this.waitingSince > WAIT_WARN_MS) {
          const row = this.inbox.get(this.turn);
          this.waiting = this.humans.filter((h) => h !== this.me && !row?.has(h) && !this.dropped.has(h));
        }
        if (now - this.waitingSince > ASK_MS && now - this.askedAt > ASK_MS) { this.askedAt = now; this.tr.send({ t: 'need', turn: this.turn, f: this.me }); }
        this.acc = tick; // fermi finché non arriva
        break;
      }
      this.waitingSince = 0;
      this.waiting = [];
      this.acc -= tick;
      this.play(this.turn);
      this.turn++;
      n++;
    }
    return n;
  }

  /** Gioca un turno: ordini di tutti (per giocatore, nell'ordine in cui li ha dati), poi un passo del mondo. */
  private play(turn: number) {
    const st = this.state, row = this.inbox.get(turn)!;
    // i miei ordini per turn + DELAY: si spediscono ora
    const out = this.mine.splice(0);
    const tgt = turn + DELAY;
    let mineRow = this.inbox.get(tgt);
    if (!mineRow) this.inbox.set(tgt, (mineRow = new Map()));
    mineRow.set(this.me, out.map((x) => x.c));
    this.thens.set(tgt, out.map((x) => x.then ?? (() => {})));
    const h = turn > 0 && turn % HASH_EVERY === 0 ? [turn, st.hash()] as [number, number] : undefined;
    if (h) this.hashes.set(h[0], h[1]);
    const msg = { t: 'in', turn: tgt, f: this.me, cmds: out.map((x) => x.c), h };
    this.tr.send(msg);
    this.sent.set(tgt, msg);
    this.sent.delete(tgt - KEEP);
    for (const f of [...this.humans].sort((a, b) => a - b)) {
      const cmds = row.get(f) ?? [];
      const thens = f === this.me ? this.thens.get(turn) ?? [] : [];
      cmds.forEach((c, k) => { const r = this.exec(c, f); thens[k]?.(r); });
    }
    this.thens.delete(turn);
    this.inbox.delete(turn);
    if (!st.over && !st.paused && !st.placingAny) st.step();
    if (this.hashes.size > 50) for (const k of [...this.hashes.keys()].slice(0, 25)) this.hashes.delete(k);
  }
}
