// Errori dei giocatori verso Sentry passando dal nostro dominio (Nico, 6 dicembre 2026): Brave Shields e gli adblock bloccano
// ingest.sentry.io, così gli errori di chi li usa non arrivavano. Il gioco manda qui la busta, il server la gira solo al
// progetto Sentry del gioco (stesso host e stesso progetto della DSN, niente proxy aperto). Nome neutro: "sentry" nell'indirizzo
// lo bloccano anche alcune liste.
import { SENTRY_DSN } from '../src/config/analytics.js';
import { json } from './_lib.js';

const dsn = new URL(SENTRY_DSN);
const project = dsn.pathname.replace(/\//g, '');

export async function POST(req: Request) {
  const envelope = await req.text();
  if (envelope.length > 1_000_000) return json({ error: 'size' }, 413);
  let head: { dsn?: string };
  try {
    head = JSON.parse(envelope.slice(0, envelope.indexOf('\n')));
  } catch {
    return json({ error: 'envelope' }, 400);
  }
  const d = head.dsn ? new URL(head.dsn) : null;
  if (!d || d.hostname !== dsn.hostname || d.pathname.replace(/\//g, '') !== project) return json({ error: 'dsn' }, 400);
  const r = await fetch(`https://${dsn.hostname}/api/${project}/envelope/`, {
    method: 'POST', body: envelope, headers: { 'content-type': 'application/x-sentry-envelope' },
  });
  return new Response(null, { status: r.status });
}
