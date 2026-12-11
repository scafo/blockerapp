// Feedback dal tasto in home: un testo libero, salvato nella tabella feedback. Chi ha fatto l'accesso viene segnato con
// la sua email, gli altri restano anonimi. Limite per indirizzo e in tutto, così un bot non riempie il database.
import { createHash } from 'node:crypto';
import { body, db, json, userFrom } from './_lib.js';

const PER_IP_HOUR = 5, ALL_HOUR = 300;

export async function POST(req: Request) {
  const text = (await body(req))?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) return json({ error: 'text' }, 400);
  // indirizzo salvato solo come impronta (niente IP in chiaro)
  const ip = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'; // Cloudflare o Vercel
  const ipHash = createHash('sha256').update(`archeon-feedback:${ip}`).digest('hex').slice(0, 32);
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const [mine, all] = await Promise.all([
    db().from('feedback').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', hourAgo),
    db().from('feedback').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo),
  ]);
  if (mine.error || all.error) return json({ error: 'db' }, 500);
  if ((mine.count ?? 0) >= PER_IP_HOUR || (all.count ?? 0) >= ALL_HOUR) return json({ error: 'limit' }, 429);
  const user = await userFrom(req).catch(() => null);
  const { error } = await db().from('feedback').insert({ text: text.trim(), user_id: user?.id ?? null, email: user?.email ?? null, ip_hash: ipHash });
  return error ? json({ error: 'db' }, 500) : json({ ok: true });
}
