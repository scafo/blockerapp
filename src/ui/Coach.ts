// La mano della regia (Nico, 29 novembre 2026: "il tutorial deve essere molto meglio, far vedere come muovere"): un puntatore
// che mostra il gesto passo per passo (prima il reparto, poi il tasto, poi il posto), una scritta grande in alto e un anello
// sul punto. Ogni passo si capisce da quello che il giocatore ha già fatto (selezione, strumento acceso); quando l'ordine
// aspettato arriva la mano sparisce da sola.
import Phaser from 'phaser';
import { ME, type RunState } from '../game/RunState';
import { nearestProvince, type CoachDo } from '../game/mission';
import { lineIcon } from './lineIcons';
import { termStyle, TCOL } from './terminal';
import { hex } from '../config/palette';
import { view } from './screen';
import { analytics } from '../analytics/analytics';

export interface CoachApi {
  state: () => RunState;
  tileToScreen: (i: number) => { x: number; y: number };
  selectedUnit: () => number | null;
  selectedCard: () => string | null;
  activeTool: () => 'line' | 'zone' | 'nation' | null;
  cardPos: () => { x: number; y: number } | null;
  actionPos: (kind: 'line' | 'zone' | 'nation') => { x: number; y: number } | null;
  labelPos: () => { x: number; y: number; minLeft?: number }; // minLeft: il bordo sinistro della scritta non va più in là
  // COSTRUISCI (Nico, 2 dicembre 2026: "istruzioni passo per passo"): tasto, riga della fabbrica, pannello aperto, scelta fatta
  buildBtnPos: () => { x: number; y: number } | null;
  buildRowPos: (w: string) => { x: number; y: number } | null;
  buildOpen: () => boolean;
  buildWork: () => string | null;
  // PAUSA (Nico, 4 dicembre 2026: "una freccia che indica lo stop invece di un paragrafo col generale")
  pauseBtnPos: () => { x: number; y: number } | null;
  pausePressed: () => number;
}

// ordine che chiude ogni gesto
const DONE: Record<Exclude<CoachDo, 'none' | 'select' | 'note' | 'pause'>, string[]> = {
  move: ['move', 'push'], deploy: ['deploy'], line: ['hold', 'push'], nation: ['front'], zone: ['zone'], divide: ['divide'], merge: ['merge'], build: ['wall'],
};
const KEY: Record<'line' | 'zone' | 'nation', string> = { line: 'LINE (G)', zone: 'REGIONS (O)', nation: 'ATTACK NATION (N)' };

export class Coach {
  private mode: CoachDo = 'none';
  private at = -1; // casella del posto indicato
  private text = '';
  private base = 0; // ordini già dati quando la mano è comparsa
  private hand: Phaser.GameObjects.Container;
  private ring: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private glide = 0; // 0..1: la mano scivola dal reparto al posto (gesto del muovere)

  constructor(scene: Phaser.Scene, private api: CoachApi) {
    const shadow = lineIcon(scene, 'pointer', 3, 3, 38, 0x000000).setAlpha(0.6), icon = lineIcon(scene, 'pointer', 0, 0, 38, 0xffffff);
    this.hand = scene.add.container(0, 0, [shadow, icon]).setDepth(46).setVisible(false);
    this.ring = scene.add.graphics().setDepth(45).setVisible(false);
    this.ring.lineStyle(3, 0xffffff, 1).strokeCircle(0, 0, 22).lineStyle(2, 0x000000, 0.5).strokeCircle(0, 0, 25);
    scene.tweens.add({ targets: this.ring, scale: { from: 0.75, to: 1.25 }, alpha: { from: 1, to: 0.35 }, duration: 650, yoyo: true, repeat: -1 });
    this.label = scene.add.text(0, 0, '', termStyle(17, TCOL.text)).setOrigin(0.5, 0).setDepth(46).setAlign('center')
      .setBackgroundColor(hex(TCOL.bg)).setPadding(14, 8, 14, 8).setVisible(false);
    scene.tweens.add({ targets: this, glide: 1, duration: 1300, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Nuovo gesto da mostrare (o 'none' per toglierlo). */
  private shownAt = 0; // quando è comparso il gesto: PostHog misura quanto ci mette il giocatore a farlo

  get step(): string {
    return this.mode;
  }

  set(mode: CoachDo, at?: [number, number], text = '') {
    const st = this.api.state();
    if (mode !== 'none' && mode !== 'note') { this.shownAt = Date.now(); analytics.design(['ordine', 'mostra', mode]); }
    this.mode = mode;
    this.text = text;
    this.at = at ? (() => { const p = nearestProvince(st.map, at); return p >= 0 ? st.map.provinces[p].anchor : -1; })() : -1;
    this.base = mode === 'pause' ? this.api.pausePressed() : mode === 'none' || mode === 'select' || mode === 'note' ? 0 : DONE[mode].reduce((n, k) => n + st.cmdCount(k), 0);
  }

  update() {
    const st = this.api.state();
    if (this.mode === 'none') return this.show(null, '');
    if (this.mode === 'note') return this.show(null, this.text);
    if (this.mode === 'pause') { // la mano sul tasto finché non lo premi, poi resta la scritta della missione
      if (this.api.pausePressed() > this.base) { this.done(); this.mode = 'note'; return this.show(null, this.text); }
      return this.show(this.api.pauseBtnPos(), 'PRESS PAUSE (SPACE)');
    }
    if (this.mode !== 'select' && DONE[this.mode].reduce((n, k) => n + st.cmdCount(k), 0) > this.base) { this.done(); this.mode = 'none'; return this.show(null, ''); }
    const mine = st.unitsOf(ME), sel = this.api.selectedUnit();
    const unitNear = () => {
      if (!mine.length) return null;
      const u = this.at >= 0 ? [...mine].sort((a, b) => dist(a.tile, this.at) - dist(b.tile, this.at))[0] : mine[0];
      return this.api.tileToScreen(u.tile);
    };
    const dist = (a: number, b: number) => { const p = this.api.tileToScreen(a), q = this.api.tileToScreen(b); return Math.hypot(p.x - q.x, p.y - q.y); };
    const place = this.at >= 0 ? this.api.tileToScreen(this.at) : null;
    switch (this.mode) {
      case 'select':
        if (sel !== null) return this.show(null, this.text || 'UNIT SELECTED');
        return this.show(unitNear(), this.text || 'CLICK YOUR UNIT');
      case 'move': {
        if (sel === null) return this.show(unitNear(), 'CLICK A UNIT TO SELECT IT');
        const from = unitNear();
        if (!place) return this.show(null, this.text || 'NOW CLICK WHERE IT MUST GO');
        // la mano scivola dal reparto al posto: il gesto si vede
        const k = this.glide, p = from ? { x: from.x + (place.x - from.x) * k, y: from.y + (place.y - from.y) * k } : place;
        return this.show(p, this.text || 'NOW CLICK THE MARKED PLACE', place);
      }
      case 'deploy':
        if (!this.api.selectedCard()) return this.show(this.api.cardPos(), 'PICK A UNIT CARD');
        return this.show(this.at >= 0 ? place : this.api.tileToScreen(st.map.provinces[st.capitalProv[ME]].anchor), this.text || 'CLICK YOUR CAPITAL TO DEPLOY IT');
      case 'line': case 'zone': case 'nation': {
        if (sel === null) return this.show(unitNear(), 'CLICK A UNIT TO SELECT IT');
        if (this.api.activeTool() !== this.mode) return this.show(this.api.actionPos(this.mode), `PRESS ${KEY[this.mode]}`);
        return this.show(place, this.text || (this.mode === 'line' ? 'DRAG ACROSS THE MAP TO DRAW THE FRONT LINE' : 'CLICK THE MARKED PLACE'));
      }
      case 'build': // 1. B o il tasto COSTRUISCI, 2. la fabbrica nella lista, 3. una tua provincia
        if (!this.api.buildOpen()) return this.show(this.api.buildBtnPos(), 'PRESS B (BUILD)');
        if (this.api.buildWork() !== 'fabbrica') return this.show(this.api.buildRowPos('fabbrica'), 'PICK FACTORY IN THE LIST');
        return this.show(place ?? this.api.tileToScreen(st.map.provinces[st.capitalProv[ME]].anchor), this.text || 'CLICK ONE OF YOUR PROVINCES');
      case 'divide': case 'merge':
        if (sel === null) return this.show(unitNear(), 'CLICK A UNIT TO SELECT IT');
        return this.show(null, this.text);
    }
  }

  /** Mano sul punto (anello sul punto `ring`, o sotto la mano), scritta grande in alto al centro. */
  private show(p: { x: number; y: number } | null, text: string, ring?: { x: number; y: number }) {
    const lp = this.api.labelPos();
    // mai fuori dallo schermo (telefono in verticale, 7 dicembre 2026: la scritta usciva a sinistra)
    const vw = view(this.label.scene).width;
    this.label.setWordWrapWidth(vw - 56).setText(text);
    const half = this.label.width / 2;
    const lo = Math.max(half + 8, (lp.minLeft ?? 0) + half);
    this.label.setPosition(Phaser.Math.Clamp(lp.x, lo, Math.max(lo, vw - half - 8)), lp.y).setVisible(!!text);
    this.hand.setVisible(!!p);
    if (p) this.hand.setPosition(p.x + 12, p.y + 14);
    const r = ring ?? p;
    this.ring.setVisible(!!r);
    if (r) this.ring.setPosition(r.x, r.y);
  }

  private done() {
    analytics.design(['ordine', 'fatto', this.mode], Math.round((Date.now() - this.shownAt) / 1000));
  }

  destroy() {
    this.hand.destroy();
    this.ring.destroy();
    this.label.destroy();
  }
}
