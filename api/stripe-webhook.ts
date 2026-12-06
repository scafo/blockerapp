// Stripe chiama qui quando un pagamento è concluso. Unico punto che accredita Lume: firma verificata, importo controllato
// contro il catalogo, accredito una volta sola per sessione (credit_lume in supabase/schema.sql). I rimborsi tolgono le Gemme.
import type Stripe from 'stripe';
import { LUME_PACKS, PREMIUM, type PackId } from '../src/config/premium.js';
import { db, json, stripe } from './_lib.js';

export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return json({ error: 'signature' }, 400);
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(await req.text(), sig, secret);
  } catch {
    return json({ error: 'signature' }, 400);
  }
  if (event.type === 'charge.refunded') return refund(event.data.object as Stripe.Charge);
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return json({ ok: true });
  const s = event.data.object as Stripe.Checkout.Session;
  if (s.payment_status !== 'paid') return json({ ok: true }); // pagamenti differiti: arriva async_payment_succeeded
  const user = s.metadata?.user_id, pack = s.metadata?.pack;
  // l'account Stripe serve anche altre app: le loro sessioni non hanno i dati del gioco e si ignorano con 200 (con un 400 Stripe
  // riproverebbe per giorni e poi spegnerebbe il webhook)
  if (!user || !pack || !Object.hasOwn(LUME_PACKS, pack)) return json({ ok: true, ignored: true });
  const P = LUME_PACKS[pack as PackId];
  if (s.amount_total !== P.cents || s.currency !== PREMIUM.currency) return json({ error: 'amount' }, 400);
  const base = { p_session: s.id, p_user: user, p_pack: pack, p_lume: P.lume, p_amount: s.amount_total, p_currency: s.currency };
  // la Cassa porta anche risorse e un oggetto estetico, nella stessa transazione dell'accredito
  const { error } = P.bundle
    ? await db().rpc('credit_bundle', { ...base, p_bag: P.bundle.bag, p_item: P.bundle.item })
    : await db().rpc('credit_lume', base);
  // errore del database = 500: Stripe riprova da solo più tardi
  if (error) return json({ error: 'db' }, 500);
  return json({ ok: true });
}

/** Rimborso: trova la sessione di Checkout del pagamento e toglie le Gemme rimborsate (refund_lume in supabase/schema.sql). */
async function refund(ch: Stripe.Charge) {
  const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
  if (!pi) return json({ ok: true });
  const { data } = await stripe().checkout.sessions.list({ payment_intent: pi, limit: 1 });
  if (!data[0]) return json({ ok: true }); // pagamento che non viene dal negozio del gioco
  const { error } = await db().rpc('refund_lume', { p_session: data[0].id, p_refunded: ch.amount_refunded });
  return error ? json({ error: 'db' }, 500) : json({ ok: true });
}
