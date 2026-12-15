// Wrapper GameAnalytics: un solo punto da cui passano gli eventi. Non deve MAI far crashare il gioco.
// D1/D7 e durata delle sessioni li calcola GameAnalytics dalle sessioni; qui mandiamo gli eventi di gioco
// per le metriche del test (run per sessione, rivincite dopo sconfitta, ritiro spedizioni...).
import type GameAnalyticsClass from 'gameanalytics';
import { gameanalytics } from 'gameanalytics';
import { GA_BUILD, GA_KEYS, POSTHOG, SENTRY_DSN } from '../config/analytics';
import { API_BASE, isPortal } from '../platform';
import type { Bag } from '../game/resources';

// a runtime la classe sta in `gameanalytics.GameAnalytics` (il default è l'API a comandi): le typings non lo dicono
const GA = (gameanalytics as unknown as { GameAnalytics: typeof GameAnalyticsClass }).GameAnalytics;
const enabled = !!(GA_KEYS.gameKey && GA_KEYS.secretKey);
let runsThisSession = 0;

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* analytics mai bloccante */
  }
};

// eventi in console tolti (Nico, 27 novembre 2026): una riga per ogni pedina schierata, migliaia a partita
const debug = (..._a: unknown[]) => {};

/** GameAnalytics vuole id a parti separate da ":" con caratteri semplici. */
const part = (s: string) => s.replace(/[^A-Za-z0-9_.()!?-]/g, '_').slice(0, 64);

// PostHog: visite, provenienza (referrer, utm) e gli stessi eventi di gioco. Caricato a parte per non pesare sull'avvio.
type PH = { capture: (e: string, p?: Record<string, unknown>, o?: { transport?: 'sendBeacon' }) => void; register: (p: Record<string, unknown>) => void };
let ph: PH | null = null;
const phQueue: [string, Record<string, unknown>][] = [];
// modo e missione della partita in corso (Nico, 7 dicembre 2026: "dati più specifici"): vanno su ogni evento, così inizio, fine,
// ordini e abbandoni si dividono per missione
let ctx: Record<string, unknown> = {};
// ?internal=1 segna questo browser come nostro (prove di Nico e del dev), ?internal=0 lo toglie: la dashboard lo esclude
const internal = (() => {
  try {
    const q = new URLSearchParams(location.search).get('internal');
    if (q === '1') localStorage.setItem('aa-internal', '1');
    if (q === '0') localStorage.removeItem('aa-internal');
    return localStorage.getItem('aa-internal') === '1';
  } catch { return false; }
})();
// eventi troppo fitti (uno per pedina schierata, uno per comando): resterebbero sotto il limite gratuito solo con pochi giocatori
const PH_SKIP = new Set(['pedina', 'controlli']);
const phCapture = (e: string, p: Record<string, unknown>) => {
  const q = { ...ctx, ...p };
  if (ph) safe(() => ph!.capture(e, q));
  else if (phQueue.length < 200) phQueue.push([e, q]);
};
const phInit = () => {
  if (import.meta.env.DEV || !POSTHOG.token || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return; // le prove in locale non contano
  void import('posthog-js').then(({ default: posthog }) => safe(() => {
    posthog.init(POSTHOG.token, {
      api_host: POSTHOG.host,
      person_profiles: 'identified_only',
      autocapture: false, // il gioco è un canvas: i clic sulla pagina non dicono niente, contano gli eventi qui sotto
      capture_pageview: true,
      capture_pageleave: true,
      disable_session_recording: true, // registrare il canvas WebGL rallenta il gioco
    });
    ph = posthog as unknown as PH;
    if (internal) posthog.register({ internal: true });
    for (const [e, p] of phQueue.splice(0)) safe(() => posthog.capture(e, p));
  })).catch(() => {});
};

// errori del gioco su Sentry: caricato dopo, solo online (le prove in locale non contano)
const sentryInit = () => {
  if (import.meta.env.DEV || !SENTRY_DSN || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  void import('@sentry/browser').then((Sentry) => safe(() => {
    Sentry.init({
      dsn: SENTRY_DSN, release: GA_BUILD, tunnel: isPortal ? undefined : `${API_BASE}/api/diag`, // dal nostro dominio: gli adblock bloccano sentry.io (sul portale il nostro /api non c'è)
      // errori nati solo in codice iniettato da estensioni (frame "<anonymous>", es. anti-fingerprint che avvolge getParameter di WebGL)
      // o dal browser dentro la pagina (frame sull'indirizzo della pagina, che non ha script suoi: Chrome su iPad, Sentry 9 dicembre 2026)
      beforeSend: (ev) => {
        const fr = ev.exception?.values?.flatMap((v) => v.stacktrace?.frames ?? []) ?? [];
        return fr.length && fr.every((f) => !f.filename || f.filename === '<anonymous>' || !f.filename.includes('/assets/')) ? null : ev;
      },
    });
  })).catch(() => {});
};

export const analytics = {
  init() {
    phInit();
    sentryInit();
    if (!enabled) return debug('spento: aggiungi le chiavi in src/config/analytics.ts');
    safe(() => {
      GA.configureBuild(GA_BUILD);
      GA.configureAvailableResourceCurrencies(['metallo', 'benzina', 'cibo']);
      GA.configureAvailableResourceItemTypes(['run', 'edificio', 'spedizione']);
      GA.initialize(GA_KEYS.gameKey, GA_KEYS.secretKey);
      // app in background / di nuovo in primo piano: chiude e riapre la sessione
      document.addEventListener('visibilitychange', () => safe(() => (document.hidden ? GA.onStop() : GA.onResume())));
    });
  },

  design(id: string[], value?: number) {
    const eventId = id.map(part).join(':');
    debug(eventId, value ?? '');
    if (!PH_SKIP.has(id[0])) phCapture(id.slice(0, 2).join(' '), { id: eventId, ...(id[2] !== undefined ? { what: id.slice(2).join(':') } : {}), ...(value !== undefined ? { value } : {}) });
    if (enabled) safe(() => (value === undefined ? GA.addDesignEvent(eventId) : GA.addDesignEvent(eventId, value)));
  },

  /** Modo e missione della partita (training, sandbox, multi), o null tornando ai menu. */
  setMode(mode: string | null, mission?: string) {
    ctx = mode ? { mode, ...(mission ? { mission } : {}) } : {};
  },

  /** Tappa del primo minuto (imbuto in PostHog): home, caricamento, mappa, primo ordine, prima provincia... */
  funnel(step: string, value?: number) {
    this.design(['funnel', step], value);
  },

  /** Pagina chiusa a metà partita: parte subito anche se la scheda muore (sendBeacon). */
  quit(p: Record<string, unknown>) {
    if (ph) safe(() => ph!.capture('run abbandona', { ...ctx, ...p }, { transport: 'sendBeacon' }));
  },

  runStart(tutorial: boolean, seed: string) {
    runsThisSession++;
    this.design(['run', 'start', tutorial ? 'tutorial' : 'normale']);
    this.design(['sessione', 'run_n'], runsThisSession); // run per sessione = massimo di questo valore
    if (enabled) safe(() => GA.addProgressionEvent(gameanalytics.EGAProgressionStatus.Start, 'run', part(seed)));
    debug('progressione start', seed);
  },

  runEnd(outcome: string, reason: string | undefined, maxTiles: number, timeMs: number, seed: string) {
    this.design(['run', 'fine', outcome, reason ?? '-'], Math.round(timeMs / 1000));
    this.design(['run', 'territorio_max'], maxTiles);
    const status = outcome === 'victory' || outcome === 'retreat'
      ? gameanalytics.EGAProgressionStatus.Complete : gameanalytics.EGAProgressionStatus.Fail;
    if (enabled) safe(() => GA.addProgressionEvent(status, 'run', part(seed), undefined, maxTiles));
  },

  /** Grado del comandante salito (meccaniche nuove, onda 5): tier = indice in merit.tiers. */
  rank(tier: number) {
    this.design(['progressione', 'grado'], tier);
  },

  /** Ordine del giorno completato o cambiato (meccaniche nuove). */
  dailyOrder(id: string, done: boolean) {
    this.design(['giornaliero', id, done ? 'fatto' : 'cambiato']);
  },

  /** Si torna dopo un'assenza: quante ore sono passate (rapporto del mattino, meccaniche nuove). */
  returnAfter(hours: number) {
    this.design(['rientro', 'ore'], Math.round(hours));
  },

  /** Bottino portato a casa (Source) o speso nell'accampamento (Sink). */
  resources(flow: 'source' | 'sink', bag: Bag, itemType: 'run' | 'edificio' | 'spedizione' | 'ricerca', itemId: string) {
    for (const [r, v] of Object.entries(bag)) {
      if (!v) continue;
      debug('risorsa', flow, r, v, itemType, itemId);
      if (!enabled) continue;
      const f = flow === 'source' ? gameanalytics.EGAResourceFlowType.Source : gameanalytics.EGAResourceFlowType.Sink;
      safe(() => GA.addResourceEvent(f, r, v, itemType, part(itemId)));
    }
  },
};
