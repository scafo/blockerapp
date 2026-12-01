// Carta chiara (Nico, 28 novembre 2026: "acqua blu e mappa beige, tenendo i pixel uguali"; poi "falla già con lo stile più
// chiaro": è quella normale). Quella scura si rimette dal pannello debug (tasto \); la scelta resta in questo browser.
const KEY = 'aa-map-light';

export const MAP_LIGHT = (() => {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
})();

export function setMapLight(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* niente */ }
}

// Skin della mappa (Nico, 29 novembre 2026: "le skin della mappa con stili diversi"): ogni stile cambia i toni della terra
// (dalla pianura alla montagna), del mare (dalla costa al largo), le linee fra le province, le fessure fra i puntini e il
// fondo. I colori dei territori restano quelli delle fazioni: si devono riconoscere in ogni stile. La scelta resta in
// questo browser; si applica alla partita successiva.
export type MapSkinId = 'classic' | 'terminal' | 'blueprint' | 'warroom' | 'neon' | 'thermal' | 'atlas' | 'midnight';
export interface MapSkin {
  land: string[]; sea: string[]; provLine: string; gap: number; gapA: number; bg: number; scan?: number;
  vector?: { hatch: string; coast: string; grid: string }; // carta a linee (Radar Terminal): mare a righe, coste accese, griglia
}

const SKINS: Record<Exclude<MapSkinId, 'classic'>, MapSkin> = {
  // dalla foto di riferimento di Nico: terra verde petrolio scura, mare a righe oblique, linee ciano accese
  terminal: { land: ['#124542', '#124542', '#124542', '#124542', '#124542', '#124542', '#124542'], sea: ['#06201e', '#06201e', '#06201e'], provLine: '#1d6a60', gap: 0x000000, gapA: 0.18, bg: 0x041110, scan: 0x000000,
    vector: { hatch: '#22867b', coast: '#6ff7e6', grid: '#3fcfbf' } },
  blueprint: { land: ['#1c4c93', '#1f529b', '#2258a3', '#265eab', '#2a65b3', '#2e6cbb', '#3373c3'], sea: ['#123a7a', '#0e3068', '#0b2858'], provLine: '#cfe2ff', gap: 0xcfe2ff, gapA: 0.14, bg: 0x08204a },
  warroom: { land: ['#d3c49b', '#cdbd94', '#c7b68d', '#c0ae86', '#b9a67e', '#b19e77', '#a99670'], sea: ['#6a5640', '#5b4a37', '#4c3e2e'], provLine: '#7d6a4c', gap: 0x1a120b, gapA: 0.28, bg: 0x2a1f17 },
  neon: { land: ['#1e0b3d', '#220d44', '#26104c', '#2b1254', '#30155d', '#361866', '#3c1b70'], sea: ['#070212', '#05010d', '#04010a'], provLine: '#ff3fd2', gap: 0x000000, gapA: 0.6, bg: 0x030108 },
  thermal: { land: ['#3a1a6e', '#4b1d72', '#5d2075', '#712474', '#87296f', '#9d3068', '#b43a60'], sea: ['#0d1034', '#0a0c29', '#07081e'], provLine: '#e8457a', gap: 0x000000, gapA: 0.45, bg: 0x03040f },
  // la vecchia carta blu scura (Nico, 29 novembre 2026: "la vecchia skin blu si potrebbe già mettere"): i valori di prima della
  // carta chiara (WorldMap con MAP_LIGHT spento)
  midnight: { land: ['#1b2331', '#1f283a', '#253046', '#2c3953', '#354463', '#405176', '#4d6089'], sea: ['#d0d8e1', '#b5c0cc', '#9aa7b7'], provLine: '#3a4352', gap: 0x05070a, gapA: 0.86, bg: 0x05070a },
  atlas: { land: ['#efe4c8', '#e9dcbd', '#e2d3b1', '#dacaa5', '#d1bf98', '#c7b48b', '#bca97f'], sea: ['#c2b391', '#b3a382', '#a39373'], provLine: '#7d705c', gap: 0x2b2620, gapA: 0.18, bg: 0x2b2620 },
};
const SKIN_KEY = 'aa-map-skin';

export function mapSkinId(): MapSkinId {
  try {
    const v = localStorage.getItem(SKIN_KEY) as MapSkinId | null;
    return v && (v === 'classic' || v in SKINS) ? v : 'classic';
  } catch { return 'classic'; }
}

export function setMapSkin(id: MapSkinId) {
  try { localStorage.setItem(SKIN_KEY, id); } catch { /* niente */ }
}

/** Tavolozza dello stile scelto; null = la carta di sempre (chiara o scura). */
export function mapSkin(): MapSkin | null {
  const id = mapSkinId();
  return id === 'classic' ? null : SKINS[id];
}
