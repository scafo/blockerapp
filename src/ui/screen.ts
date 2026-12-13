// Schermi ad alta densità: il gioco disegna a DPR× (testi e linee nitidi) ma i layout ragionano in punti CSS.
import Phaser from 'phaser';
import { Capacitor } from '@capacitor/core';

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
// dentro la WebView dell'app iOS, navigator.hardwareConcurrency a volte mente (riporta ≤4 anche su telefoni recenti):
// lì ci fidiamo della piattaforma nativa, non del numero di core.
/** Modalità Performance (feedback dei giocatori, 8 dicembre 2026: "very laggy, potato pc"): la sceglie il giocatore nelle
 *  impostazioni; vale dal prossimo avvio. Un pixel per punto, niente bagliore, carta meno fitta. */
export const PERF_KEY = 'aa-perf';
let perf = false;
try { perf = localStorage.getItem(PERF_KEY) === '1'; } catch { /* niente salvataggio: spenta */ }
export const PERF_MODE = perf;
const lowEnd = perf || (Capacitor.getPlatform() === 'ios' ? false : (navigator.hardwareConcurrency || 4) <= 4); // telefoni economici: meno pixel da riempire
// nitidezza prima di tutto (si valida su browser): densità reale fino a 3, 2 sui dispositivi deboli
// telefoni (ricerca 13 dicembre 2026, Sentry: errori di grafica e lag sugli Android economici): al massimo 2, 1,5 se deboli
const phone = (navigator.maxTouchPoints || 0) > 0 && !(typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches);
export const DPR = perf ? 1 : Math.max(1, Math.min(window.devicePixelRatio || 1, phone ? (lowEnd ? 1.5 : 2) : lowEnd ? 2 : 3));
export const LOW_END = lowEnd;

/**
 * Mouse/trackpad + finestra abbastanza larga = desktop (interfaccia pensata apposta, non solo telefono ingrandito).
 * ?dense=1 forza desktop, ?dense=0 forza telefono: utile per confrontare i due layout senza cambiare schermo.
 */
export function isDesktop(): boolean {
  const forced = params?.get('dense');
  if (forced === '1') return true;
  if (forced === '0') return false;
  if (typeof matchMedia === 'undefined') return false;
  // le due domande al browser si fanno una volta sola: chiamate a ogni fotogramma (UI() lo chiede di continuo) erano il 9%
  // del tempo di calcolo della campagna (profilo del 27 novembre 2026); .matches poi si aggiorna da solo
  fineMq ??= matchMedia('(pointer: fine)');
  hoverNoneMq ??= matchMedia('(hover: none)');
  return fineMq.matches && !hoverNoneMq.matches && (window.innerWidth || 0) >= 1024;
}
let fineMq: MediaQueryList | null = null, hoverNoneMq: MediaQueryList | null = null;

/**
 * Ingrandimento dell'interfaccia: su desktop il layout è pensato per ~1600×900 punti e cresce poco oltre; sul telefono
 * segue la sua misura (verticale ~430 punti di larghezza, orizzontale ~900×500).
 */
export function uiScale(): number {
  // chiesta migliaia di volte a fotogramma: si ricalcola solo quando cambia la finestra
  const w = window.innerWidth || 900, h = window.innerHeight || 500;
  // legata alla misura: il ResizeObserver del gioco può arrivare prima dell'evento resize della finestra
  if (scaleCache > 0 && w === cacheW && h === cacheH) return scaleCache;
  cacheW = w;
  cacheH = h;
  // (Nico, 4 dicembre 2026: "sugli schermi grandi è tutto enorme, devo scrollare; in mobile è tutto minuscolo"): su desktop il
  // riferimento è 1600×900 e si cresce al massimo del 15% (prima 1280×720 fino a 1,75×: a 1920×1080 tutto era una volta e
  // mezza); sul telefono in verticale il riferimento è la larghezza vera del telefono (prima 900×500 anche in verticale, cioè
  // tutto rimpicciolito a 0,7), in orizzontale resta 900×500
  const desk = isDesktop(), portrait = h > w;
  const [rw, rh] = desk ? [1600, 900] : portrait ? [430, 760] : [900, 500];
  return (scaleCache = Phaser.Math.Clamp(Math.min(w / rw, h / rh), desk ? 1 : 0.8, desk ? 1.15 : 1.4));
}
let scaleCache = 0, cacheW = 0, cacheH = 0;
if (typeof window !== 'undefined') window.addEventListener('resize', () => { scaleCache = 0; });

/** Solo dito, niente mouse né trackpad (telefoni e tablet): i testi del tutorial parlano di dita, non di rotella. */
export const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

/** Pixel reali per punto d'interfaccia (densità × ingrandimento). */
export const UI = () => DPR * uiScale();

/** Dimensioni utili in punti d'interfaccia e orientamento. */
export function view(scene: Phaser.Scene) {
  const width = scene.scale.width / UI(), height = scene.scale.height / UI();
  return { width, height, portrait: height > width };
}

/** Camera delle scene di interfaccia: coordinate in punti CSS, disegno a piena densità. */
export function uiCamera(scene: Phaser.Scene) {
  const cam = scene.cameras.main.setZoom(UI()).setOrigin(0, 0).setRoundPixels(true);
  // a finestra ridimensionata lo zoom segue la scala nuova (Nico, 7 dicembre 2026: restava quella vecchia, l'interfaccia
  // usciva dallo schermo o lasciava un riquadro)
  const fit = () => cam.setZoom(UI());
  scene.scale.on('resize', fit);
  scene.events.once('shutdown', () => scene.scale.off('resize', fit));
}

/**
 * ?freeze=1: ferma il tempo di gioco per confronti prima/dopo deterministici (screenshot identici a ogni avvio).
 * Chi genera eventi/particelle/IA col tempo reale deve leggere FROZEN e, se vero, usare now() al posto di Date.now().
 */
export const FROZEN = params?.get('freeze') === '1';
export const now = (): number => (FROZEN ? 0 : Date.now());

/** Ancore in punti d'interfaccia, sul margine di sicurezza, scattate su una griglia di 8pt (allineamento pulito). */
export function anchors(scene: Phaser.Scene, margin = 16) {
  const { width, height } = view(scene);
  const inset = safeInsets();
  const snap = (v: number) => Math.round(v / 8) * 8;
  const x0 = snap(inset.left + margin), y0 = snap(inset.top + margin);
  const x1 = snap(width - inset.right - margin), y1 = snap(height - inset.bottom - margin);
  return {
    x0, y0, x1, y1, width: x1 - x0, height: y1 - y0, snap,
    topLeft: { x: x0, y: y0 }, topRight: { x: x1, y: y0 },
    bottomLeft: { x: x0, y: y1 }, bottomRight: { x: x1, y: y1 },
    centerX: snap((x0 + x1) / 2), centerY: snap((y0 + y1) / 2),
    /** i-esima di n colonne uguali dentro [x0,x1], con gap tra loro. */
    col: (i: number, n: number, gap = 16) => {
      const w = (x1 - x0 - gap * (n - 1)) / n;
      return { x: snap(x0 + i * (w + gap)), width: snap(w) };
    },
  };
}

/**
 * Margini di sicurezza (notch, angoli arrotondati, barra dei gesti) in punti d'interfaccia: dal CSS env(safe-area-inset-*),
 * che funziona con viewport-fit=cover (index.html). Zero su PC e nei browser che non li conoscono.
 */
export function safeInsets(): { top: number; right: number; bottom: number; left: number } {
  const zero = { top: 0, right: 0, bottom: 0, left: 0 };
  if (typeof document === 'undefined') return zero;
  if (Capacitor.getPlatform() === 'ios') return zero; // nell'app per iPhone il gioco sta già dentro i margini (.ios-app in index.html)
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;'
    + 'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
  document.body.append(probe);
  void probe.offsetHeight; // forza il layout prima di leggere lo stile: in alcune WebView env() torna 0 se letto nello stesso istante
  const cs = getComputedStyle(probe), k = uiScale();
  const out = { top: parseFloat(cs.paddingTop) / k || 0, right: parseFloat(cs.paddingRight) / k || 0,
    bottom: parseFloat(cs.paddingBottom) / k || 0, left: parseFloat(cs.paddingLeft) / k || 0 };
  probe.remove();
  return out;
}

/**
 * Riquadro HTML sopra il gioco (email, codice, nome, feedback): i clic restano suoi. Phaser ascolta il rilascio del mouse anche
 * sulla finestra, e un clic su CANCEL o CONFIRM arrivava anche al tasto del gioco che stava sotto (Nico, 1 dicembre 2026: "il
 * mouse trapassa la scheda", "tocchi cancel e passa direttamente").
 */
export function shieldDom(el: HTMLElement) {
  for (const ev of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
}
