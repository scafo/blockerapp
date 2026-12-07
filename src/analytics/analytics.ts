// Wrapper GameAnalytics: un solo punto da cui passano gli eventi. Non deve MAI far crashare il gioco.
// D1/D7 e durata delle sessioni li calcola GameAnalytics dalle sessioni; qui mandiamo gli eventi di gioco
// per le metriche del test (run per sessione, rivincite dopo sconfitta, ritiro spedizioni...).
import type GameAnalyticsClass from 'gameanalytics';
import { gameanalytics } from 'gameanalytics';
import { GA_BUILD, GA_KEYS, POSTHOG, SENTRY_DSN } from '../config/analytics';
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
type PH = { capture: (e: string, p?: Record<string, unknown>) => void };
let ph: PH | null = null;
const phQueue: [string, Record<string, unknown>][] = [];
// eventi troppo fitti (uno per pedina schierata, uno per comando): resterebbero sotto il limite gratuito solo con pochi giocatori
const PH_SKIP = new Set(['pedina', 'controlli']);
const phCapture = (e: string, p: Record<string, unknown>) => {
  if (ph) safe(() => ph!.capture(e, p));
  else if (phQueue.length < 200) phQueue.push([e, p]);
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
    ph = posthog;
    for (const [e, p] of phQueue.splice(0)) safe(() => posthog.capture(e, p));
  })).catch(() => {});
};

// errori del gioco su Sentry: caricato dopo, solo online (le prove in locale non contano)
const sentryInit = () => {
  if (import.meta.env.DEV || !SENTRY_DSN || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  void import('@sentry/browser').then((Sentry) => safe(() => {
    Sentry.init({
      dsn: SENTRY_DSN, release: GA_BUILD, tunnel: '/api/diag', // dal nostro dominio: gli adblock bloccano sentry.io
      // errori nati solo in codice iniettato da estensioni (frame "<anonymous>", es. anti-fingerprint che avvolge getParameter di WebGL)
      beforeSend: (ev) => {
        const fr = ev.exception?.values?.flatMap((v) => v.stacktrace?.frames ?? []) ?? [];
        return fr.length && fr.every((f) => !f.filename || f.filename === '<anonymous>') ? null : ev;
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
