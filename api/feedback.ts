// Feedback dal tasto in home: un testo libero, salvato nella tabella feedback. Chi ha fatto l'accesso viene segnato con
// la sua email, gli altri restano anonimi.
import { body, db, json, userFrom } from './_lib';

export async function POST(req: Request) {
  const text = (await body(req))?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) return json({ error: 'text' }, 400);
  const user = await userFrom(req).catch(() => null);
  const { error } = await db().from('feedback').insert({ text: text.trim(), user_id: user?.id ?? null, email: user?.email ?? null });
  return error ? json({ error: 'db' }, 500) : json({ ok: true });
}
