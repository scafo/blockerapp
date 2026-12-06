// Acquisti con soldi veri (Nico, 20 novembre 2026: "acquisti dentro il gioco", moneta Lume, pacchetti 1,99/4,99/9,99 €).
// Letto sia dal gioco (per mostrare i prezzi) sia dal server in api/ (che è l'unico a decidere cosa costa e cosa si riceve).
// Niente import dal resto del gioco: il server lo carica da solo.

export type PackId = 'piccolo' | 'medio' | 'grande' | 'enorme' | 'comandante';
export type Bag3 = { metallo: number; benzina: number; cibo: number };
export type RushKind = 'construction' | 'research' | 'expedition';

/** Pacchetti di Lume venduti con Stripe Checkout (prezzo in centesimi di dollaro). */
// bundle: si compra una volta sola per account e porta anche risorse e un oggetto estetico (la Cassa del Comandante in vetrina)
export const LUME_PACKS: Record<PackId, { lume: number; cents: number; bonus: number; bundle?: { bag: Bag3; item: string } }> = {
  piccolo: { lume: 100, cents: 199, bonus: 0 },
  medio: { lume: 330, cents: 499, bonus: 10 }, // 300 + 10% in regalo
  grande: { lume: 875, cents: 999, bonus: 25 }, // 700 + 25% in regalo
  enorme: { lume: 2000, cents: 1999, bonus: 40 }, // 1430 + 40% in regalo
  comandante: { lume: 500, cents: 499, bonus: 0, bundle: { bag: { metallo: 2000, benzina: 2000, cibo: 2000 }, item: 'insignia' } }, // insegna tolta dal negozio (4 dicembre 2026): il database la segna ancora (credit_bundle la vuole), il gioco non la mostra
};

/** Prodotti del catalogo Stripe live (Nico, 6 dicembre 2026: "voglio vederli su Stripe"): il prezzo lo decide ancora il server
 *  (LUME_PACKS), il pagamento si aggancia al prodotto e compare sotto di lui nel catalogo. Solo con la chiave live. */
export const STRIPE_PRODUCTS: Record<PackId, string> = {
  piccolo: 'prod_VlIt7WwazQNXrc',
  medio: 'prod_VlIuzF19rsdm9s',
  grande: 'prod_VlIwr8CkXWyHsy',
  enorme: 'prod_VlIw7JddAFtQhy',
  comandante: 'prod_VlIxKICJUFUAuc',
};

/** Offerte del giorno (Mercato → Store): ognuna una volta al giorno (giorno UTC); costo 0 = regalo. Prezzi in Gemme. */
export const OFFERS: Record<string, { cost: number; bag: Bag3 }> = {
  gift: { cost: 0, bag: { metallo: 200, benzina: 200, cibo: 200 } },
  metal: { cost: 20, bag: { metallo: 1500, benzina: 0, cibo: 0 } },
  fuel: { cost: 20, bag: { metallo: 0, benzina: 1500, cibo: 0 } },
  food: { cost: 20, bag: { metallo: 0, benzina: 0, cibo: 1500 } },
  field: { cost: 35, bag: { metallo: 800, benzina: 800, cibo: 800 } },
};

export const PREMIUM = {
  currency: 'usd', // dollari: il gioco punta agli Stati Uniti (Nico, 6 dicembre 2026)
  /** Finire un timer: Gemme lungo una curva come Clash of Clans (minuti → Gemme, in mezzo in linea retta), minimo `rushMin`.
   *  Prima 1 Gemma ogni 10 minuti: saltare tutti i timer del gioco costava meno di 20 € (Nico, 4 dicembre 2026: "metti i timer
   *  più cari, copia da Call of War e Clash of Clans"). */
  rushCurve: [[1, 1], [60, 20], [1440, 260], [10080, 1000]] as [number, number][],
  rushMin: 5,
  rushMaxMinutes: 24 * 60, // il timer più lungo del gioco (stanze e ricerche fino a 24 h): oltre, il server non accetta
  /** Pacchetto di risorse: `amount` di ogni risorsa per `cost` Lume, una volta al giorno (può superare la capienza del Deposito). */
  resources: { amount: 500, cost: 40, perDay: 1 },
  /** Oggetti estetici: chiave → costo in Lume (insegna, ritratti del comandante, skin della mappa 'skin:<id>'). */
  cosmetics: {
    // insegna e ritratti tolti (Nico, 4 dicembre 2026: "non so a cosa servono"; idea in memoria)
    'skin:terminal': 400, // le altre skin tolte dal mercato (Nico, 1 dicembre 2026)
  } as Record<string, number>,
};

export const rushLume = (minutes: number) => {
  const m = Math.min(Math.max(1, minutes), PREMIUM.rushMaxMinutes), C = PREMIUM.rushCurve;
  let k = 1;
  while (k < C.length - 1 && m > C[k][0]) k++;
  const [m0, g0] = C[k - 1], [m1, g1] = C[k];
  return Math.max(PREMIUM.rushMin, Math.ceil(g0 + ((g1 - g0) * (m - m0)) / (m1 - m0)));
};

/** Cosa il server consegna dopo una spesa in Lume (il gioco lo applica al profilo e poi lo segna come ritirato). */
export type Grant =
  | { kind: 'rush'; what: RushKind; minutes?: number } // minuti pagati (le consegne vecchie non li hanno: finivano tutto)
  | { kind: 'resources'; amount: number }
  | { kind: 'bag'; bag: Bag3 } // offerte del giorno e Cassa del Comandante
  | { kind: 'cosmetic'; item: string };
