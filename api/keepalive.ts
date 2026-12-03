// Tiene sveglio Supabase (Nico, 3 dicembre 2026): sul piano gratuito un progetto senza attività per una settimana va in pausa e il
// login e le Gemme smettono di funzionare. Vercel Cron la chiama una volta al giorno (vercel.json) e fa una lettura minima.
import { db, json } from './_lib.js';

export async function GET(req: Request) {
  // con CRON_SECRET impostato su Vercel solo il cron può chiamarla (Vercel lo manda come Bearer)
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'auth' }, 401);
  const { error } = await db().from('wallets').select('user_id', { head: true, count: 'exact' }).limit(1);
  return error ? json({ error: 'db' }, 500) : json({ ok: true });
}
