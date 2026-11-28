// Carta chiara (Nico, 28 novembre 2026: "acqua blu e mappa beige, tenendo i pixel uguali"; poi "falla già con lo stile più
// chiaro": è quella normale). Quella scura si rimette dal pannello debug (tasto \); la scelta resta in questo browser.
const KEY = 'aa-map-light';

export const MAP_LIGHT = (() => {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
})();

export function setMapLight(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* niente */ }
}
