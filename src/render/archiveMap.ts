// Archivio della Caduta in 3D (Nico, 29 novembre 2026: "mappa con punti, che si capisca che si può ispezionare tutto"): la
// carta d'Europa stesa come un tavolo luminoso e inclinata, sette punti dove stanno i frammenti. Quelli trovati sono fasci
// di luce accesi, quelli mancanti punti spenti col punto di domanda. Il mouse gira un poco la carta e accende il punto più
// vicino; quello scelto pulsa. three.js su un canvas a parte, copiato in un canvas 2D che Phaser usa come texture.
// Dal 9 dicembre 2026 è la carta della scheda Clan della Sala Radar: un punto per clan (Nico: "perché non c'è la mappa in clans").
import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryObject } from 'topojson-specification';
import type { FeatureCollection, Position } from 'geojson';

export interface ArchivePin {
  lon: number;
  lat: number;
  found: boolean;
  label?: string; // scritta sopra il punto (di base il numero, o "?" se manca)
  color?: number; // colore del fascio (di base ghiaccio se trovato, ardesia se no): il Registro colora per esito
  icon?: HTMLCanvasElement; // stemma sopra il fascio (clan), con la scritta sopra
}

// colori freddi del gioco (niente arancio): azzurro del Lume, ghiaccio, ardesia
const BLUE = 0x5c98e8, ICE = 0x9fd0f5, SLATE = 0x5d6b78;
// carte: l'Europa (archivio) e il mondo (scheda Clan, Nico 9 dicembre 2026: "in clans fai una mappa del mondo")
const REGIONS = {
  europe: { lon0: -12, lon1: 42, lat0: 34, lat1: 71, kx: Math.cos((52 * Math.PI) / 180), grid: 5 },
  world: { lon0: -180, lon1: 180, lat0: -56, lat1: 80, kx: 1, grid: 30 },
};
export type MapRegion = keyof typeof REGIONS;
const PW = 10; // lato lungo della carta in unità della scena

/** Scritta su una piccola texture (numero del punto); larga quanto il testo, così le sigle dei clan non escono tagliate. */
function labelTex(text: string, color: string): THREE.Texture {
  const o = document.createElement('canvas');
  const font = 'bold 72px sans-serif';
  let q = o.getContext('2d')!;
  q.font = font;
  o.width = Math.max(128, Math.ceil(q.measureText(text).width) + 24);
  o.height = 128;
  q = o.getContext('2d')!;
  q.fillStyle = color;
  q.font = font;
  q.textAlign = 'center';
  q.textBaseline = 'middle';
  q.fillText(text, o.width / 2, 68);
  const t = new THREE.CanvasTexture(o);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ArchiveMap {
  readonly canvas: HTMLCanvasElement; // 2D, per la texture di Phaser
  private gl: HTMLCanvasElement;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private board = new THREE.Group();
  private pins: { g: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; head: THREE.Mesh; found: boolean; col: number; base: number }[] = [];
  private plane!: THREE.Mesh;
  private zoomK = 1; // ingrandimento della carta (clan: rotella, pizzico, trascinamento; Nico, 10 dicembre 2026)
  private mouse = { x: 0, y: 0, in: false };
  private dirty = true;
  private sel = -1;
  private t0 = performance.now();
  hot = -1; // punto sotto il mouse
  private B: (typeof REGIONS)[MapRegion];
  private world = false; // mondo: punti più bassi e scritte più piccole (la carta è più fitta)
  private PH: number;

  /** Punto della carta (lon, lat) nel piano della carta. */
  private onMap(lon: number, lat: number) {
    const B = this.B;
    return new THREE.Vector3(((lon - B.lon0) / (B.lon1 - B.lon0) - 0.5) * PW, ((lat - B.lat0) / (B.lat1 - B.lat0) - 0.5) * this.PH, 0);
  }

  /** Dove cade sullo schermo (pixel del canvas) un punto della carta: serve per non mettere le sedi sotto le colonne. */
  screenOf(lon: number, lat: number): { x: number; y: number } {
    const v = this.board.localToWorld(this.onMap(lon, lat)).project(this.cam);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }

  constructor(private w: number, private h: number, dpr: number, pins: ArchivePin[], region: MapRegion = 'europe') {
    this.B = REGIONS[region];
    this.world = region === 'world';
    this.PH = (PW * (this.B.lat1 - this.B.lat0)) / ((this.B.lon1 - this.B.lon0) * this.B.kx);
    const PH = this.PH;
    this.gl = document.createElement('canvas');
    this.r = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.gl.width;
    this.canvas.height = this.gl.height;
    this.cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
    this.cam.position.set(0, -11.5, 12);
    if (region === 'world') { this.cam.position.set(0, -5.2, 8.2); this.cam.lookAt(0, 0.7, 0); } // carta bassa e larga: camera più vicina e più dall'alto
    else this.cam.lookAt(0, 0.6, 0);
    this.scene.add(this.board);
    this.board.updateMatrixWorld();
    this.cam.updateMatrixWorld();
    // la carta: per ora un vetro scuro con la griglia; la terra arriva appena caricata
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), mat);
    this.plane = plane;
    this.board.add(plane);
    void this.drawLand(mat);
    // bordo della carta, un filo
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(PW, PH)), new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.5 }));
    this.board.add(edge);
    this.addPins(pins);
  }

  /** Punti sulla carta (anche dopo, quando si sa dove cadono sullo schermo). */
  addPins(pins: ArchivePin[]) {
    const placed: THREE.Vector3[] = [];
    pins.forEach((p, i) => {
      const g = new THREE.Group(), at = this.onMap(p.lon, p.lat), col = p.color ?? (p.found ? ICE : SLATE), hgt = this.world ? 1.6 : p.found ? 2.2 : 0.7;
      g.position.copy(at);
      const base = this.world ? 0.6 : 1; // sul mondo il punto è più piccolo: la carta è più fitta
      g.scale.setScalar(base / this.zoomK);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, hgt, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: p.found ? 0.9 : 0.6 }));
      beam.rotation.x = Math.PI / 2;
      beam.position.z = hgt / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      ring.position.z = 0.01;
      const head = new THREE.Mesh(new THREE.SphereGeometry(p.found ? 0.16 : 0.11, 16, 12), new THREE.MeshBasicMaterial({ color: p.found ? 0xffffff : col }));
      head.position.z = hgt;
      const num = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(p.label ?? (p.found ? String(i + 1) : '?'), p.found ? '#e9f4ff' : '#8a949a'), transparent: true, depthTest: false }));
      const ns = this.world ? 0.8 : 0.55, img = (num.material.map as THREE.CanvasTexture).image as HTMLCanvasElement;
      num.scale.set((ns * img.width) / img.height, ns, 1); // il gruppo sul mondo è già rimpicciolito; larga quanto la scritta
      // missioni vicine: la scritta sale sopra quelle già messe, così I.2 e I.3 non si coprono (2 dicembre 2026)
      const near = placed.filter((q) => q.distanceTo(at) < 0.6).length;
      placed.push(at);
      num.position.z = hgt + (this.world ? 0.3 : 0.45) + near * 0.5;
      if (p.icon) {
        // stemma del clan in cima al fascio, la sigla sopra
        const em = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(p.icon), transparent: true, depthTest: false }));
        (em.material.map as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
        em.scale.setScalar(0.75);
        em.position.z = hgt + 0.45;
        num.position.z = hgt + 1.05 + near * 0.5;
        g.add(em);
      }
      g.add(beam, ring, head, num);
      this.board.add(g);
      this.pins.push({ g, beam, ring, head, found: p.found, col, base });
    });
    this.dirty = true;
  }

  /** Terra, confini e griglia dei meridiani sulla texture della carta (world-atlas, caricata a parte). */
  private async drawLand(mat: THREE.MeshBasicMaterial) {
    const { lon0: LON0, lon1: LON1, lat0: LAT0, lat1: LAT1, grid } = this.B, world = LON1 - LON0 >= 360, PH = this.PH;
    const S = world ? 4096 : 1600, o = document.createElement('canvas'); // mondo più fitto: si può ingrandire
    o.width = S;
    o.height = Math.round((S * PH) / PW);
    const q = o.getContext('2d')!, W = o.width, H = o.height;
    const px = (lon: number, lat: number): [number, number] => [((lon - LON0) / (LON1 - LON0)) * W, (1 - (lat - LAT0) / (LAT1 - LAT0)) * H];
    q.fillStyle = 'rgba(8,18,30,0.92)';
    q.fillRect(0, 0, W, H);
    q.strokeStyle = 'rgba(92,152,232,0.14)';
    q.lineWidth = 1;
    for (let lon = Math.ceil(LON0 / grid) * grid; lon <= LON1; lon += grid) { const [x] = px(lon, 0); q.beginPath(); q.moveTo(x, 0); q.lineTo(x, H); q.stroke(); }
    for (let lat = Math.ceil(LAT0 / grid) * grid; lat <= LAT1; lat += grid) { const [, y] = px(0, lat); q.beginPath(); q.moveTo(0, y); q.lineTo(W, y); q.stroke(); }
    const tex = new THREE.CanvasTexture(o);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat.map = tex;
    mat.needsUpdate = true;
    this.dirty = true;
    const topo = (await import('world-atlas/countries-50m.json')).default as unknown as Topology<{ countries: GeometryObject }>;
    const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection;
    const ring = (r: Position[]) => r.forEach(([lon, lat], k) => { const [x, y] = px(lon, lat); if (k) q.lineTo(x, y); else q.moveTo(x, y); });
    q.fillStyle = 'rgba(92,152,232,0.16)';
    q.strokeStyle = 'rgba(159,208,245,0.55)';
    q.lineWidth = world ? 1 : 1.4;
    for (const f of fc.features) {
      const g = f.geometry;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of polys) {
        if (!poly[0]?.some(([lon, lat]) => lon > LON0 - 5 && lon < LON1 + 5 && lat > LAT0 - 5 && lat < LAT1 + 5)) continue;
        const lons = poly[0].map(([lon]) => lon);
        if (Math.max(...lons) - Math.min(...lons) > 180) {
          if (!world) continue; // anelli a cavallo del 180° (Russia, Artico): sull'Europa riempirebbero tutta la carta
          // sul mondo: i punti a ovest del 180° si spostano di un giro e l'anello si disegna due volte (di qua e di là del bordo)
          const un = poly.map((r) => r.map(([lon, lat]) => [lon < 0 ? lon + 360 : lon, lat] as Position));
          for (const sh of [0, -360]) {
            q.beginPath();
            for (const r of un) ring(r.map(([lon, lat]) => [lon + sh, lat] as Position));
            q.fill('evenodd');
            q.stroke();
          }
          continue;
        }
        q.beginPath();
        for (const r of poly) ring(r);
        q.fill('evenodd');
        q.stroke();
      }
    }
    tex.needsUpdate = true;
    this.dirty = true;
  }

  /** Punto del mondo della scena sotto un pixel del canvas, sul piano della carta (null fuori). */
  private hit(x: number, y: number): THREE.Vector3 | null {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam);
    this.board.updateMatrixWorld();
    return rc.intersectObject(this.plane, false)[0]?.point ?? null;
  }

  /** La carta resta sotto la vista: non si porta fuori del tutto. */
  private clampBoard() {
    const k = this.zoomK, mx = (PW * (k - 1)) / 2 + 0.5, my = (this.PH * (k - 1)) / 2 + 0.5;
    this.board.position.x = Math.max(-mx, Math.min(mx, this.board.position.x));
    this.board.position.y = Math.max(-my, Math.min(my, this.board.position.y));
  }

  /** Ingrandisce di `f` volte (1–6) tenendo fermo il punto sotto (x, y). */
  zoomBy(f: number, x: number, y: number) {
    const k = Math.max(1, Math.min(6, this.zoomK * f));
    if (k === this.zoomK) return;
    const at = this.hit(x, y), local = at ? this.board.worldToLocal(at.clone()) : null;
    this.zoomK = k;
    this.board.scale.setScalar(k);
    for (const p of this.pins) p.g.scale.setScalar(p.base / k); // i punti restano della stessa misura
    if (local) {
      const now = this.hit(x, y);
      this.board.updateMatrixWorld();
      const was = this.board.localToWorld(local.clone());
      if (now) { this.board.position.x += now.x - was.x; this.board.position.y += now.y - was.y; }
    }
    if (k === 1) this.board.position.set(0, 0, 0);
    this.clampBoard();
    this.dirty = true;
  }

  /** Sposta la carta di (dx, dy) pixel, come trascinata da (x, y). */
  panBy(x: number, y: number, dx: number, dy: number) {
    const a = this.hit(x, y), b = this.hit(x + dx, y + dy);
    if (!a || !b) return;
    this.board.position.x += b.x - a.x;
    this.board.position.y += b.y - a.y;
    this.clampBoard();
    this.dirty = true;
  }

  /** Puntatore in pixel del canvas; `inside` = il mouse è sopra la carta. */
  setPointer(x: number, y: number, inside: boolean) {
    if (x === this.mouse.x && y === this.mouse.y && inside === this.mouse.in) return;
    this.mouse = { x, y, in: inside };
    this.dirty = true;
  }

  /** Punto scelto (pulsa), -1 nessuno. */
  setSelected(i: number) {
    if (i === this.sel) return;
    this.sel = i;
    this.dirty = true;
  }

  /** Disegna se qualcosa si muove (il punto scelto pulsa sempre); true se il canvas è cambiato. */
  render(): boolean {
    const m = this.mouse, q = 1 / this.zoomK; // ingrandita la carta gira meno (si sposta col trascinamento)
    const tz = m.in ? (m.x / this.w - 0.5) * 0.5 * q : 0, tx = m.in ? (m.y / this.h - 0.5) * 0.18 * q : 0;
    let moving = this.dirty || this.sel >= 0 || Math.abs(tz - this.board.rotation.z) + Math.abs(tx - this.board.rotation.x) > 0.0005;
    this.board.rotation.z += (tz - this.board.rotation.z) * 0.08;
    this.board.rotation.x += (tx - this.board.rotation.x) * 0.08;
    this.board.updateMatrixWorld();
    // punto più vicino al mouse (in pixel), entro 40 px
    const v = new THREE.Vector3();
    let hot = -1, best = 40;
    this.pins.forEach((p, i) => {
      p.head.getWorldPosition(v).project(this.cam);
      const d = Math.hypot(((v.x + 1) / 2) * this.w - m.x, ((1 - v.y) / 2) * this.h - m.y);
      p.ring.getWorldPosition(v).project(this.cam);
      const d2 = Math.hypot(((v.x + 1) / 2) * this.w - m.x, ((1 - v.y) / 2) * this.h - m.y);
      if (m.in && Math.min(d, d2) < best) { best = Math.min(d, d2); hot = i; }
    });
    if (hot !== this.hot) { this.hot = hot; moving = true; }
    const pulse = 1 + 0.35 * Math.sin((performance.now() - this.t0) / 220);
    this.pins.forEach((p, i) => {
      const s = i === this.sel ? pulse * 1.6 : i === this.hot ? 1.5 : 1;
      p.ring.scale.setScalar(s);
      p.head.scale.setScalar(i === this.sel || i === this.hot ? 1.4 : 1);
      (p.beam.material as THREE.MeshBasicMaterial).color.setHex(i === this.sel ? 0xffffff : p.col);
    });
    this.dirty = false;
    if (!moving) return false;
    this.r.render(this.scene, this.cam);
    const c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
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
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
