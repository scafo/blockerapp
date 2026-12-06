// Chiavi GameAnalytics (gratuito): gameanalytics.com → nuovo gioco (piattaforma Android e/o Web)
// → Settings → Keys. Sono chiavi "client": finiscono comunque dentro l'app, possono stare nel repo.
// Vuote = analytics spento (il gioco funziona uguale; in sviluppo gli eventi finiscono in console).
export const GA_KEYS = {
  gameKey: '',
  secretKey: '',
};

export const GA_BUILD = '0.6.0';

// PostHog (Nico, 6 dicembre 2026: "per sapere da dove arrivano e cosa fanno"; account US, mercato americano; organizzazione
// Archeon a parte, progetto 794428). Il token è
// pubblico per natura (solo scrittura, PostHog lo dice "safe to use in public apps"). Spento in sviluppo.
export const POSTHOG = {
  token: 'phc_ozaePkjj7SUeG4ifRrwPa4dzn7hVRNGa3YqtvfAHvqLS',
  host: 'https://us.i.posthog.com',
};

// Sentry (errori dei giocatori, Nico 6 dicembre 2026): la DSN è pubblica per natura (dice solo dove mandare gli errori).
// Progetto archeon-web, regione UE. Spento in sviluppo.
export const SENTRY_DSN = 'https://20785491c4a5ccd95ffee2e093c50eea@o4512543237996544.ingest.de.sentry.io/4512555582881872';
