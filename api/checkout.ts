// Apre una pagina di pagamento Stripe per un pacchetto di Lume. Prezzo e quantità li decide il server (LUME_PACKS).
import { LUME_PACKS, PREMIUM, STRIPE_PRODUCTS, type PackId } from '../src/config/premium.js';
import { body, db, json, siteUrl, stripe, userFrom } from './_lib.js';

export async function POST(req: Request) {
  const user = await userFrom(req);
  if (!user) return json({ error: 'login' }, 401);
  const pack = (await body(req))?.pack;
  if (typeof pack !== 'string' || !Object.hasOwn(LUME_PACKS, pack)) return json({ error: 'pack' }, 400);
  const P = LUME_PACKS[pack as PackId];
  // la Cassa del Comandante una volta sola per account
  if (P.bundle) {
    const { count, error } = await db().from('purchases').select('session_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('pack', pack);
    if (error) return json({ error: 'db' }, 500);
    if ((count ?? 0) > 0) return json({ error: 'owned' }, 409);
  }
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      quantity: 1,
      // chiave live: il prodotto del catalogo Stripe; in prova (sandbox) quei prodotti non esistono e si crea al volo
      price_data: /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? '')
        ? { currency: PREMIUM.currency, unit_amount: P.cents, product: STRIPE_PRODUCTS[pack as PackId] }
        : { currency: PREMIUM.currency, unit_amount: P.cents, product_data: { name: P.bundle ? "Commander's Crate: resources, Supporter badge" : `${P.lume} Gems` } },
    }],
    client_reference_id: user.id,
    customer_email: user.email,
    metadata: { user_id: user.id, pack },
    payment_intent_data: { metadata: { user_id: user.id, pack } },
    custom_text: {
      // in inglese: il gioco punta agli Stati Uniti (Nico, 6 dicembre 2026)
      submit: { message: 'Items are delivered instantly. By paying you request immediate delivery and waive the 14-day withdrawal right.' },
    },
    success_url: `${siteUrl(req)}/?lume=ok`,
    cancel_url: `${siteUrl(req)}/?lume=annullato`,
  });
  return json({ url: session.url });
}
