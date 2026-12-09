// Registro della Sala Radar in 3D (Nico, 24 novembre 2026, riferimento: riquadri smussati di luce sospesi nel buio, ognuno
// allungato in una scia a lunga esposizione verso il centro; "come sull'Apple Watch, muovi il mouse e ti ingrandisce le
// immagini"). Ogni riquadro è un blocco smussato davanti alla camera e la sua scia un fascio di fili, puntini o immagini che va
// indietro nello spazio: la prospettiva lo porta al centro. Alcuni riquadri sono voci vere del registro (campagne, potenze,
// frammenti dell'archivio) con la loro foto; gli altri blocchi di luce. Il mouse sposta la camera e ingrandisce i riquadri
// vicini. three.js su un canvas a parte, copiato in un canvas 2D che la scena Phaser usa come texture.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface RadarEntry {
  img: TexImageSource;
  title: string;
  line: string;
  id?: string; // per legare il riquadro alla sua riga nella lista accanto
  // luci che hanno un senso (Nico, 9 dicembre 2026): accesa = online, blu = chiede l'amicizia, peso 0–1 = punti (scia e lato)
  on?: boolean;
  ask?: boolean;
  weight?: number;
  me?: boolean; // tu: al centro dello schermo radar
}

// colori freddi del gioco: azzurro del Lume, bianco del testo, grigio ardesia (niente oro né arancio)
const BLUE = 0x5c98e8, SLATE = 0xa9bccb, ICE = 0x9fd0f5;
const Z0 = 6; // piano delle facce

export class RegistryRadar {
  readonly canvas: HTMLCanvasElement; // 2D, per la texture di Phaser
  private gl: HTMLCanvasElement;
  private r: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private tiles: { g: THREE.Group; s: number; entry: RadarEntry | null }[] = [];
  private mouse = { x: 0, y: 0, in: false };
  private dirty = true;
  private sweep: THREE.Mesh | null = null; // lancetta del radar: gira sempre
  private last = performance.now();
  hot: RadarEntry | null = null;
  private focus: RadarEntry | null = null; // voce indicata dalla lista accanto: il suo riquadro viene avanti

  constructor(private w: number, private h: number, dpr: number, entries: RadarEntry[]) {
    this.gl = document.createElement('canvas');
    this.r = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.gl.width;
    this.canvas.height = this.gl.height;
    this.scene.background = new THREE.Color(0x05080d); // fondo del gioco (come sfondo della scena il colore resta giusto col bloom)
    this.cam = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    this.composer = new EffectComposer(this.r);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.cam));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.9, 0.25, 0.45));
    this.composer.addPass(new OutputPass());

    // da pixel del riferimento a spazio 3D sul piano delle facce, riscalato sull'area della pagina
    const K = (2 * Math.tan(THREE.MathUtils.degToRad(25)) * Z0) / h, sx = w / 1440, sy = h / 836, ss = Math.min(sx, sy) * 1.1; // vista stretta: i riquadri seguono il lato corto, così restano dentro
    // ogni luce è una voce vera (prima molti blocchi erano solo decorazione): le prime della classifica prendono i posti più
    // vicini al centro e sono più grandi; la scia (lunga esposizione) cresce coi punti; accesa e chiara se online, spenta e
    // grigia se no, blu se chiede l'amicizia
    const add = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };
    // schermo radar (Nico, 9 dicembre 2026: "migliora la grafica qui"): tu al centro, gli amici accesi sul cerchio interno legati a
    // te da un filo di luce, gli altri sul cerchio esterno; cerchi e croce del radar, una lancetta che gira
    const SQ = 0.78, R1 = 150, R2 = 225, R3 = 300; // cerchi in pixel del riferimento (schiacciati in altezza: il radar è inclinato)
    const at = (px: number, py: number) => new THREE.Vector3(px * sx * K, -py * sy * K, -Z0);
    const scope = new THREE.Group();
    scope.position.copy(at(0, 30));
    scope.position.z -= 0.4;
    scope.scale.set(sx * K, sy * K * SQ, 1);
    this.scene.add(scope);
    const lineMat = (o: number) => new THREE.LineBasicMaterial({ color: ICE, opacity: o, ...add });
    for (const [r, o] of [[R1, 0.22], [R2, 0.16], [R3, 0.1]] as const) {
      const pts = Array.from({ length: 97 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * r, Math.sin((i / 96) * Math.PI * 2) * r, 0));
      scope.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(o)));
    }
    scope.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-R3, 0, 0), new THREE.Vector3(R3, 0, 0),
      new THREE.Vector3(0, -R3, 0), new THREE.Vector3(0, R3, 0)]), lineMat(0.08)));
    this.sweep = new THREE.Mesh(new THREE.CircleGeometry(R3, 48, 0, 0.55), new THREE.MeshBasicMaterial({ color: ICE, opacity: 0.07, side: THREE.DoubleSide, ...add }));
    scope.add(this.sweep);
    // posti: tu al centro, poi i cerchi
    const meE = entries.find((e) => e.me), lit = entries.filter((e) => !e.me && (e.on || e.ask)), dim = entries.filter((e) => !e.me && !(e.on || e.ask));
    const place = new Map<RadarEntry, [number, number, number]>();
    if (meE) place.set(meE, [0, 30, 92]);
    const ring = (list: RadarEntry[], r: number, off: number) => list.forEach((e, i) => {
      const a = off + (i / Math.max(1, list.length)) * Math.PI * 2;
      place.set(e, [Math.cos(a) * r, 30 - Math.sin(a) * r * SQ, 50 + 26 * Math.max(0, Math.min(1, e.weight ?? 0.5))]);
    });
    ring(lit, R1, Math.PI / 2);
    ring(dim, R2, Math.PI / 2 + 0.4);
    // fili di luce da te agli amici accesi
    if (meE) for (const e of lit) {
      const [px, py] = place.get(e)!;
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([at(0, 30), at(px, py)]), new THREE.LineBasicMaterial({ color: e.ask ? BLUE : ICE, opacity: 0.35, ...add })));
    }
    entries.filter((e) => place.has(e)).forEach((entry) => {
      const [px, py, ps] = place.get(entry)!, wt = Math.max(0, Math.min(1, entry.weight ?? 0.5)), lit = entry.on || entry.ask;
      const col = entry.ask ? BLUE : entry.on ? ICE : SLATE, c = new THREE.Color(col);
      const g = new THREE.Group(), s = ps * ss * K;
      g.position.set(px * sx * K, -py * sy * K, -Z0);
      this.scene.add(g);
      const map = new THREE.Texture(entry.img as never);
      map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true;
      // faccia: la foto, spenta se offline
      g.add(new THREE.Mesh(new RoundedBoxGeometry(s, s, s * 0.12, 3, s * 0.16), new THREE.MeshBasicMaterial({ map, color: lit ? 0xffffff : 0x9aa3ab })));
      const L = Z0 * (0.2 + 1.2 * wt); // scia: più punti, più lunga
      const n = 18, plane = new THREE.PlaneGeometry(s * 0.96, s * 0.96);
      for (let k = 1; k <= n; k++) {
        const f = k / n, m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, color: c, opacity: (1 - f) * (lit ? 0.22 : 0.05), ...add }));
        m.position.z = -L * f;
        g.add(m);
      }
      // cornice dietro la foto: piena se acceso (il bagliore la fa brillare), leggera se offline (si vede che c'è)
      const rim = new THREE.Mesh(new RoundedBoxGeometry(s * 1.1, s * 1.1, s * 0.06, 3, s * 0.18), new THREE.MeshBasicMaterial({ color: c, opacity: lit ? 1 : 0.3, ...add }));
      rim.position.z = -s * 0.08;
      g.add(rim);
      if (lit) {
        // acceso: fili di luce lungo la scia
        const pos: number[] = [], cols: number[] = [];
        for (let k = -0.45; k <= 0.46; k += 0.15) for (const [x, y] of [[k, -0.5], [k, 0.5], [-0.5, k], [0.5, k]]) {
          pos.push(x * s, y * s, 0, x * s, y * s, -L);
          cols.push(c.r, c.g, c.b, 0, 0, 0);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, opacity: 0.5, ...add })));
      }
      this.tiles.push({ g, s, entry });
    });
  }

  /** Puntatore in pixel del canvas; `inside` = il mouse è sopra l'area del registro. */
  setPointer(x: number, y: number, inside: boolean) {
    if (x === this.mouse.x && y === this.mouse.y && inside === this.mouse.in) return;
    this.mouse = { x, y, in: inside };
    this.dirty = true;
  }

  /** Voce indicata da fuori (la riga sotto il mouse nella lista): il suo riquadro si ingrandisce come sotto il puntatore. */
  setFocus(e: RadarEntry | null) {
    if (e === this.focus) return;
    this.focus = e;
    this.dirty = true;
  }

  /** Disegna se qualcosa si muove; true se il canvas è cambiato. */
  render(): boolean {
    const m = this.mouse, ax = m.in ? (m.x / this.w - 0.5) * 1.6 : 0, ay = m.in ? -(m.y / this.h - 0.5) : 0;
    let moving = this.dirty || Math.abs(ax - this.cam.position.x) + Math.abs(ay - this.cam.position.y) > 0.002;
    const now = performance.now(), dt = Math.min(100, now - this.last);
    this.last = now;
    if (this.sweep) { this.sweep.rotation.z -= dt * 0.0011; moving = true; } // un giro ogni ~6 s
    this.cam.position.x += (ax - this.cam.position.x) * 0.06;
    this.cam.position.y += (ay - this.cam.position.y) * 0.06;
    this.cam.lookAt(0, 0, -20);
    this.cam.updateMatrixWorld();
    // lente: i riquadri vicini al puntatore si ingrandiscono e vengono avanti; il più vicino con una voce è quello indicato
    const v = new THREE.Vector3(), K = (2 * Math.tan(THREE.MathUtils.degToRad(25)) * Z0) / this.h;
    let hot: RadarEntry | null = null, hotD = 1e9;
    for (const t of this.tiles) {
      v.copy(t.g.position).project(this.cam);
      const sx = ((v.x + 1) / 2) * this.w, sy = ((1 - v.y) / 2) * this.h, d = Math.hypot(sx - m.x, sy - m.y);
      const f = this.focus; // la riga indicata nella lista vince sul puntatore (le colonne stanno sopra il 3D)
      const z = f ? (t.entry === this.focus ? 1.8 : 1) : m.in ? 1 + Math.max(0, 1 - d / 220) * 0.8 : 1, k = t.g.scale.x;
      if (Math.abs(z - k) > 0.002) {
        moving = true;
        t.g.scale.setScalar(k + (z - k) * 0.12);
        t.g.position.z = -Z0 + (t.g.scale.x - 1) * 0.6;
      }
      if (m.in && t.entry && d < hotD && d < (t.s / K) * t.g.scale.x) { hotD = d; hot = t.entry; }
    }
    this.hot = this.focus ?? (m.in ? hot : null);
    this.dirty = false;
    if (!moving) return false;
    this.composer.render();
    const c = this.canvas.getContext('2d')!;
    c.drawImage(this.gl, 0, 0);
    return true;
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
        (x as THREE.MeshBasicMaterial).map?.dispose();
        x.dispose();
      });
    });
    this.composer.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
