// Colonna sonora orchestrale cupa (Nico, 29 novembre 2026: "tieni la musica ma cambiala", scelta "orchestrale cupa"):
// quattro brani veri CC0 da opengameart.org (src/assets/music/README.md). Base: Laments of the War e Siberian Intro;
// campagna in pace: Evil Approach e Siberian Intro; in guerra: War Theme ed Evil Approach. I brani si alternano e passano
// dall'uno all'altro sfumando. In campagna sotto la musica restano il vento e la statica della radio.
import { ac, buses, onAudioChange } from './engine';
import { hasSample, loopSample } from './samples';
import laments from '../assets/music/laments.mp3?url';
import siberian from '../assets/music/siberian-intro.mp3?url';
import evil from '../assets/music/evil-approach.mp3?url';
import warTheme from '../assets/music/war-theme.mp3?url';

/**
 * Brani scaricati una volta sola e tenuti in memoria (Nico, 10 dicembre 2026: ogni brano suonato da un elemento audio chiedeva
 * il file a pezzi, ~700 richieste a brano ogni 12 ore su Vercel). Dal secondo passaggio il brano suona dalla memoria.
 */
const cached = new Map<string, Promise<string>>();
function blobOf(url: string): Promise<string> {
  let p = cached.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => { cached.delete(url); return url; });
    cached.set(url, p);
  }
  return p;
}

export type MusicMode = 'off' | 'hq' | 'run';

const FADE = 3; // secondi di dissolvenza fra due brani
const SWITCH_MIN_MS = 20_000; // pace ↔ guerra: non si cambia brano più spesso di così

/** Brani di ogni momento, in ordine (si alternano). */
function playlist(mode: MusicMode, intensity: number): string[] {
  if (mode === 'hq') return [laments, siberian];
  return intensity >= 1 ? [warTheme, evil] : [evil, siberian];
}

interface Track { el: HTMLAudioElement; src: MediaElementAudioSourceNode; gain: GainNode }

class Music {
  private mode: MusicMode = 'off';
  private intensity = 0; // 0 pace, 1 guerra, 2 offensiva
  private out: GainNode | null = null;
  private track: Track | null = null;
  private list: string[] = [];
  private idx = 0;
  private switchedAt = 0;
  private timer: number | null = null;
  private amb: AudioBufferSourceNode[] = []; // ambiente registrato della campagna (vento, statica radio)

  constructor() {
    onAudioChange(() => { if (this.mode !== 'off' && !this.out) this.start(this.mode); });
  }

  setMode(mode: MusicMode) {
    if (mode === this.mode && (mode === 'off' || this.out)) return;
    this.stop();
    this.mode = mode;
    if (mode !== 'off') this.start(mode);
  }

  setIntensity(v: number) {
    this.intensity = v;
    const want = playlist(this.mode, v);
    if (!this.out || this.mode !== 'run' || want[0] === this.list[0] || performance.now() - this.switchedAt < SWITCH_MIN_MS) return;
    this.list = want;
    this.idx = 0;
    this.play(this.list[0]);
  }

  private start(mode: MusicMode) {
    const c = ac();
    if (!c || c.state !== 'running' || this.out) return; // parte al primo tocco (regola dei browser)
    this.out = c.createGain();
    this.out.connect(buses().music);
    this.list = playlist(mode, this.intensity);
    this.idx = 0;
    this.play(this.list[0]);
    this.timer = window.setInterval(() => this.check(), 500);
  }

  /** Brano nuovo che entra sfumando; quello di prima esce sfumando. */
  private play(url: string) {
    const c = ac();
    if (!c || !this.out) return;
    this.fadeOut(this.track);
    const el = new Audio();
    el.preload = 'auto';
    const src = c.createMediaElementSource(el), gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    src.connect(gain).connect(this.out);
    this.track = { el, src, gain };
    void blobOf(url).then((u) => {
      if (this.track?.el !== el) return; // nel frattempo è cambiato brano
      const t = c.currentTime; // la dissolvenza parte quando il brano c'è
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(1, t + FADE);
      el.src = u;
      void el.play().catch(() => { /* riprova al prossimo controllo */ });
    });
    this.switchedAt = performance.now();
  }

  private fadeOut(tr: Track | null) {
    const c = ac();
    if (!tr || !c) return;
    const t = c.currentTime;
    tr.gain.gain.cancelScheduledValues(t);
    tr.gain.gain.setValueAtTime(Math.max(0.0001, tr.gain.gain.value), t);
    tr.gain.gain.exponentialRampToValueAtTime(0.0001, t + FADE);
    setTimeout(() => { tr.el.pause(); tr.src.disconnect(); tr.gain.disconnect(); tr.el.removeAttribute('src'); tr.el.load(); }, FADE * 1000 + 200);
  }

  /** Ogni mezzo secondo: ambiente della campagna appena pronto, brano dopo quando questo sta per finire. */
  private check() {
    if (!this.out) return;
    if (this.mode === 'run' && !this.amb.length && hasSample('ambWind') && hasSample('ambRadio')) {
      this.amb = [loopSample('ambWind', 0.35, this.out), loopSample('ambRadio', 0.22, this.out)].filter((x): x is AudioBufferSourceNode => !!x);
    }
    const el = this.track?.el;
    if (!el) return;
    if (!el.src) return; // brano ancora in arrivo
    if (el.paused && !el.ended) { void el.play().catch(() => {}); return; }
    if (el.ended || (el.duration > 0 && el.duration - el.currentTime < FADE)) {
      this.idx = (this.idx + 1) % this.list.length;
      this.play(this.list[this.idx]);
    }
  }

  private stop() {
    const c = ac();
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.fadeOut(this.track);
    this.track = null;
    if (!c || !this.out) { this.out = null; return; }
    const out = this.out, amb = this.amb;
    this.amb = [];
    setTimeout(() => {
      for (const a of amb) { try { a.stop(); } catch { /* già ferma */ } }
      out.disconnect();
    }, FADE * 1000 + 300);
    this.out = null;
  }
}

export const music = new Music();
