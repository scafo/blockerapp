// Effetti sonori da sala operativa anni '50: clic di relè, telescrivente e radar sintetizzati; esplosioni, tonfi e ferro
// registrati (CC0, src/assets/sfx/README.md). I più frequenti hanno un intervallo minimo (niente mitragliate).
import { ac, buses, noise } from './engine';
import { playSample, type Sample } from './samples';
import { buzz } from '../ui/haptics';

export type Sfx =
  | 'click' | 'mark' | 'select' | 'open' | 'close' | 'error' | 'type' | 'ping' | 'order' | 'deploy'
  | 'conquer' | 'lost' | 'battle' | 'repelled' | 'held' | 'shot' | 'shotSmg' | 'shotCannon' | 'death' | 'boom'
  | 'build' | 'built' | 'event' | 'alert' | 'war' | 'peace' | 'reward' | 'victory' | 'defeat';

const MIN_GAP: Partial<Record<Sfx, number>> = { click: 40, mark: 35, type: 45, conquer: 110, shot: 90, shotSmg: 160, shotCannon: 260, lost: 500, death: 150, select: 60, ping: 300, battle: 400, error: 200,
  // (27 novembre, Nico: "certi rumori sono fortissimi, tipo quello di costruzione") costruendo in tante province insieme i
  // suoni si sommavano tutti nello stesso istante
  build: 300, built: 300, boom: 120, repelled: 300, held: 300, reward: 300 };
const last = new Map<Sfx, number>();

/** Vibrazione legata al suono (solo i momenti importanti; spenta dalle impostazioni). */
const VIB: Partial<Record<Sfx, number | number[]>> = {
  war: [60, 40, 60], alert: [20, 60, 20], event: 15, victory: [40, 60, 40, 60, 120], defeat: 150, boom: 40,
};

function env(g: GainNode, t: number, peak: number, a: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

/** Uscita: diretta sugli effetti più una parte nella sala (riverbero). */
function out(n: AudioNode, wet = 0.25) {
  const b = buses();
  n.connect(b.sfx);
  if (wet > 0) { const s = ac()!.createGain(); s.gain.value = wet; n.connect(s).connect(b.verb); }
}

// Suoni alla Hearts of Iron (Nico, 28 novembre 2026: "profondi, cattivi, reali, non suoni finti"): niente onde quadre,
// ottoni o tamburi sintetizzati; quelli pesanti sono registrazioni vere in una sala lunga.

/** Tono puro con inviluppo; `to` = glissato verso questa frequenza. */
function tone(t: number, f: number, dur: number, peak: number, to?: number, a = 0.005, wet = 0.25) {
  const c = ac()!, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, peak, a, dur);
  o.connect(g);
  out(g, wet);
  o.start(t);
  o.stop(t + a + dur + 0.05);
}

/** Rumore filtrato (carta, telex, metallo, soffio). */
function hiss(t: number, dur: number, peak: number, kind: BiquadFilterType, f: number, q = 1, a = 0.002, fTo?: number, wet = 0.2) {
  const c = ac()!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise();
  fl.type = kind;
  fl.frequency.setValueAtTime(f, t);
  if (fTo) fl.frequency.exponentialRampToValueAtTime(fTo, t + dur);
  fl.Q.value = q;
  env(g, t, peak, a, dur);
  s.connect(fl).connect(g);
  out(g, wet);
  s.start(t, Math.random() * 1.5);
  s.stop(t + a + dur + 0.05);
}

/** Clic di relè: due scatti secchi ravvicinati (Nico, 28 novembre 2026: "i click clack soddisfacenti ci stavano"). */
function relay(t: number, v = 1) {
  hiss(t, 0.012, 0.5 * v, 'highpass', 2500, 0.7, 0.002, undefined, 0);
  hiss(t + 0.018, 0.01, 0.3 * v, 'bandpass', 1800, 2, 0.002, undefined, 0);
}

/** Tamburo basso (timpano, grancassa): frequenza che scende, pelle di rumore scuro. */
function drum(t: number, f0: number, f1: number, dur: number, v = 1, wet = 0.35) {
  tone(t, f0, dur, 0.5 * v, f1, 0.003, wet);
  hiss(t, Math.min(0.25, dur * 0.6), 0.16 * v, 'lowpass', 420, 0.8, 0.002, 120, wet);
}

/** Bip del radar, basso e lontano, con eco. */
function radarPing(t: number, f = 880, v = 0.18) {
  const c = ac()!, o = c.createOscillator(), g = c.createGain(), dl = c.createDelay(1), fb = c.createGain(), o2 = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.5);
  env(g, t, v, 0.01, 0.5);
  dl.delayTime.value = 0.28;
  fb.gain.value = 0.3;
  o.connect(g);
  g.connect(o2);
  g.connect(dl).connect(fb).connect(dl);
  dl.connect(o2);
  out(o2, 0.5);
  o.start(t);
  o.stop(t + 0.6);
  setTimeout(() => o2.disconnect(), 2500);
}

const pick = (a: Sample[]): Sample => a[Math.floor(Math.random() * a.length)];

/** `vib = false` dove la scena vibra già per conto suo. */
export function sfx(name: Sfx, volume = 1, vib = true) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const now = performance.now(), gap = MIN_GAP[name];
  if (gap && now - (last.get(name) ?? -1e9) < gap) return;
  last.set(name, now);
  const v = VIB[name];
  if (v && vib) buzz(v);
  const t = c.currentTime + 0.005, k = volume;
  switch (name) {
    case 'click': relay(t, 0.6 * k); break;
    // segno sulla carta (provincia scelta, scheda aperta): clic leggero
    case 'mark': relay(t, 0.32 * k); hiss(t + 0.004, 0.03, 0.05 * k, 'bandpass', 1400 + Math.random() * 300, 2, 0.002, undefined, 0); break;
    case 'select': relay(t, 0.5 * k); playSample('metalPressA', 0.18 * k, { rate: 0.9 }); break;
    // carta che si sfoglia
    case 'open': relay(t, 0.5 * k); hiss(t + 0.02, 0.12, 0.05 * k, 'bandpass', 900, 1.5, 0.03, 2400, 0); break;
    case 'close': relay(t, 0.5 * k); hiss(t + 0.02, 0.1, 0.04 * k, 'bandpass', 2000, 1.5, 0.02, 700, 0); break;
    case 'error': playSample('metalPressB', 0.35 * k, { rate: 0.7, lowpass: 1500 }); playSample('thudC', 0.25 * k, { delay: 0.02, rate: 0.8 }); break;
    // telescrivente: martelletto + battuta, più scura
    case 'type': hiss(t, 0.018, 0.18 * k, 'bandpass', 2200 + Math.random() * 900, 3, 0.002, undefined, 0.05); hiss(t + 0.006, 0.03, 0.1 * k, 'lowpass', 420, 1, 0.002, undefined, 0.05); break;
    case 'ping': radarPing(t, 880, 0.14 * k); break;
    // ordine: clic e leva di ferro
    case 'order': relay(t, 0.6 * k); playSample('metalPressA', 0.4 * k, { delay: 0.02, rate: 0.85 + Math.random() * 0.1, wet: 0.15 }); break;
    // schieramento e conquista come prima (Nico, 29 novembre 2026: "andavano bene prima")
    case 'deploy': hiss(t, 0.18, 0.18 * k, 'lowpass', 400, 1, 0.01, undefined, 0); for (let i = 0; i < 3; i++) relay(t + 0.05 + i * 0.07, 0.5 * k); break;
    case 'conquer': relay(t, 0.7 * k); relay(t + 0.06, 0.45 * k); drum(t, 95, 45, 0.2, 0.3 * k, 0.15); break;
    // provincia persa: esplosione bassa e lontana
    case 'lost': playSample('boomShort', 0.55 * k, { rate: 0.85, wet: 0.35 }); break;
    case 'battle': if (!playSample('cannon', 0.45 * k, { lowpass: 1400, rate: 0.9 + Math.random() * 0.15 })) playSample('boomShort', 0.4 * k, { lowpass: 900 }); break;
    case 'repelled': playSample('boomShort', 0.45 * k, { rate: 0.75, wet: 0.3 }); playSample('metalClangB', 0.2 * k, { delay: 0.05, rate: 0.7, lowpass: 1800 }); break;
    case 'held': playSample('thudB', 0.4 * k, { rate: 0.8, wet: 0.25 }); playSample('metalPressB', 0.22 * k, { delay: 0.08, rate: 0.8 }); break;
    // spari registrati (fucili d'epoca a otturatore, mitra, cannone), ognuno un po' diverso
    case 'shot': if (!playSample(pick(['rifleA', 'rifleB', 'rifleC']), 0.28 * k, { rate: 0.9 + Math.random() * 0.2 })) hiss(t, 0.05, 0.12 * k, 'bandpass', 1200 + Math.random() * 400, 1.2); break;
    case 'shotSmg': if (!playSample('smg', 0.24 * k, { rate: 0.92 + Math.random() * 0.16 })) hiss(t, 0.05, 0.12 * k, 'bandpass', 1200 + Math.random() * 400, 1.2); break;
    case 'shotCannon': if (!playSample('cannon', 0.3 * k, { rate: 0.95 + Math.random() * 0.15 })) playSample('boomShort', 0.3 * k); break;
    case 'death': if (!playSample('thud', 0.5 * k, { rate: 0.85 + Math.random() * 0.2 })) playSample('thudA', 0.5 * k, { rate: 0.8 }); break;
    case 'boom': if (playSample('explosion', 0.7 * k)) playSample('impact', 0.45 * k, { delay: 0.25, rate: 0.9 }); else playSample('blast', 0.7 * k, { wet: 0.3 }); break;
    // cantiere: colpi di ferro veri
    case 'build': playSample('metalClangA', 0.16 * k, { rate: 0.8, wet: 0.25 }); playSample('metalClangB', 0.13 * k, { delay: 0.16, rate: 0.75, wet: 0.25 }); playSample('thudC', 0.07 * k, { delay: 0.3, rate: 0.85 }); break;
    case 'built': relay(t, 0.5 * k); playSample('metalClangA', 0.18 * k, { delay: 0.03, rate: 0.7, wet: 0.35 }); break;
    // dispaccio in arrivo: raffica di telex e un bip lontano
    case 'event': for (let i = 0; i < 9; i++) hiss(t + i * 0.045 + Math.random() * 0.02, 0.018, 0.16 * k, 'bandpass', 2200 + Math.random() * 900, 3, 0.002, undefined, 0.05); radarPing(t + 0.45, 660, 0.08 * k); break;
    // allarme: due colpi di ferro e un tonfo basso
    case 'alert': playSample('metalClangB', 0.4 * k, { rate: 0.75, wet: 0.3 }); playSample('metalClangB', 0.4 * k, { delay: 0.32, rate: 0.7, wet: 0.3 }); playSample('boomShort', 0.25 * k, { delay: 0.05, lowpass: 600 }); break;
    // dichiarazione di guerra: esplosione profonda, poi il colpo lungo che rimbomba
    case 'war': playSample('boomLow', 0.8 * k, { wet: 0.5 }); playSample('blast', 0.5 * k, { delay: 0.35, rate: 0.7, lowpass: 2000, wet: 0.5 }); playSample('metalClangA', 0.25 * k, { delay: 0.05, rate: 0.6, wet: 0.5 }); break;
    // pace: ferro che si posa, piano
    case 'peace': playSample('metalSwing', 0.4 * k, { rate: 0.8, wet: 0.5 }); playSample('thudB', 0.25 * k, { delay: 0.35, rate: 0.7, lowpass: 800, wet: 0.4 }); break;
    case 'reward': relay(t, 0.5 * k); playSample('metalPressB', 0.35 * k, { delay: 0.04, rate: 0.9, wet: 0.2 }); break;
    // vittoria: salve di cannoni nella sala
    case 'victory': for (let i = 0; i < 3; i++) playSample('cannon', 0.5 * k, { delay: i * 0.55, rate: 0.85, wet: 0.5 }); playSample('boomLow', 0.7 * k, { delay: 1.7, wet: 0.5 }); break;
    // sconfitta: esplosione profonda e un colpo lento che si spegne
    case 'defeat': playSample('boomLow', 0.8 * k, { wet: 0.5 }); playSample('blast', 0.45 * k, { delay: 0.6, rate: 0.6, lowpass: 1200, wet: 0.6 }); break;
  }
}
