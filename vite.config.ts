import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { FIRST, LAZY } from './src/ui/imageGroups';

/** Solo in sviluppo: serve le funzioni di api/ come farebbe Vercel (chiavi da .env.local, mai nel pacchetto del gioco). */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, server.config.root, ''));
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([a-z-]+)(?:\?|$)/);
        if (!m) return next();
        if (!existsSync(`${server.config.root}/api/${m[1]}.ts`)) { res.statusCode = 404; return res.end(); }
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') { res.statusCode = 405; return res.end(); }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const r: Response = await handler(new Request(`http://localhost${req.url}`, {
            method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
          }));
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await r.arrayBuffer()));
        } catch (e) {
          console.error('[api]', e);
          res.statusCode = 500;
          res.end('{"error":"server"}');
        }
      });
    },
  };
}

/** File di una cartella (senza sottocartelle) con questa estensione, percorso completo. */
const files = (dir: string, ext: string) => readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));

/** Foto del gioco come in src/ui/images.ts: le jpg di img/ e img/<cartella>/, le png di img/res/. */
const images = () => [
  ...files('src/assets/img', '.jpg'),
  ...readdirSync('src/assets/img', { withFileTypes: true }).filter((d) => d.isDirectory())
    .flatMap((d) => files(join('src/assets/img', d.name), d.name === 'res' ? '.png' : '.jpg')),
];
const key = (f: string) => basename(f, extname(f));

/** Pacchi (src/ui/packs.ts): foto della prima schermata, foto pesanti che i telefoni chiedono a parte, resto delle foto, suoni, icone. */
const PACKS: Record<string, () => string[]> = {
  'img-first': () => images().filter((f) => FIRST.test(key(f))),
  'img-lazy': () => images().filter((f) => !FIRST.test(key(f)) && LAZY.test(key(f))),
  'img-rest': () => images().filter((f) => !FIRST.test(key(f)) && !LAZY.test(key(f))),
  sfx: () => files('src/assets/sfx', '.mp3'),
  // solo quelle sopra il limite di Vite (4 KB): le altre sono già scritte dentro il codice
  // i font di src/main.ts (loadFonts)
  fonts: () => [
    ...['barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal', 'barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal',
      'oswald/files/oswald-latin-600-normal', 'share-tech-mono/files/share-tech-mono-latin-400-normal',
      'cormorant-garamond/files/cormorant-garamond-latin-600-normal', 'ibm-plex-mono/files/ibm-plex-mono-latin-500-normal',
      'vt323/files/vt323-latin-400-normal', 'chakra-petch/files/chakra-petch-latin-500-normal', 'chakra-petch/files/chakra-petch-latin-600-normal',
      'chakra-petch/files/chakra-petch-latin-400-normal', 'chakra-petch/files/chakra-petch-latin-400-italic', 'chakra-petch/files/chakra-petch-latin-700-normal',
    ].map((f) => `node_modules/@fontsource/${f}.woff2`),
    'src/assets/fonts/DejaVuSansMono.ttf',
  ],
  icons: () => files('src/assets/icons', '.png').filter((f) => statSync(f).size >= 4096),
};

/**
 * Unisce i file di ogni pacco in un file solo, con l'indice nome → [inizio, lunghezza, estensione] (Nico, 10 dicembre 2026:
 * meno richieste a Vercel). Modulo `virtual:pack/<nome>`; in sviluppo vale null e il gioco usa i file singoli.
 */
function packs(): Plugin {
  let build = false;
  return {
    name: 'packs',
    configResolved(c) { build = c.command === 'build'; },
    resolveId(id) { return id.startsWith('virtual:pack/') ? `\0${id}` : undefined; },
    load(id) {
      if (!id.startsWith('\0virtual:pack/')) return;
      const name = id.slice('\0virtual:pack/'.length);
      if (!PACKS[name]) throw new Error(`pack sconosciuto: ${name}`);
      if (!build) return 'export default null;';
      const index: Record<string, [number, number, string]> = {};
      const parts: Buffer[] = [];
      let at = 0;
      for (const f of PACKS[name]()) {
        if (index[key(f)]) throw new Error(`pack ${name}: due file ${key(f)}`);
        const b = readFileSync(f);
        index[key(f)] = [at, b.length, extname(f).slice(1)];
        parts.push(b);
        at += b.length;
      }
      const ref = this.emitFile({ type: 'asset', name: `${name}.pack`, source: Buffer.concat(parts) });
      return `export default { url: import.meta.ROLLUP_FILE_URL_${ref}, index: ${JSON.stringify(index)} };`;
    },
  };
}

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [devApi(), packs()],
});
