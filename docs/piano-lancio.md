# Launch plan: online this week

Draft written on 28 November 2026 for Nico's goal: "this week I want the game online, working multiplayer, things to buy
with Stripe links, and gems in the game".

## Where we start

Much of the plumbing already exists in the repo. It has never been switched on in production.

| Piece | State today | Where |
|---|---|---|
| Hosting | `vercel.json` builds `dist` with `npm run build`. No public domain yet. | `vercel.json` |
| Accounts | Email sign-in with a 6-digit code (Supabase Auth). | `src/online/premium.ts` |
| Gem wallet | Server keeps the balance; the game only shows it. Purchases and spends go through the server. | `api/wallet.ts`, `api/spend.ts`, `supabase/schema.sql` |
| Stripe | Checkout Session per gem pack (1,99 / 4,99 / 9,99 €), webhook credits the wallet. | `api/checkout.ts`, `api/stripe-webhook.ts` |
| Multiplayer | Lockstep engine (the lockstep check prints IDENTICAL). Rooms with a code on Supabase Realtime; without keys it falls back to two tabs of one browser. | `src/net/lockstep.ts`, `src/net/transport.ts` |
| Market | New STORE tab (draft): featured bundle, daily offers, gem packs, cosmetics. Only the gem packs can be real; the rest shows "Draft: not on sale yet". | `CampScene.fillStore`, `src/data/store.json` |

**Stripe links.** We already use Stripe Checkout Sessions created by our server, not Payment Links made by hand in the
dashboard. A Session knows which player pays, so the webhook can credit the right wallet. A Payment Link would need the
player id passed in by hand (`client_reference_id`) and is easier to break. Keep Sessions. Payment Links are only worth
it for one-off offers outside the game, such as a Discord post.

## Things only Nico can do (start today, they take days)

1. **Stripe account activation:** identity, bank account and business details. Live payments stay off until Stripe
   approves them, which can take one to three days.
2. **Stripe Tax:** turn it on for EU VAT on digital goods. Prices then include VAT.
3. **Supabase project:** create it, then run `supabase/schema.sql` in the SQL editor.
4. **Domain:** buy one, or use the free `*.vercel.app` address for the first week.
5. **Legal pages:** terms of sale and privacy (`docs/privacy.html` exists). Add the 14-day withdrawal waiver for digital
   goods; the Checkout text already asks for it.

Keys go into Vercel → Settings → Environment Variables. The list is in `.env.example`.

## Day by day

**Sunday 29 November: deploy what we have**
- Create the Vercel project from the GitHub repo and set every key from `.env.example`.
- First public build. Check the title, campaign, Base, Arsenal and Market in Chrome, Safari and Firefox.
- Stripe in **test mode**: buy a pack with the test card, see the gems arrive, spend gems on a timer.

**Monday 30 November: multiplayer between two computers**
- Switch on Supabase Realtime and play a full match on two different machines and networks.
- Handle a player who leaves: the room shows it, and the match ends or that empire goes to the AI.
- Handle lag: show "waiting for opponent" when a turn is late, instead of freezing.
- Test the free-plan limits of Realtime (connections and messages per month) with 4 players in one room.

**Tuesday 1 December: gems everywhere they belong**
- The server sells the four packs in `store.json` (add the 2,000-gem pack to `LUME_PACKS`, or drop it).
- Featured bundle and daily offers become real: a new server grant for each, checked once per day per player in
  `api/spend.ts`, like the daily resource pack today.
- Daily gift (free once a day) handled the same way.
- Gem balance in the top bar (`NavBar.setLume`) visible on every page once signed in.

**Wednesday 2 December: cosmetics and the first-purchase path**
- The first cosmetics, with real effects: insignia next to the name, commander portraits.
- A "first purchase" offer shown once after the first campaign win, as other games do.
- Receipt and "gems received" screen when the player comes back from Stripe.

**Thursday 3 December: hardening**
- Error tracking and simple analytics: page views, first mission finished, purchases.
- Save sync: the profile today lives in the browser. Decide whether signed-in players get a cloud save now or later.
- Rate limits on `api/spend.ts` and `api/checkout.ts`.
- Playtest the campaign from a clean profile, as a new player would.

**Friday 4 December: go live**
- Switch Stripe to **live** keys. Make one real purchase with Nico's card and refund it.
- Release notes, a short trailer from the unit videos, and a post where the first players are (Discord, Reddit, itch.io).

**Weekend: watch and fix**
- Read the errors and the purchase funnel. Fix what breaks. Balance the first missions from real players.

## Risks

- **Stripe approval** is the only step we cannot speed up. Without it the game can go online, but the store stays in
  test mode.
- **Game portals** (Poki, CrazyGames) do not allow outside payments. If we publish there, the store must be hidden
  there.
- **Mobile apps** cannot sell gems through Stripe (Apple and Google rules). The store is already off in the native app
  (`premiumOn` is false on Capacitor).
- **Multiplayer cheating:** lockstep keeps every client honest about the simulation, but a modified client can still
  see the whole map. That is acceptable for launch.
