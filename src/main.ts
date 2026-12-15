import { Capacitor } from '@capacitor/core';
import { installAudioUnlock } from './audio/engine';
import Phaser from 'phaser';
import { analytics } from './analytics/analytics';
import { cloudSync } from './online/cloudSave';
import { PALETTE } from './config/palette';
import { BootScene } from './scenes/BootScene';
import { CampScene } from './scenes/CampScene';
import { HudScene } from './scenes/HudScene';
import { LoadScene } from './scenes/LoadScene';
import { TreeScene } from './scenes/TreeScene';
import { TitleScene } from './scenes/TitleScene';
import { IntroScene } from './scenes/IntroScene';
import { ResultScene } from './scenes/ResultScene';
import { ReplayScene } from './scenes/ReplayScene';
import { RunScene } from './scenes/RunScene';
import { DevScene } from './scenes/dev/DevScene';
import { DPR, PERF_KEY } from './ui/screen';
import { installHotkeys } from './ui/hotkeys';
import { initDevProfile } from './save/devProfiles';
import { installJobNotifications } from './online/notifications';
import { gameCenterSignIn } from './online/gameCenter';
import { installInAppBar } from './ui/inAppBar';

// misura dei font una volta per stile: Phaser la rifà per ogni testo nuovo (disegna su un canvas e legge i pixel), e i
// pannelli che si ricostruiscono ne creano decine alla volta. Solo per i testi nuovi (lo stile completo è noto).
{
  type M = { ascent: number; descent: number; fontSize: number };
  const TS = Phaser.GameObjects.TextStyle.prototype as unknown as { setStyle: (this: { metrics: M }, s: Record<string, unknown>, u: boolean, d: boolean) => unknown };
  const orig = TS.setStyle, cache = new Map<string, M>();
  document.fonts?.addEventListener?.('loadingdone', () => cache.clear()); // font arrivato dopo: si rimisura
  TS.setStyle = function (style, updateText, setDefaults) {
    if (!setDefaults || !style || style.metrics) return orig.call(this, style, updateText, setDefaults);
    const key = [style.font, style.fontFamily, style.fontSize, style.fontStyle, style.testString, style.baselineX, style.baselineY].join('|');
    const m = cache.get(key);
    if (m) return orig.call(this, { ...style, metrics: m }, updateText, setDefaults);
    const r = orig.call(this, style, updateText, setDefaults);
    cache.set(key, { ascent: this.metrics.ascent, descent: this.metrics.descent, fontSize: this.metrics.fontSize });
    return r;
  };
}

// dopo un deploy i pezzi caricati al volo (carte delle missioni) cambiano nome e i vecchi spariscono: chi aveva la pagina aperta
// riceve "Failed to fetch dynamically imported module" (Sentry, dicembre 2026). Si ricarica la pagina una volta per prendere i nuovi.
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('aa-reloaded')) return;
    sessionStorage.setItem('aa-reloaded', '1');
  } catch { return; }
  e.preventDefault();
  location.reload();
});

initDevProfile(); // ?profile=nuovo|dopo1|medio|max: sposta il salvataggio su una chiave di prova, prima di tutto
installHotkeys();
installAudioUnlock(); // l'audio parte al primo tocco (regola dei browser)
installJobNotifications(); // app iOS/Android: avviso quando finisce un lavoro della base
gameCenterSignIn(); // app iOS: Game Center
installInAppBar(); // dentro Instagram, TikTok e simili: come aprire il gioco nel browser
import bodyUrl from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal.woff2';
import bodyBoldUrl from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2';
import titleUrl from '@fontsource/oswald/files/oswald-latin-600-normal.woff2';
import monoUrl from '@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2';
import serifUrl from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2';
import dataUrl from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2';
import pixelUrl from '@fontsource/vt323/files/vt323-latin-400-normal.woff2';
import techUrl from '@fontsource/chakra-petch/files/chakra-petch-latin-500-normal.woff2';
import techBoldUrl from '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2';
import techRegUrl from '@fontsource/chakra-petch/files/chakra-petch-latin-400-normal.woff2';
import techItalicUrl from '@fontsource/chakra-petch/files/chakra-petch-latin-400-italic.woff2';
import techHeavyUrl from '@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2';
import termUrl from './assets/fonts/DejaVuSansMono.ttf';
import { phoneGate } from './ui/phoneGate';
import { oneTab } from './ui/oneTab';
import { openImagePacks } from './ui/images';
import { openIconPack } from './ui/icons';
import { openPack } from './ui/packs';
import packFonts from 'virtual:pack/fonts';
import { portalInit } from './online/crazygames';

analytics.init();
portalInit(); // versione CrazyGames: il loro SDK (altrove non fa niente)

// app per iPhone: il gioco sta dentro i margini di sicurezza (sotto l'ora e la Dynamic Island, sopra la barra dei gesti);
// prima la barra in alto ci finiva sotto (8 dicembre 2026). CSS in index.html (.ios-app)
if (Capacitor.getPlatform() === 'ios') document.documentElement.classList.add('ios-app');
const host = document.getElementById('game')!;
const MIN = 64; // sotto questa misura (riquadro nascosto o in caricamento) WebGL non riesce a creare i framebuffer
const size = () => ({
  w: Math.round((host.clientWidth || window.innerWidth) * DPR),
  h: Math.round((host.clientHeight || window.innerHeight) * DPR),
});

let game: Phaser.Game | null = null;
let fontsReady = false;

/** I testi di Phaser vanno disegnati con i font già caricati, altrimenti restano col font di riserva. */
async function loadFonts() {
  try {
    // tutti in un pacco solo (src/ui/packs.ts); il nome del file è quello senza l'impronta della build
    const packed = await openPack(packFonts);
    const url = (u: string) => `url(${packed[u.split('/').pop()!.replace(/-[\w-]{8}(?=\.)/, '').replace(/\.\w+$/, '')] ?? u})`;
    const faces = [
      new FontFace('Barlow Semi Condensed', url(bodyUrl), { weight: '500' }),
      new FontFace('Barlow Semi Condensed', url(bodyBoldUrl), { weight: '700' }),
      new FontFace('Oswald', url(titleUrl), { weight: '600' }),
      new FontFace('Share Tech Mono', url(monoUrl), { weight: '400' }),
      new FontFace('Cormorant Garamond', url(serifUrl), { weight: '600' }),
      new FontFace('IBM Plex Mono', url(dataUrl), { weight: '500' }),
      new FontFace('VT323', url(pixelUrl), { weight: '400' }),
      new FontFace('Chakra Petch', url(techUrl), { weight: '500' }),
      new FontFace('Chakra Petch', url(techBoldUrl), { weight: '600' }),
      new FontFace('Chakra Petch', url(techRegUrl), { weight: '400' }),
      new FontFace('Chakra Petch', url(techItalicUrl), { weight: '400', style: 'italic' }),
      new FontFace('Chakra Petch', url(techHeavyUrl), { weight: '700' }),
      new FontFace('DejaVu Sans Mono', url(termUrl), { weight: '400' }),
    ];
    for (const f of await Promise.all(faces.map((x) => x.load()))) document.fonts.add(f);
  } catch {
    /* senza font si usa quello di riserva */
  }
}

/**
 * Chi riceve il clic quando più oggetti sono sotto il puntatore (Nico, 1 dicembre 2026: "a volte clicchi, la pagina carica nel
 * niente"). Phaser li ordina con la lista di disegno della camera, dove ci sono solo gli oggetti di primo livello: quelli dentro
 * un contenitore (le pagine, i tasti) contavano come i più in basso, e un riquadro cliccabile della Base sotto la pagina rubava
 * il clic (BUILD dell'Arsenale apriva la prossima missione). Qui l'ordine è quello vero del disegno: prima il posto del
 * contenitore di primo livello, poi il posto dentro ogni contenitore.
 */
type Sortable = Phaser.GameObjects.GameObject & { parentContainer?: Phaser.GameObjects.Container | null };
(Phaser.Input.InputPlugin.prototype as unknown as { sortGameObjects: (o: Sortable[], p: Phaser.Input.Pointer) => Sortable[] }).sortGameObjects = function (objs, pointer) {
  if (objs.length < 2 || !pointer.camera) return objs;
  const list = pointer.camera.renderList as Phaser.GameObjects.GameObject[];
  const path = (o: Sortable): number[] => {
    const out: number[] = [];
    let x: Sortable = o;
    while (x.parentContainer) { out.unshift(x.parentContainer.list.indexOf(x)); x = x.parentContainer as Sortable; }
    out.unshift(list.indexOf(x));
    return out;
  };
  const keys = new Map(objs.map((o) => [o, path(o)]));
  return objs.sort((a, b) => {
    const A = keys.get(a)!, B = keys.get(b)!;
    for (let i = 0; i < Math.max(A.length, B.length); i++) { const d = (B[i] ?? -1) - (A[i] ?? -1); if (d) return d; }
    return 0;
  });
};

/** WebGL c'è? Senza, Phaser ripiegava sul disegno Canvas e la partita si rompeva (la carta usa WebGL: Sentry, 9 dicembre 2026). */
let webgl: boolean | undefined;
function hasWebGL(): boolean {
  if (webgl !== undefined) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') ?? c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    webgl = !!gl && !gl.isContextLost();
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // libera subito il contesto di prova
  } catch { webgl = false; }
  return webgl;
}

function noWebGL() {
  host.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#e6e9ee;font:500 16px/1.5 Helvetica,Arial,sans-serif">Archeon needs WebGL graphics.<br>Turn on hardware acceleration or open the game in Chrome or Safari.</div>';
}

// WebGL c'è ma si rompe a metà (telefoni deboli: "Framebuffer status", "Shader failed", texture di base senza glTexture all'avvio):
// il gioco restava fermo e i tasti non rispondevano (feedback "The buttons didn't work", Sentry, 10 dicembre 2026). Si ferma
// il ciclo e si mostra l'avviso invece dello schermo morto.
// Prima volta: si riprova da soli in Modalità prestazioni (meno pixel, niente bagliore), che sui telefoni deboli spesso basta.
window.addEventListener('error', (e) => {
  if (!/Framebuffer status|Shader failed|glTexture/.test(String(e.message))) return;
  game?.loop.sleep();
  try {
    if (localStorage.getItem(PERF_KEY) !== '1') { localStorage.setItem(PERF_KEY, '1'); location.reload(); return; }
  } catch { /* niente salvataggio: si mostra l'avviso */ }
  noWebGL();
});

function boot() {
  if (!fontsReady) return;
  if (!hasWebGL()) return noWebGL();
  const { w, h } = size();
  if (w < MIN || h < MIN) return; // aspetta che la pagina abbia una misura vera
  // solo la prima scena dell'elenco si avvia da sola: ?debug=widgets apre la galleria al posto del gioco vero
  const debugWidgets = new URLSearchParams(location.search).get('debug') === 'widgets';
  const scenes = [BootScene, CampScene, RunScene, HudScene, ResultScene, ReplayScene, TreeScene, LoadScene, TitleScene, IntroScene, DevScene];
  if (debugWidgets) scenes.unshift(scenes.pop()!); // DevScene (ultima) va in testa
  game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    backgroundColor: PALETTE.inchiostro,
    // canvas a piena densità (DPR×) ridotto a schermo con zoom 1/DPR: nitido sui telefoni
    scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / DPR },
    input: { activePointers: 3 },
    // pixelArt esplicito: con zoom 1/DPR Phaser lo accenderebbe da solo (texture ingrandite a quadretti sui telefoni)
    render: { antialias: true, pixelArt: false },
    audio: { noAudio: true }, // i suoni sono di src/audio: l'audio di Phaser apriva un secondo contesto e il suo sblocco falliva senza catch ("Failed to start the audio device")
    scene: scenes,
  });
  // debug/test: accesso al gioco dalla console
  (window as unknown as { __game: Phaser.Game }).__game = game;
  // sviluppo: pannello debug (tasto \\)
  if (import.meta.env.DEV) { const g = game; void import('./ui/devPanel').then((m) => m.installDevPanel(g)); }
  oneTab(game);
  const g = game;
  game.events.once('ready', () => {
    // contesto WebGL perso (telefoni con poca memoria): fermo il ciclo, così niente scene né disegni su un contesto morto
    // ("Framebuffer Unsupported", "Link Shader failed"); quando il browser lo ridà si ricarica la pagina (il salvataggio è locale)
    g.canvas.addEventListener('webglcontextlost', () => g.loop.sleep(), false);
    g.canvas.addEventListener('webglcontextrestored', () => location.reload(), false);
    snapCanvas();
    fit(); // misura cambiata durante l'avvio
    // salvataggio online: se quello dell'account è più avanti di questo dispositivo, le scene dei menu ripartono con quello
    void cloudSync().then((changed) => {
      if (changed) for (const sc of g.scene.getScenes(true)) if (['Title', 'Camp', 'Tree'].includes(sc.scene.key)) sc.scene.restart();
    }).catch(() => undefined);
  });
}

// verticale o orizzontale: il gioco si adatta allo spazio disponibile (misure a zero = riquadro nascosto, ignorate)
function fit() {
  if (!game) return boot();
  if (!game.isBooted) return; // prima dell'avvio la scala non esiste ancora
  const { w, h } = size();
  if (w < MIN || h < MIN) return;
  if (w !== game.scale.width || h !== game.scale.height) game.scale.resize(w, h);
  snapCanvas();
}

/** Il canvas occupa esattamente i punti CSS del contenitore: niente ricampionamento che sfoca i testi. */
function snapCanvas() {
  if (!game?.canvas) return;
  const cw = host.clientWidth || window.innerWidth, ch = host.clientHeight || window.innerHeight;
  game.canvas.style.width = `${cw}px`;
  game.canvas.style.height = `${ch}px`;
  // Phaser ricalcola dove sta il canvas e quanto è scalato: senza, dopo un ridimensionamento il mouse restava tarato sulla misura
  // vecchia e i clic arrivavano spostati (Nico, 2 dicembre 2026: "il layout si deve adattare se muovo o ridimensiono la pagina")
  const sm = game.scale;
  sm.updateBounds();
  sm.displayScale.set(sm.baseSize.width / sm.canvasBounds.width, sm.baseSize.height / sm.canvasBounds.height); // come in ScaleManager.refresh, senza toccare lo stile
}
new ResizeObserver(fit).observe(host);
window.addEventListener('resize', fit);
Promise.all([loadFonts(), openImagePacks(), openIconPack()]).finally(() => phoneGate(() => {
  fontsReady = true;
  boot();
}));
