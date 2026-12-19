// Tutti i numeri di bilanciamento vivono qui. Mai hardcoded altrove.
import type { MapId } from '../map/region';

export const BALANCE = {
  map: {
    cols: 960, // griglia fine (invisibile): pedine, navi, nebbia; le forme vengono dalla mappa vera (scripts/build-map.ts)
    rows: 612, // Mercatore: righe in più perché la carta resti proporzionata (larghezza / altezza ≈ 1,81)
    latMax: 78, // oltre, il Mercatore allunga all'infinito
    latMin: -58, // niente Antartide
    lonMin: -180, lonMax: 180, // riquadro di longitudini (le carte della sandbox ne usano uno più piccolo: src/map/region.ts)
    hexSize: 5 / 3, // raggio esagono in pixel-mondo (griglia fitta: stessa mappa in pixel, più province)
    ruinsCount: 4860,
    minStartRegion: 14400, // caselle minime della regione di partenza (ci stanno 4 fazioni)
  },
  tick: {
    ms: 500,
    troopsPerTile: 0.045, // troops += caselle (pesate dal terreno) * troopsPerTile: crescita lineare, senza tetto, più lenta
  },
  // Insediamenti: le rovine possedute contano come caselle in più per la crescita e si difendono meglio.
  settlements: {
    growthTiles: 3,
  },
  // Soldati contro lavoratori: la quota di lavoratori non diventa truppa ma riempie lo zaino di risorse.
  // Parte da 0: senza toccare la leva le truppe crescono esattamente come la formula originale.
  workers: {
    steps: [0, 0.25, 0.5, 0.75],
    default: 0,
    lootPerWorker: 0.015, // risorse per ogni "truppa" mandata a lavorare
    mix: { metallo: 0.6, benzina: 0.2, cibo: 0.2 },
  },
  // Forza d'attacco: quota delle truppe che un'avanzata può spendere (il resto resta a difendere).
  attack: {
    ratios: [0.25, 0.5, 1],
    default: 0.5,
  },
  start: {
    troops: 180, // si parte con la provincia della partenza e truppe per due o tre conquiste subito
    minGrowth: 0.85, // partenza (tua e degli imperi) in pianura o colline...
    minNearGrowth: 0.75, // ...con le province vicine che crescono bene in media
  },
  defense: {
    terra: 6, // una provincia (~11 caselle) costa la somma delle sue caselle (× terreno)
    rovine: 12,
    variance: 0.3, // ± percentuale casuale per casella
  },
  // Caselle possedute: difesa = base * mult + min(truppe/caselle * garrison, garrisonMax)
  owned: {
    defenseMult: 1,
    garrison: 0.5,
    garrisonMax: 8, // niente fortezze imbattibili accumulando truppe
    settlementDefense: 6, // gli insediamenti (rovine possedute) si difendono meglio
  },
  ai: {
    count: 3,
    sandboxCount: 45, // sandbox (e multiplayer): 5 imperi fortissimi + 40 forti, il resto milizie (Nico, 26 novembre 2026)
    // forza, ritmo, tregua e offensive delle IA dipendono dal fronte (vedi `fronts`)
    attacksPerAct: 8, // province per azione: gli imperi si allargano di continuo (Nico)
    reserve: 1.1, // attacca solo se truppe > difesa * reserve (più basso = IA più aggressive)
    playerBias: 0.8, // le province del giocatore "sembrano" più deboli: le IA puntano di più su di te
    minDistanceBetween: 23, // passi esagonali tra fazioni IA
    releaseLootShare: 1, // bottino che passa a chi la elimina: tutto (Nico, 28 novembre 2026: "conquisti una nazione, ti prendi le sue risorse")
    workers: 0.15, // anche le IA mandano gente a lavorare: più bottino da rubare
    compact: { surround: 1.5, reach: 40 }, // forma del territorio: preferisce chiudere i buchi e restare vicino alla capitale
    neutralCostMult: 0.2, // gli imperi pagano poco la terra libera: la carta si riempie in pochi minuti (alla OpenFront, Nico)
  },
  // Pedine: costano truppe del pool, si muovono casella per casella e conquistano dove passano.
  units: {
    fanteria: { cost: 60, hp: 60, attack: 6, range: 1, moveMs: 429, captureCost: 0.4, res: 'cibo', resCost: 6 },
    // benzina dei reparti più bassa (Nico, 26 novembre 2026: è rara): ricognitori 5 → 4, corazzati 10 → 7, cannoniera 9 → 6
    ricognitori: { cost: 45, hp: 35, attack: 7, range: 1, moveMs: 214, captureCost: 0.5, res: 'benzina', resCost: 4 },
    artiglieria: { cost: 70, hp: 30, attack: 7, range: 4, moveMs: 720, captureCost: 0.8, res: 'metallo', resCost: 8 }, // attacco 9 → 7 (Nico, 29 novembre 2026: "veramente forte")
    // secondo gruppo dell'Arsenale
    corazzati: { cost: 90, hp: 110, attack: 9, range: 1, moveMs: 319, captureCost: 0.25, res: 'benzina', resCost: 7 }, // travolgono fanteria e ricognitori
    genio: { cost: 50, hp: 50, attack: 4, range: 1, moveMs: 498, captureCost: 0.3, res: 'metallo', resCost: 5 }, // fortifica le caselle attorno, ferma i corazzati
    cannoniera: { cost: 85, hp: 70, attack: 8, range: 4, moveMs: 250, captureCost: 0, res: 'benzina', resCost: 6 }, // nave: copre le coste
    // unità uniche delle civiltà (arsenale liv. 6)
    legionari: { cost: 80, hp: 90, attack: 7, range: 1, moveMs: 468, captureCost: 0.35, res: 'cibo', resCost: 8 }, // Imperium
    guardia: { cost: 55, hp: 75, attack: 6, range: 1, moveMs: 429, captureCost: 0.3, res: 'cibo', resCost: 6 }, // Republica
    prototipo: { cost: 75, hp: 28, attack: 11, range: 6, moveMs: 718, captureCost: 0.8, res: 'metallo', resCost: 10 }, // Aristocrazia
    infiltrati: { cost: 40, hp: 32, attack: 7, range: 1, moveMs: 190, captureCost: 0.2, res: 'benzina', resCost: 4 }, // Cabal
    // passo più calmo per tutte le pedine (Nico, 25 novembre 2026: "camminano troppo veloce"): si moltiplica a `moveMs`.
    // 27 novembre: un altro 25% più lente (1,5 → 2: velocità × 0,75)
    paceMult: 2,
    seaMove: 1.4, // in mare le pedine vanno più piano che a terra (Nico, 27 novembre: "un po' più lente in mare"; prima 0,6)
    embarkMult: 8, // imbarco: il primo passo dalla costa al mare dura tanto così (circa 7 secondi per la fanteria)
    // velocità per terreno dei mezzi (Nico: "corazzati veloci in pianura"): si moltiplica a `terrain.move`
    armorMove: { pianura: 0.75, colline: 1.15, montagne: 1.5, deserto: 0.9 } as Record<Terrain, number>,
    fortifyDefense: 8, // genio: difesa in più sulle sue caselle e su quelle accanto
    supportRange: 4, // cannoniera: caselle di costa coperte dal fuoco
    supportCostMult: 0.7, // costo per prendere una casella coperta dalla cannoniera
    strong: 2.2, // moltiplicatore danno contro l'unità che batti (più netto: un esercito misto conviene, Nico)
    weak: 0.5, // moltiplicatore danno contro l'unità che ti batte
    cooldownMs: 6000, // ricarica della carta (tempo di gioco)
    maxPerFaction: 12, // pedine per fazione IA (Nico: nemici più forti, tutti schierano truppe)
    // imperi grandi (Nico: "1,6 milioni di truppe e 7 pedine"): una pedina in più ogni aiProvPerUnit province, fino ad aiUnitsMax;
    // al tetto rinforzano le loro pedine (divisioni fino a divisionMax reparti)
    aiProvPerUnit: 25, aiUnitsMax: 150,
    healPerTick: 1, // hp recuperati sul proprio territorio, fuori combattimento
    // captureCost: hp persi conquistando = difesa della casella * captureCost
    // res/resCost: come in Call of War ogni reparto costa truppe + una risorsa fissa dallo zaino (solo il giocatore)
  },
  // Comandi delle pedine (2026-10-12, Nico): unire/dividere, comportamento, fronte, rifornimento e logoramento
  unitOps: {
    // tetto al fuoco concentrato (Nico, 2 dicembre 2026): in un colpo un reparto perde al massimo questa quota della sua vita
    // massima, anche se tanti nemici sparano su di lui; prima un gruppo cancellava in un colpo chi arrivava da solo
    maxHitShare: 0.5,
    mergeMax: 4, // reparti uniti al massimo in una pedina
    // divisioni (Nico, 26 novembre 2026: "come fai a spendere 100.000 truppe?"): da questo numero di pedine tue in campo,
    // schierare in una città rinforza la pedina dello stesso tipo che è già lì (un reparto in più) invece di farne un'altra
    divisionAt: 40,
    divisionMax: 8, // reparti al massimo in una divisione: oltre, schierare fa una pedina nuova (Nico: "gruppi da 50 che si suicidano")
    // squadra d'attacco: aspetta le compagne prima di entrare nella provincia nemica, al massimo tanto, e solo quelle già vicine
    // (Nico, 28 novembre 2026: "in casi così si freezano sempre": aspettava 6 s anche compagne lontanissime)
    squadWaitMs: 2000,
    squadWaitHex: 8,
    // attacca nazione: reparti al massimo per provincia bersaglio (Nico: "in gruppetti da 3 che si spargono"); una pedina più
    // grossa si divide da sola in pezzi da tanti reparti. Su una provincia l'assedio è uno solo: oltre 3 reparti non serve
    attackGroup: 3,
    // pedina in attacco ferita (Nico, 26 novembre 2026): sotto questa vita torna nella tua provincia più vicina a curarsi,
    // riparte quando è tornata a `restUntil`
    restBelow: 0.35,
    restUntil: 0.9,
    mergeRange: 3, // caselle entro cui due pedine si possono unire
    thirdPartyMult: 8, // strada delle tue pedine: la terra di chi non è il bersaglio costa tanto di più (ci si passa solo se non c'è altro)
    // reparto che tiene un posto, colpito da chi non può raggiungere (artiglieria): esce contro chi spara e poi torna, senza
    // allontanarsi più di tante caselle; solo se non è battuto da chi spara (feedback del 18 dicembre 2026: "none of my troops fight back, they just die")
    sortieLeash: 8,
    // reparto fermo sul suo posto (linea): trincerato, il tiro da lontano gli fa tanto così del danno (stesso feedback:
    // "the artillery is just too strong", 8 artiglierie spazzavano una linea intera da oltre il confine senza poter essere raggiunte)
    dugIn: 0.6,
    autoRadius: 12, // "attacca da sola": cerca nemici entro queste caselle
    autoEveryMs: 1500, // ogni quanto una pedina ferma cerca un bersaglio o il suo posto sul fronte
    outsideSupply: 0.85, // fuori dal territorio: rifornimento della tua provincia accanto × questo
    farSupply: 0.45, // a due province dal tuo territorio
    attritionBelow: 0.4, // sotto questo rifornimento: tanica rossa sulla pedina (vita non più persa, Nico 27 novembre 2026)
    healMinSupply: 0.6, // da qui la cura è piena; sotto cala in proporzione fino a zero a healZeroSupply
    healZeroSupply: 0.3, // (27 novembre, Nico: in zona gialla le pedine non si curavano mai)
    lowSupplyAttack: 0.5, // danno a rifornimento zero (× del normale): sotto healMinSupply cala in proporzione
    driftBelow: 0.6, // pedina senza ordini, ferita e con rifornimento sotto questo: va da sola dove è rifornita
    driftMaxHex: 25, // ...solo se è nel tuo territorio e la provincia rifornita è entro tante caselle
    // tagliata fuori (Nico, 28 novembre 2026: "truppe che passano la linea e continuano a conquistare piccole province";
    // chiesto da lui, a differenza del logoramento tolto il 27): rifornimento della sua posizione sotto `cutBelow` (oltre
    // le linee, o in una sacca staccata dalla capitale). Più ci resta più perde vita; dopo un po' non conquista più; ferita
    // si arrende e chi la circonda la assorbe come truppe. Rifornita di nuovo, il conto torna giù al doppio della velocità
    cut: {
      below: 0.3, // rifornimento della posizione (senza il mantenimento non pagato) sotto cui è tagliata fuori
      graceMs: 10_000, // fino a qui niente danno
      rampMs: 60_000, // da graceMs il danno sale fino al massimo in tanto
      maxLossPerSec: 0.03, // vita persa al secondo a pieno regime (× vita massima)
      noCaptureMs: 20_000, // da qui non prende più province né assedia
      surrenderBelow: 0.3, // vita (× massima) sotto cui si arrende, se non conquista più
      prisonerShare: 0.3, // chi la circonda guadagna questa parte del suo costo in truppe
      recoverMult: 2, // rifornita: il conto cala tanto più in fretta di come è salito
    },
  },
  // Rancio (cibo dello zaino): l'esercito mangia; con cibo cresce di più, senza cresce meno
  // il cibo serve a mantenere i reparti; senza non frena più la crescita delle truppe (Nico, 25 novembre 2026: "colpisci punti dove non hai cibo")
  food: { perProvPerMin: 0.04, freeProvinces: 3, fedGrowth: 1.1, hungryGrowth: 1 },
  // Coalizione: se diventi troppo grande, gli imperi smettono di farsi la guerra e si alleano contro di te
  coalition: { ratio: 2.5, minProvinces: 80, endRatio: 1.6, focusBias: 0.7, opinion: -40 }, // sim: si forma a metà campagna, non al primo impero
  // Bombardamenti nemici (dal Fronte III): un impero in guerra con te colpisce una tua provincia di confine; la contraerea li ferma
  // Abilità a ricarica (Arsenale liv. 5): non sono unità
  abilities: {
    ricognizione: { cooldownMs: 40_000, radius: 13, durationMs: 15_000 }, // ricognizione aerea: svela la zona
    bombardamento: { cooldownMs: 60_000, radius: 1, unitRadius: 4, delayMs: 1200, unitDamage: 40, troopsPerTile: 3 }, // la provincia nemica colpita torna neutrale
  },
  aiUnits: {
    dominant: ['', 'ricognitori', 'artiglieria', 'fanteria'], // unità preferita per fazione (indice = fazione)
    dominantChance: 0.7,
    spawnEveryMs: 6_000,
    firstSpawnMs: 15_000, // prima pedina IA dopo pochi secondi, non a fine tregua (Nico: attivi subito)
    spawnJitterMs: 5_000,
    reserve: 1.5, // schiera solo se truppe > costo * reserve
    repathMs: 6_000,
    playerBias: 1, // 1 = le pedine IA vanno sul nemico più vicino, chiunque sia
    // imperi (Nico, 27 novembre 2026: "i mega imperi devono essere ostili, creare truppe, attaccarti"): le tue province contano
    // a 0,5 della distanza; ogni pezzo della pedina in più ogni `batchTroops` volte il costo in cassa; meta irraggiungibile
    // scartata per un po'
    empirePlayerBias: 0.5, batchTroops: 6, badTargetMs: 30_000,
    capitalPull: 0.2, // la capitale di un impero rivale "sembra" a questa frazione della distanza (Nico, 26 novembre 2026)
    // gerarchia dei bersagli (Nico, 28 novembre 2026: "i grandi imperi prendono prima i piccolini vicini, poi gli altri
    // grandi, e riducono il border gore"): la distanza di una provincia si moltiplica per quanto è forte il suo padrone
    // rispetto a chi attacca (min + slope × sue province / tue, fino a max; terra libera = neutral) e cala fino a `fill`
    // se è già circondata dalle tue (sacche e rientranze prima)
    weakTarget: { neutral: 0.6, min: 0.6, slope: 1.6, max: 3, fill: 0.55 },
  },
  // Bottino delle rovine: ogni rovina contiene una sola risorsa.
  loot: {
    weights: { metallo: 0.5, benzina: 0.25, cibo: 0.25 },
    metallo: [3, 8] as [number, number],
    benzina: [2, 4] as [number, number],
    cibo: [2, 5] as [number, number],
  },
  // Terreno vero (Natural Earth, scripts/build-map.ts): difesa delle caselle, crescita delle truppe, lentezza di pedine e avanzata,
  // risorsa prodotta ogni minuto da ogni provincia posseduta (le fabbriche la moltiplicano).
  terrain: {
    pianura: { defense: 1, growth: 1, move: 1, res: 'cibo', perMin: 0.22 },
    colline: { defense: 1.35, growth: 0.85, move: 1.4, res: 'metallo', perMin: 0.18 },
    montagne: { defense: 1.9, growth: 0.55, move: 2, res: 'metallo', perMin: 0.32 },
    deserto: { defense: 0.7, growth: 0.45, move: 1.2, res: 'benzina', perMin: 0.28 },
  } as Record<Terrain, TerrainDef>,
  // Costi fissi come in HOI4 / Call of War (Nico): una provincia costa la sua difesa, gli edifici e i reparti il loro prezzo,
  // sempre uguale per tutta la partita (niente sovraestensione né rincari). Economia: ogni provincia produce la risorsa del suo
  // terreno (perMin) e un po' delle altre due (sidePerMin); a inizio campagna una scorta di guerra (startStock) che non conta
  // come bottino.
  // growthKnee/growthExp: fino a growthKnee caselle la crescita è proporzionale, oltre cresce come (caselle)^growthExp
  // (2026-10-28, Nico) ogni provincia dà tutte e tre: 60% la risorsa del terreno, 20% ciascuna le altre; totale = perMin × totalMult
  // (le città valgono cityMult volte una provincia normale)
  // (25 novembre 2026, Nico: "le fabbriche producono troppo poco, ci metti un minuto a fare una truppa") rese ×3 e freno sulla
  // crescita dei grandi imperi più morbido
  // (27 novembre, Nico: "imperi enormi, produzione infinita") growthExp 0,6 → 0,5; adminKnee/adminExp: fino a adminKnee province
  // la produzione di risorse è piena, oltre il totale cresce come (province)^adminExp (2300 province: ~27% a provincia)
  // (Nico, 26 novembre 2026: "la città potrebbe produrre di più") cityMult 2,5 → 4
  economy: { mainShare: 0.6, totalMult: 4.5, cityMult: 4, startStock: { metallo: 40, benzina: 30, cibo: 40 }, growthKnee: 100, growthExp: 0.5,
    adminKnee: 60, adminExp: 0.65 },
  // Province diverse (Nico): ognuna rende un po' di più o di meno (rich, fisso per mappa); alcune hanno un giacimento della
  // risorsa del loro terreno (miniera, pozzo, granaio) che rende molto di più. Province più ricche = bersagli che valgono.
  provinceEconomy: { rich: [0.55, 1.6] as [number, number], depositShare: 0.08, depositPerMin: 1.2 },
  // Campagna a capitoli (src/game/mission.ts): rigiocare una missione già vinta rende questa quota della ricompensa
  // pace: ritmo della campagna (Nico, 1 dicembre 2026: "le battaglie sono molto piccole, sono molto lente"): marce più corte,
  // colpi più forti, assalti più brevi; startSpeed = velocità con cui parte ogni missione. La sandbox resta com'è
  // guardLeash: un presidio (mission.garrisons) esce contro i nemici entro tante caselle dal suo posto, poi torna. I centri di
  // due province vicine distano circa 6: con 5 risponde a chi lo bombarda da 4 ma non lascia la provincia a chi passa accanto
  mission: { replayReward: 0.3, pace: { move: 0.7, damage: 1.5, siege: 0.6 }, startSpeed: 2, guardLeash: 5 },
  // Pozzi di petrolio (Nico, 28 novembre 2026: "la mappa dell'Europa non ha deserti, quindi non ha benzina: adattale"): nelle carte
  // della sandbox quasi senza deserti la benzina viene dai giacimenti veri. `share` = quota delle province con un pozzo (giacimento
  // di benzina), divisa tra i campi secondo il peso; ogni campo [lon, lat, peso] prende le province più vicine. Con queste quote la
  // benzina è circa il 22% della produzione come nel mondo (prima Europa 18%, America del Nord 19%)
  oilFields: {
    europa: { share: 0.04, fields: [
      [26.0, 44.95, 3], [49.85, 40.4, 3], [52.3, 54.9, 3], // Ploiești, Baku, Tatarstan
      [45.7, 43.3, 2], [56.0, 54.7, 2], [-2.1, 57.15, 2], [5.73, 58.97, 2], // Grozny, Baschiria, Mare del Nord (Aberdeen, Stavanger)
      [40.1, 44.6, 1], [50.1, 53.2, 1], [57.5, 66.0, 1], [6.7, 53.2, 1], [23.4, 49.3, 1], // Majkop, Samara, Pečora, Groninga, Galizia
      [34.5, 49.6, 1], [16.7, 48.4, 1], [19.9, 40.8, 1], [15.9, 40.3, 1], [41.1, 37.9, 1], // Poltava, Vienna, Albania, Basilicata, Batman
    ] },
    america: { share: 0.03, fields: [
      [-102.1, 31.99, 3], // Permiano
      [-94.9, 32.4, 2], [-94.5, 29.9, 2], [-97.5, 35.5, 2], [-119.0, 35.4, 2], [-111.4, 56.7, 2], [-97.9, 22.2, 2], [-92.9, 18.0, 2], // Texas est, Golfo, Oklahoma, California, Athabasca, Tampico, Tabasco
      [-92.0, 30.2, 1], [-118.2, 33.85, 1], [-113.5, 53.3, 1], [-103.6, 48.1, 1], [-148.4, 70.3, 1], [-79.7, 41.6, 1], [-106.3, 43.0, 1], // Louisiana, Los Angeles, Leduc, Williston, Prudhoe Bay, Pennsylvania, Wyoming
    ] },
    // Europa e Mediterraneo (scenari): i giacimenti d'Europa più Nord Africa e Medio Oriente nel riquadro
    mediterraneo: { share: 0.04, fields: [
      [26.0, 44.95, 3], [49.85, 40.4, 3], [52.3, 54.9, 3], [19.0, 29.0, 3], [6.1, 31.7, 3], [47.3, 30.4, 3], [49.0, 31.3, 3], [47.9, 29.0, 3], // Ploiești, Baku, Tatarstan, Sirte, Hassi Messaoud, Rumaila, Khuzestan, Burgan
      [45.7, 43.3, 2], [-2.1, 57.15, 2], [5.73, 58.97, 2], [44.4, 35.5, 2], [33.0, 28.5, 2], [8.5, 28.0, 2], // Grozny, Mare del Nord, Kirkuk, Suez, Illizi
      [40.1, 44.6, 1], [50.1, 53.2, 1], [6.7, 53.2, 1], [23.4, 49.3, 1], [16.7, 48.4, 1], [41.1, 37.9, 1], [40.8, 35.5, 1], [9.5, 31.8, 1], // Majkop, Samara, Groninga, Galizia, Vienna, Batman, Siria, Tunisia
    ] },
    // carte nuove (29 novembre 2026): i giacimenti veri
    sudamerica: { share: 0.03, fields: [
      [-71.6, 10.5, 3], [-64.0, 8.5, 3], // Maracaibo, Orinoco
      [-41.8, -22.4, 2], [-69.0, -38.5, 2], [-76.5, -0.5, 2], // Campos, Neuquén, Oriente ecuadoriano
      [-72.5, 4.5, 1], [-63.2, -17.8, 1], [-67.5, -45.9, 1], [-81.3, -4.6, 1], [-38.5, -12.9, 1], // Llanos, Santa Cruz, Comodoro, Talara, Recôncavo
    ] },
    africa: { share: 0.03, fields: [
      [6.5, 4.8, 3], [19.0, 29.0, 3], [6.1, 31.7, 3], // delta del Niger, Sirte, Hassi Messaoud
      [12.2, -5.5, 2], [33.0, 28.5, 2], [8.5, 28.0, 2], // Cabinda, golfo di Suez, Illizi
      [28.5, 9.5, 1], [9.4, -1.0, 1], [16.8, 8.6, 1], [9.5, 31.8, 1], [11.9, -4.8, 1], [-1.5, 5.0, 1], // Muglad, Gabon, Doba, Tunisia, Pointe-Noire, Ghana
    ] },
    asia: { share: 0.04, fields: [
      [49.3, 25.4, 3], [47.9, 29.0, 3], [47.3, 30.4, 3], [49.0, 31.3, 3], // Ghawar, Burgan, Rumaila, Khuzestan
      [54.0, 23.5, 2], [53.4, 46.2, 2], [49.85, 40.4, 2], [125.0, 46.6, 2], [44.4, 35.5, 2], // Abu Dhabi, Tengiz, Baku, Daqing, Kirkuk
      [84.9, 45.6, 1], [101.4, 0.8, 1], [114.4, 4.6, 1], [56.5, 21.0, 1], [54.0, 38.5, 1], [40.8, 35.5, 1], [117.5, 38.5, 1], // Karamay, Minas, Brunei, Oman, Turkmenistan, Siria, Bohai
    ] },
  } as Partial<Record<MapId, { share: number; fields: [number, number, number][] }>>,
  // Mantenimento (Nico: le risorse devono servire): ogni pedina consuma al minuto la sua risorsa (resCost × perResCost × reparti).
  // Se nello zaino manca, le pedine di quella risorsa hanno il rifornimento dimezzato: si logorano e non si curano.
  // rete dei depositi: quota nd / (nd + depotHalf) della benzina prodotta dalle province, almeno depotBase a deposito; non pagata
  // = i depositi coprono metà area. stackCap: reparti per provincia fuori dal tuo territorio (stackCapDepot con un tuo deposito lì o
  // accanto); oltre, il gruppo colpisce meno e va più piano (in casa nessun limite)
  // (27 novembre, Nico: "−1200 benzina al minuto") depositi meno ripidi: prima 2 + 0,5 a deposito (69 depositi = 1300/min).
  // healTroops: truppe del pool per punto di vita recuperato (rimpiazzi: chi combatte sempre consuma truppe)
  // (Nico, 26 novembre 2026: "con 250 reparti arrivi a fine partita in profitto, aumenta il mantenimento di tutto") reparti
  // 0,06 → 0,1; depositi ×1,5 (depotMult), pagati in tutte e tre le risorse
  // depotSplit: quota del mantenimento dei depositi per risorsa (la benzina, rara, meno)
  // (27 novembre, Nico: "aumenta il sostenimento delle truppe e di tanto quello dei supply hub", al posto del prezzo che
  // saliva coi reparti in campo) reparti 0,1 → 0,2; depositi ×1,5 → ×4
  upkeep: { perResCost: 0.2, unpaidSupply: 0.5, depotBase: 0.6, depotHalf: 100, depotMult: 4, depotSplit: { metallo: 0.4, benzina: 0.2, cibo: 0.4 } as Record<Resource, number>, stackCap: 6, stackCapDepot: 10, healTroops: 1,
    // ammasso fuori casa: per ogni volta il limite in più −20% di danno (al minimo 40%) e +21% di tempo per passo (al massimo
    // +50%): a 3 volte il limite 60% di danno e 70% di velocità
    stackAttackLoss: 0.2, stackMinAttack: 0.4, stackSlow: 0.21, stackMaxSlow: 1.5 },
  // Vittoria: più province di tutti allo scadere, o prima se cadono i tre imperi rivali.
  victory: {
    bonus: 0.5, // +50% dello zaino in caso di vittoria
    mapShare: 0.5, // vittoria in anticipo con metà delle province di terra (Nico, 26 novembre 2026: prima 80%, non ci arrivava nessuno)
  },
  // Fine della campagna: allo scadere della durata scelta vince chi ha più province (avviso nell'ultimo minuto).
  campaign: {
    warnMs: 60_000,
  },

  // Avanzata: tocchi una casella lontana e il confine "cola" verso di lei, una casella ogni stepMs.
  // Provincia completa (tutte le sue caselle tue): ricompensa una volta per provincia e per fazione
  provinceReward: { troopsPerTile: 0.3, lootPerTile: 0.05 }, // bottino diviso metà metallo, un quarto benzina e cibo
  // inizio più vivo e obiettivi con svolte (Nico, 25 novembre 2026: "inizio più vivo, obiettivi e svolte"): mobilitazione nei
  // primi secondi, obiettivi a catena (tre alla volta) con premio, e un obiettivo decisivo che chiude la campagna in anticipo
  opening: { growthMult: 1.6, durationMs: 90_000 },
  objectives: {
    slots: 3,
    // kind: province possedute, città prese, capitali prese, province strappate agli imperi, offensive respinte, primo in classifica
    list: [
      { id: 'p5', kind: 'provinces', target: 5, troops: 40, loot: 15 },
      { id: 'city1', kind: 'cities', target: 1, troops: 60, loot: 30 },
      { id: 'p15fast', kind: 'provinces', target: 15, deadlineMs: 180_000, troops: 60, loot: 20, growthMult: 1.5, growthMs: 90_000 },
      { id: 'empire3', kind: 'empireProv', target: 3, troops: 80, loot: 80 },
      { id: 'p40', kind: 'provinces', target: 40, troops: 120, loot: 60 },
      { id: 'repel1', kind: 'repelled', target: 1, troops: 150, loot: 60 },
      { id: 'capital2', kind: 'capitals', target: 2, troops: 100, loot: 100 },
      { id: 'rank1', kind: 'rank', target: 1, troops: 80, loot: 80 },
    ] as { id: string; kind: 'provinces' | 'cities' | 'capitals' | 'empireProv' | 'repelled' | 'rank'; target: number; deadlineMs?: number; troops: number; loot: number; growthMult?: number; growthMs?: number }[],
    repelMaxLoss: 0.08, // offensiva respinta = perso meno dell'8% del territorio
    // svolta: dominio = il doppio delle province dell'impero più forte, tenuto per un minuto → vittoria in anticipo
    dominate: { fromMs: 360_000, ratio: 2, holdMs: 60_000, minProvinces: 30 },
  },
  // Offensive nemiche: un'IA confinante concentra gli attacchi su di te per un po', con preavviso
  offensive: {
    jitterMs: 20_000, warnMs: 8_000, durationMs: 30_000, // primo e intervallo dipendono dal fronte
    attacksPerAct: 2, playerBias: 0.15, troopsBonus: 40, troopsPerTile: 0.8,
  },
  flow: {
    stepMs: 200, // una provincia alla volta (× lentezza del terreno); la terra libera si prende svelta (Nico, 25 novembre 2026)
    reserve: 5, // truppe che l'avanzata lascia sempre in cassa
    giveUpSteps: 14, // si ferma se si allontana dal bersaglio di tanti passi esagonali (es. mare in mezzo)
  },
  // Nazioni e province (alla Call of War): ogni nazione reale è divisa in province con una città.
  // Prendi la città → le caselle neutrali della provincia si arrendono. La capitale dà truppe a chi la prende.
  provinces: {
    size: 8, // caselle per provincia (circa; la carta è in src/data/worldmap.ts)
    cityDefenseMult: 2, // difesa città = base × mult + bonus
    cityDefenseBonus: 6,
    capitalDefenseBonus: 8,
    capitalTroops: 110, // a chi prende una capitale (la prima volta)
    aiCityAttraction: 0.6, // le città sembrano più deboli all'IA: le cerca
    nameMinTiles: 40, // nomi delle nazioni solo per le più grandi
    minTilesForCity: 4, // province minuscole (isolette): niente città
    namesMaxZoom: 6.0, // sopra questo zoom (vista tattica) i nomi delle nazioni spariscono
  },
  // Navi: tocchi una costa che non raggiungi via terra; la nave parte dalla tua costa più vicina con la forza d'attacco.
  boats: {
    stepMs: 42, // tempo per attraversare una casella di mare
    maxSea: 158, // caselle di mare massime per una traversata
    maxInFlight: 3,
    minTroops: 10,
  },
  // Nebbia di guerra: vedi solo vicino a territorio, pedine e navi (caselle). Nelle prime campagne copre quasi tutta la mappa:
  // la Sala Radar allarga la vista e la zona già nota attorno alla partenza (camp.radarFogBonus, camp.radarIntel).
  // Vista (Nico, 25 novembre 2026): confini e territori si vedono su tutta la carta; le pedine nemiche (e gli assalti degli
  // altri) solo nella zona attorno al tuo confine, a province di distanza. Fuori dalla zona la carta è velata di nero.
  sight: {
    depth: 2, // province oltre il tuo confine
    unitDepth: 1, // attorno a ogni tua pedina
    radarDepth: 7, // attorno a ogni tuo radar finito (allarga di molto la rete)
    radarHexPerStep: 4, // anche sul mare: raggio in caselle = province × questo (una provincia è larga ~4 caselle)
    reconDepth: 2, // ricognizione aerea
    seaHex: 9, // pedine in mare (navi, imbarcati): vedono come un radar entro queste caselle (~2 province)
    shadeAlpha: 0.3, // velo nero fuori dalla zona (Nico: 0,5 troppo scuro)
  },
  fog: {
    territory: 9,
    unit: 8,
    boat: 5,
    intel: 18, // raggio già noto attorno alla partenza (esplorato, non sorvegliato)
    shade: false, // velo sulle zone non viste (spento: la carta da terminale resta pulita; i nemici fuori vista restano nascosti)
    seenAlpha: 0.14, // già esplorato ma ora fuori vista
    unseenAlpha: 0.48, // mai visto: la carta sbiadisce (velo color carta)
    blur: 4, // caselle di sfumatura sul bordo della nebbia
    color: 0xebe4d4, // carta: dove non vedi, la carta resta bianca (STYLE.md)
  },
  // Milizie provinciali (bot deboli alla OpenFront): poche province ciascuna, difendono e crescono piano; gli imperi
  // (ai.*) si espandono molto di più. All'inizio la terra è quasi tutta libera.
  bots: {
    count: 150,
    sandboxCount: 220, // sandbox e multiplayer: stessa densità su tutta la carta, un po' più fitta (Nico: "come OpenFront")
    nearShare: 0.65, // quota nella regione del giocatore
    near: [12, 110] as [number, number], // distanza dalla partenza del giocatore (passi esagonali)
    minApart: 14, // tra una partenza e l'altra
    provinces: [2, 4] as [number, number], // province iniziali
    startTroops: [60, 120] as [number, number], // (Nico: nemici più forti) prima 25–70
    growthMult: 0.75,
    actChance: 0.04, // per tick: si allargano su terra libera vicina
    expandPerAct: 3, // province libere prese a ogni azione
    neutralCostMult: 0.5, // le milizie pagano la terra libera più degli imperi: restano piccole
    homeRadius: 18, // non si allontanano oltre (passi dalla partenza)
    expandRadius: 7, // terra libera che le loro pedine prendono (passi dalla partenza): restano piccole come quando la compravano
    maxUnits: 2, // pedine per milizia (Nico: generano tutti truppe): difendono casa e attaccano chi si avvicina
    unitRadius: 24, // le pedine delle milizie non vanno a cercare nemici oltre questi passi da casa
    troopAssaultMult: 2, // assalto alle milizie con le truppe: costa più dei reparti (prima conquistavi 600 province e il bottino esplodeva)
  },
  // Diplomazia alla HOI4 (rapporti col giocatore): gli imperi partono in pace e possono dichiararti guerra quando vi toccate,
  // le milizie sono ostili. Donazioni = opinione; con l'opinione alta accettano pace e alleanze.
  // Gli imperi forti mangiano i deboli (Nico): col passare del tempo un impero molto più forte di un vicino (milizia o impero,
  // mai il giocatore) gli prende una provincia di confine alla volta senza battaglia; sotto poche province lo annette tutto.
  // L'intervallo si accorcia man mano che la campagna va avanti.
  absorb: { fromMs: 120_000, everyMs: 12_000, minEveryMs: 3_000, speedupPerMin: 1_500, ratio: 1.5, annexBelow: 2, annexRatio: 4 },
  // mondo della sandbox (Nico, 26 novembre 2026: "entro 5 minuti tutta la mappa coperta, i bot forti mangiano i deboli, alla fine
  // pochi imperi"): gli imperi si allargano più in fretta e assorbono le milizie prima, più province alla volta
  // Alla OpenFront (Nico): all'inizio tutti si allargano più o meno uguali; poi i forti mangiano le milizie, poi i
  // fortissimi mangiano i forti; verso il minuto 20 restano i più forti. `mega` = quanti imperi fortissimi (i primi)
  // terra libera presa solo con le pedine (Nico, 26 novembre 2026): rushSpawnMs pedine più spesse finché c'è terra libera al
  // confine, quasi tutte ricognitori (rushScouts); milizie con più pedine (botUnits) che vanno più lontano (botExpandRadius)
  sandboxWorld: { mega: 5, megaGrowth: 1.6, rushSpawnMs: 1500, rushScouts: 0.8, rushUnits: 10, rushMs: 420_000, botUnits: 6, botExpandRadius: 30, firstSpawnMs: 3000, actMult: 1, actChanceMult: 0.45, neutralCostMult: 1, absorbFromMs: 240_000, absorbEveryMult: 0.6, absorbTake: 2,
    annexBelow: 4, empiresFromMs: 420_000, megaAbsorbMult: 0.4, strongEatFromMs: 660_000, // assorbimento tolto il 27 novembre 2026
    freeFirst: 6,
    lootHome: 0.4 }, // quota del bottino che il sandbox porta al Deposito (1 dicembre 2026: prima 0, dopo la campagna non si guadagnava più) // finché c'è terra libera al confine, le terre altrui sembrano 6 volte più lontane (30 novembre 2026)
  // Spionaggio (Nico): le pedine di chi ha un'opinione bassa di te non si vedono, se non a contatto (sul tuo confine o vicino
  // alle tue pedine). Alleati e chi ti stima le vedi sempre (nella zona che vedi).
  intel: { opinion: 25, contact: 3 },
  diplomacy: {
    checkMs: 5000,
    warChance: 0.1, // per controllo: impero confinante in pace, dopo la tregua del fronte
    peaceBase: 0.2, // probabilità di base che accettino la pace
    allyOpinion: 30, // opinione minima per proporre un'alleanza (28 novembre 2026: prima 40, quasi mai raggiunta)
    // forza (Nico, 28 novembre 2026: "imperi molto più piccoli li segnala più forti di te"): riserva + reparti in campo
    // (quanto sono costati, per la vita rimasta) + peso del territorio. Prima contava solo la riserva
    strengthPerProvince: 4,
    warWeakMult: 1.3, // esponente della guerra sulla forza: più sei debole rispetto a loro, più ti attaccano
    peaceRatioWeight: 0.25, // pace: quanto pesa essere più forte di loro
    allyBase: 0.25, allyRatioWeight: 0.2, // alleanza: base e quanto pesa essere più forte (alleato utile)
    // trattativa (Nico, 29 novembre 2026: "un sistema migliore per contrattare"): alla proposta si può aggiungere un'offerta di
    // risorse (lootGift), pagata solo se accettano; in guerra l'opinione resta sotto warOpinionMax
    payBonus: 0.3,
    warOpinionMax: -10,
    // doni in guerra (30 novembre 2026): ogni punto di dono vale questa quota di probabilità di pace, fino a warGiftMax punti
    warGiftPeace: 0.012, warGiftMax: 40, // forte: le truppe donate rafforzano il nemico e abbassano "your strength"
    donateShare: 0.15, // quota di truppe donate
    donateMin: 20,
    donateLoot: 20, // risorse donate dallo zaino...
    donateLootPerProv: 2, // ...più tante per ogni provincia di chi le riceve (Nico, 26 novembre 2026: in proporzione)
    opinionPerTroop: 0.25, // opinione per truppa donata (massimo 25 a dono)
    truceMs: 60_000, // dopo una pace nessuno può dichiarare guerra per un po'
    askCooldownMs: 15_000,
    tributeRatio: 3, // una milizia paga se hai il triplo delle sue truppe
    tribute: 15,
  },
  // Accerchiamenti (alla OpenFront): una sacca circondata da una sola fazione in guerra con lei si arrende.
  encircle: {
    maxNeutral: 10, // province libere al massimo in una sacca
  },
  // Puntata (alla poker / estrazione): prima della campagna metti in gioco risorse del Deposito. Finiscono nello zaino,
  // le puoi spendere per arruolare truppe; più punti, più rende il guadagno (solo la parte oltre la puntata).
  // Uscire prima della fine costa una tassa (il Deposito liv. 3 la riduce), farsi eliminare costa quasi tutto,
  // finire la campagna senza vincere costa una parte della puntata (come al tavolo: la puntata si può perdere).
  stake: {
    // Economia (23 novembre 2026, docs/economia.md): una scommessa vera, conviene se vinci più di 2 volte su 5.
    // Si perde tutta se non vinci (fine tempo o eliminato), meno l'assicurazione del Deposito; in vittoria torna ×1 e solo il
    // guadagno oltre la puntata rende di più. La puntata cresce col bottino del fronte e della durata (stakeOf in camp.ts).
    options: [0, 180, 450, 900], // risorse in gioco al Fronte I standard (divise tra metallo, benzina, cibo)
    mult: [1, 1.1, 1.25, 1.5], // moltiplicatore del guadagno oltre la puntata
    exitFee: 0.25, // ritirata: quota dello zaino lasciata sul campo
    lossShare: 1, // fine campagna senza vincere o eliminato: quota della puntata persa (meno l'assicurazione del Deposito)
    recruitCost: 10, // ARRUOLA: risorse dallo zaino...
    recruitTroops: 30, // ...per queste truppe subito
  },
  // Assalti: le province di una fazione non cadono al primo tocco. Le truppe partono subito, la battaglia dura qualche secondo
  // (di più se la provincia è difesa bene o in montagna) e alla fine vince chi ha ancora abbastanza truppe: il difensore può
  // rinforzarsi nel frattempo. Le province libere si prendono ancora subito. Vale anche per le IA e per gli assedi delle pedine.
  battle: {
    baseMs: 2500, msPerCost: 30, minMs: 3000, maxMs: 15_000,
    winRatio: 0.85, // all'ultimo istante bastano truppe ≥ 85% del costo attuale
    defenderLoss: 0.4, // assalto respinto: il difensore perde comunque questa quota delle truppe impegnate
    capitalSiegeMult: 2, // l'assedio di una capitale dura il doppio (prima costava il triplo della vita alla pedina)
    // massa (Nico, 29 novembre 2026: "40 fanterie in una zona vuota la conquistano quasi subito"): l'assedio va tante volte più
    // veloce quanta forza c'è nella provincia (attacco × reparti, di tutte le pedine) rispetto a un reparto di fanteria, fino a
    // massMax volte. Prima contavano le pedine e non i reparti uniti, con un calo: una pila di 40 andava come un reparto solo
    massMax: 30,
  },
  // Logistica alla HOI4: ogni fazione ha una capitale; le province fino a `range` passi (lungo il proprio territorio) sono
  // rifornite in pieno, poi il rifornimento cala; quelle tagliate fuori scendono a `cutOff`. Rifornimento basso = meno crescita
  // e produzione, difesa più debole, attacchi da lì più cari. Se la capitale cade, se ne sceglie un'altra.
  logistics: {
    range: 8, decay: 0.06, min: 0.45, cutOff: 0.25,
    // depositi a catena, capillari (Nico, 26 novembre 2026): ognuno si lega al più vicino verso la capitale; ogni anello non
    // toglie forza ma area: pieno per `depotRange` − anelli province attorno (mai meno di `depotRangeMin`), poi cala in
    // fretta. Più ti allarghi, più depositi servono
    // (27 novembre: "una o 2 province in più per ogni passo") l'area cala di una provincia ogni due anelli, mai sotto 2;
    // le tue città fanno da nodo come la capitale: un deposito accanto a una città riparte dal primo anello
    depotRange: 6, depotRangeMin: 2, depotHopsPerStep: 2, depotDecay: 0.15,
    defenseMin: 0.6, // difesa a rifornimento zero (× della normale)
    attackPenalty: 0.8, // costo d'attacco × (1 + (1 − rifornimento) × penalità)
  },
  // Mercato della base: solo risorse di gioco (niente soldi veri, niente casse a sorpresa). Scambi in perdita, rifornimenti
  // per la prossima campagna (uno per tipo, si consumano quando parte), cantiere e ricerca finiti subito pagando metallo.
  shop: {
    trade: { give: 50, get: 35 }, // 50 di una risorsa → 35 di un'altra
    supplies: {
      truppe: { cost: { metallo: 0, benzina: 20, cibo: 60 }, mods: { startTroops: 80 } },
      mappe: { cost: { metallo: 20, benzina: 50, cibo: 0 }, mods: { fogIntel: 10 } },
      sabbia: { cost: { metallo: 60, benzina: 0, cibo: 20 }, mods: { ownedDefenseMult: 1.1 } },
    },
    rushPerMin: 8, // metallo per ogni minuto che manca (arrotondato in su)
    rushMaxMin: 60, // col metallo solo i lavori a cui mancano al massimo 60 minuti; quelli lunghi col Lume
  },
  // Prima run guidata: 1 sola IA che non attacca, senza limite di tempo né eventi, si vince con goalProvinces province.
  tutorial: {
    aiCount: 1,
    goalProvinces: 7, // province da tenere per vincere la run guidata
    aiGrowthMult: 0.5,
  },
  // Traguardi di territorio che meritano un cartello
  milestones: [10, 25, 50, 100, 200], // province
  // Eventi stile Reigns (servono la Radio): una carta con 2 scelte, la run è in pausa mentre è aperta.
  events: {
    firstMs: 45_000,
    everyMs: 150_000, // (27 novembre, Nico: "più rari, con un vantaggio vero")
    jitterMs: 20_000,
    minEveryMs: 60_000, // con tanti radar, al massimo un rapporto al minuto
    reportTtlMs: 60_000, // un rapporto del radar non letto scade
    attackMinSize: 3, // armata segnalata solo da tanti reparti in su
    guardMs: 90_000, guardMult: 1.5, // "rinforza": difesa della provincia minacciata
  },
  // Accampamento: 1 cantiere alla volta, timer in tempo reale (secondi). I timer non bloccano mai le run.
  camp: {
    // Economia (23 novembre 2026, docs/economia.md): costi ×2,5–5 a livello, timer da 1 minuto a 24 ore (il Lume vale lì)
    buildings: {
      arsenale: [
        { cost: { metallo: 40, benzina: 10, cibo: 0 }, timeSec: 60 },
        { cost: { metallo: 450, benzina: 150, cibo: 0 }, timeSec: 600 },
        { cost: { metallo: 1420, benzina: 794, cibo: 0 }, timeSec: 3600 },
        { cost: { metallo: 2940, benzina: 1620, cibo: 690 }, timeSec: 14400 },
        { cost: { metallo: 6280, benzina: 3250, cibo: 1520 }, timeSec: 43200 },
        { cost: { metallo: 13320, benzina: 6440, cibo: 3180 }, timeSec: 86400 },
      ],
      comando: [
        { cost: { metallo: 30, benzina: 0, cibo: 15 }, timeSec: 60 },
        { cost: { metallo: 480, benzina: 107, cibo: 213 }, timeSec: 900 },
        { cost: { metallo: 1470, benzina: 706, cibo: 941 }, timeSec: 7200 },
        { cost: { metallo: 3030, benzina: 1490, cibo: 1630 }, timeSec: 28800 },
        { cost: { metallo: 6380, benzina: 3040, cibo: 3040 }, timeSec: 86400 },
      ],
      deposito: [
        { cost: { metallo: 50, benzina: 0, cibo: 20 }, timeSec: 120 },
        { cost: { metallo: 1240, benzina: 0, cibo: 720 }, timeSec: 3600 },
        { cost: { metallo: 3550, benzina: 1320, cibo: 1990 }, timeSec: 28800 },
      ],
      laboratorio: [
        { cost: { metallo: 60, benzina: 30, cibo: 20 }, timeSec: 120 },
        { cost: { metallo: 1230, benzina: 778, cibo: 556 }, timeSec: 3600 },
        { cost: { metallo: 4180, benzina: 2160, cibo: 1910 }, timeSec: 43200 },
      ],
      radar: [
        { cost: { metallo: 40, benzina: 20, cibo: 0 }, timeSec: 60 },
        { cost: { metallo: 1040, benzina: 500, cibo: 0 }, timeSec: 2700 },
        { cost: { metallo: 2890, benzina: 1560, cibo: 0 }, timeSec: 21600 },
      ],
    },
    radarFogBonus: [0, 1, 2, 3], // vista in più nelle campagne
    radarIntel: [0, 10, 22, 36], // raggio in più già noto attorno alla partenza
    // effetti per livello (indice = livello, 0 = non costruito)
    // Arsenale: ogni livello apre ricerche del ramo Armamenti (tech.*.arsenale); al liv. 6 unità +25% vita
    arsenaleHpMult: [1, 1, 1, 1, 1, 1, 1.25],
    arsenaleUnique: 6, // l'unità unica si ricerca con l'Arsenale al liv. 6
    comandoEvents: [0, 1, 2, 2, 2, 2], // 0 = niente eventi, 1 = comuni, 2 = anche rari
    comandoTimeBonusMs: [0, 0, 0, 30_000, 30_000, 30_000], // rete di allerta: 30 s in più per ogni campagna
    comandoMaxUnitsBonus: [0, 0, 0, 0, 1, 1], // liv. 4: un'unità in più in campo
    comandoGrowthMult: [1, 1.04, 1.08, 1.12, 1.16, 1.2], // il Comando organizza la leva: crescita truppe in campagna
    comandoAbilityCdMult: [1, 1, 1, 1, 1, 0.75], // liv. 5: abilità -25% ricarica
    depositoLoss: [0.7, 0.4, 0.25, 0.25],
    depositoCap: [3000, 10_000, 24_000, 60_000], // capienza per risorsa (alla Clash): oltre si perde
    depositoStakeInsurance: [0, 0.1, 0.2, 0.3], // quota della puntata che torna se non vinci
    depositoRetreatBonus: [0, 0, 0, 0.1], // +10% zaino in ritirata al liv. 3
    expeditions: {
      // bottino × lootMult del fronte (startExpedition); la lunga vale ~1/3 di campagna: si torna la mattina
      breve: { timeSec: 30 * 60, cost: 0, metallo: [85, 115], benzina: [20, 30], cibo: [25, 35] },
      media: { timeSec: 4 * 3600, cost: 60, metallo: [330, 450], benzina: [90, 130], cibo: [50, 90] },
      lunga: { timeSec: 8 * 3600, cost: 120, metallo: [600, 820], benzina: [170, 250], cibo: [90, 150] },
    },
    tentsBase: 2, // tende all'inizio; +1 ogni 2 run, fino a tentsMax
    tentsMax: 7,
  },
  end: {
    eliminatedLoss: 0.7, // zaino perso se eliminato
    resultDelayMs: 1200, // pausa prima della schermata finale
  },
  // effetti grafici della mappa (Figma: heatmap luminosa). bloom = bagliore su tutta la mappa (spento sui telefoni deboli)
  fx: { bloom: null as { blur: number; strength: number; steps: number } | null }, // niente bagliore da monitor
  speeds: [1, 2, 4, 8], // ×8 (Nico, 29 novembre 2026)
  // Campagne a durata scelta (Figma: "campagne di durata più lunga portano più risorse")
  campaigns: {
    breve: { durationMs: 600_000, lootMult: 1.5 }, // la breve rende al minuto come la standard: modalità da telefono
    standard: { durationMs: 1_200_000, lootMult: 1 },
    lunga: { durationMs: 1_800_000, lootMult: 1.25 },
  },
  // Impero persistente: sullo stesso fronte il mondo resta tra una campagna e l'altra (stessa mappa, stessi rivali) finché non vinci.
  world: {
    coreMax: 5, // province del nucleo riprese a inizio campagna (le più vicine alla partenza, collegate)
    grudge: -50, // chi era in guerra con te a fine campagna riparte in pace ma con questa opinione al massimo (riapre presto le ostilità)
  },
  // Fronti (difficoltà crescente, alla Clash): il successivo si sblocca vincendo il precedente. Le IA si rafforzano (crescita,
  // truppe, unità, difese, bunker, offensive): per andare avanti servono Arsenale, ricerche e postazioni. power = potenza consigliata.
  // (2026-10-12, Nico: nemici più aggressivi) azioni ×1,6, tregua iniziale dimezzata, offensive prima e più spesse, +1 pedina IA
  // (2026-10-27, Nico: imperi che si espandono subito e sempre, gioco difficile) azioni ×2,5, crescita ×1,3, truppe iniziali ×1,5, +2 pedine
  fronts: [
    { name: 'Front line', power: 0, lootMult: 1, aiGrowthMult: 0.85, aiStartTroops: 78, aiActChance: 0.168, aiUnits: ['fanteria'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 120_000, offensiveFirstMs: 252_000, offensiveEveryMs: 126_000, maxAiUnits: 7, aiDistance: [34, 60] },
    { name: 'Northern passes', power: 30, lootMult: 1.25, aiGrowthMult: 1.38, aiStartTroops: 107, aiActChance: 0.205, aiUnits: ['fanteria', 'ricognitori'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 105_000, offensiveFirstMs: 228_000, offensiveEveryMs: 114_000, maxAiUnits: 8, aiDistance: [28, 52] },
    { name: 'Ash lands', power: 60, lootMult: 1.5, aiGrowthMult: 1.95, aiStartTroops: 195, aiActChance: 0.3, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 180_000, graceMs: 90_000, offensiveFirstMs: 198_000, offensiveEveryMs: 99_000, maxAiUnits: 8, aiDistance: [22, 42] },
    { name: 'Lumen front', power: 100, lootMult: 1.8, aiGrowthMult: 2.07, aiStartTroops: 273, aiActChance: 0.352, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 140_000, graceMs: 75_000, offensiveFirstMs: 168_000, offensiveEveryMs: 87_000, maxAiUnits: 9, aiDistance: [20, 38] },
    { name: 'Open sky', power: 140, lootMult: 2.1, aiGrowthMult: 2.44, aiStartTroops: 370, aiActChance: 0.4, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 110_000, graceMs: 60_000, offensiveFirstMs: 144_000, offensiveEveryMs: 75_000, maxAiUnits: 9, aiDistance: [18, 34] },
    { name: "L'Avvento", power: 170, lootMult: 2.5, aiGrowthMult: 2.54, aiStartTroops: 468, aiActChance: 0.448, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 90_000, graceMs: 50_000, offensiveFirstMs: 120_000, offensiveEveryMs: 66_000, maxAiUnits: 10, aiDistance: [16, 30] },
  ] as FrontDef[],
  // (Nico, 26 novembre 2026: "togli il bonus; l'IA non guadagna buff strani, ha solo una produzione più alta, è più aggressiva
  // e più intelligente") nei fronti sopra vita e difesa delle IA ×1 e niente fortificazioni regalate alla partenza.
  // Difficoltà della sandbox: quattro livelli invece dei sei fronti. Cambiano solo produzione (crescita e truppe iniziali),
  // aggressività (azioni, pedine, tregua, offensive) e i reparti che schierano; mai vita o difesa in più.
  // Pedine (Nico, 4 dicembre 2026: "in normal forti quanto te, very hard deve essere hard di fatto"): prima al massimo 10 più una
  // ogni 25 province, mentre il giocatore ne schiera quante ne paga; da Medium il tetto sale e cresce più in fretta col territorio
  difficulty: [
    { name: 'Easy', power: 0, lootMult: 1, aiGrowthMult: 0.6, aiStartTroops: 80, aiActChance: 0.12, aiUnits: ['fanteria', 'ricognitori', 'artiglieria'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 300_000, offensiveFirstMs: 420_000, offensiveEveryMs: 200_000, maxAiUnits: 5, warChanceMult: 0.25, warWeakCap: 1, aiDistance: [34, 60] },
    { name: 'Medium', power: 0, lootMult: 1, aiGrowthMult: 1.4, aiStartTroops: 150, aiActChance: 0.25, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 90_000, offensiveFirstMs: 200_000, offensiveEveryMs: 100_000, maxAiUnits: 20, aiProvPerUnit: 10, aiDistance: [28, 52] },
    { name: 'Hard', power: 0, lootMult: 1, aiGrowthMult: 2, aiStartTroops: 270, aiActChance: 0.35, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 60_000, offensiveFirstMs: 150_000, offensiveEveryMs: 80_000, maxAiUnits: 30, aiProvPerUnit: 8, warOnStronger: true, coalitionRatio: 1.5, coalitionMin: 60, aiDistance: [22, 42] },
    { name: 'Very hard', power: 0, lootMult: 1, aiGrowthMult: 2.6, aiStartTroops: 450, aiActChance: 0.45, aiUnits: ['fanteria', 'ricognitori', 'artiglieria', 'genio', 'corazzati'], aiUnitHpMult: 1, aiDefenseMult: 1, aiBunkers: 0, aiBunkerEveryMs: 0, graceMs: 45_000, offensiveFirstMs: 110_000, offensiveEveryMs: 60_000, maxAiUnits: 40, aiProvPerUnit: 6, warOnStronger: true, coalitionRatio: 1, coalitionMin: 40, aiDistance: [18, 34] },
  ] as FrontDef[],
  // Potenza del giocatore: punti per livello di postazione e per ricerca (si confronta con quella consigliata del fronte)
  power: { arsenale: 8, comando: 6, laboratorio: 4, deposito: 3, radar: 2, tech: 3 },
  // Costruzioni nelle province (alla Call of War): si pagano in truppe (lo zaino resta bottino da portare a casa), tempo di gioco.
  // Ogni costruzione già avviata rende la prossima più cara (priceStep). Restano alla provincia anche se cambia padrone
  // (le fabbriche nemiche si conquistano). prodAdd = risorse/min in più della provincia; tech = ricerca che le sblocca ('' = subito).
  // edifici pagati in risorse (Nico, 27 novembre 2026: "le fortificazioni costano uomini... più incentrati sui materiali");
  // le truppe restano solo nella run guidata, che non ha risorse.
  // (Nico, 26 novembre 2026: "città, radar e deposito coprono aree enormi, uno ogni tanto: aumento pesante del prezzo, e il
  // deposito deve costare di tutto") `cost` in tutte e tre le risorse; `countStep`: ogni edificio di quel tipo che hai già
  // (pronto o in cantiere) rende il prossimo più caro di tanto. Fabbriche e fortificazioni si fanno in quantità: costano poco
  works: {
    // (Nico, 26 novembre 2026: "la benzina è rara, chi ha il deserto è OP: meno benzina su certe cose, di più delle altre")
    fabbrica: { troops: 35, cost: { metallo: 9, benzina: 1, cibo: 4 }, timeMs: 8_000, prodAdd: 0, prodMult: 2, defenseMult: 1, growthTiles: 0, tech: '', maxLevel: 3, levelProd: [2, 3, 4], levelCostMult: 1.8 }, // produzione della provincia ×2, ×3 e ×4 ai livelli (Nico, 26 novembre 2026: "×3 è tanto"; prima 3/4,5/6)
    // fortificazione semplificata (Nico, 26 novembre 2026): solo la sua provincia, l'assedio lì dura ×1,7 (prima anche ×1,25 accanto)
    bunker: { troops: 45, cost: { metallo: 12, benzina: 0, cibo: 4 }, timeMs: 13_000, prodAdd: 0, defenseMult: 1.7, growthTiles: 0, tech: '' },
    caserma: { troops: 60, cost: { metallo: 22, benzina: 0, cibo: 0 }, timeMs: 15_000, prodAdd: 0, defenseMult: 1, growthTiles: 10, tech: 'addestramento' },
    ospedale: { troops: 40, cost: { metallo: 14, benzina: 0, cibo: 0 }, timeMs: 12_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', heal: 3 }, // pedine qui e accanto: cura ×3
    radar: { troops: 30, cost: { metallo: 150, benzina: 60, cibo: 70 }, countStep: 0.3, timeMs: 10_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', vision: 7 }, // vista attorno alla provincia
    porto: { troops: 50, cost: { metallo: 18, benzina: 0, cibo: 0 }, timeMs: 13_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', coastal: true, seaMult: 1.5 }, // navi più lontane, +1 in mare
    aeroporto: { troops: 70, cost: { metallo: 26, benzina: 0, cibo: 0 }, timeMs: 17_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: 'ricognizione', abilityCdMult: 0.7 }, // abilità più rapide
    // (2026-10-12, Nico) nuovi edifici
    rifornimenti: { troops: 110, cost: { metallo: 100, benzina: 40, cibo: 100 }, countStep: 0.08, timeMs: 13_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', supplyHub: true, supplyRange: 1 }, // deposito a catena (logistics.depotHopLoss): costa il doppio di prima (Nico: "costa pochissimo")
    ferrovia: { troops: 40, cost: { metallo: 20, benzina: 0, cibo: 0 }, timeMs: 12_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', railMult: 0.45 }, // pedine più veloci qui e nelle tue province accanto
    contraerea: { troops: 45, cost: { metallo: 17, benzina: 0, cibo: 0 }, timeMs: 12_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', antiAir: true }, // ferma i bombardamenti qui e accanto
    raffineria: { troops: 40, cost: { metallo: 16, benzina: 0, cibo: 0 }, timeMs: 12_000, prodAdd: 2, defenseMult: 1, growthTiles: 0, tech: '', res: 'benzina' }, // +2 benzina/min
    fattoria: { troops: 40, cost: { metallo: 14, benzina: 0, cibo: 0 }, timeMs: 12_000, prodAdd: 2, defenseMult: 1, growthTiles: 0, tech: '', res: 'cibo' }, // +2 cibo/min (Nico)
    // (25 novembre 2026, Nico: "costruire città") la provincia diventa città: produce di più, arruola reparti; poi il posto si libera
    citta: { troops: 160, cost: { metallo: 280, benzina: 60, cibo: 280 }, countStep: 0.3, timeMs: 25_000, prodAdd: 0, defenseMult: 1, growthTiles: 0, tech: '', makesCity: true },
  } as Record<WorkId, WorkDef>,
  // Modalità test (HQ → tasto TEST): sblocca tutto e azzera i timer per provare il gioco senza aspettare
  test: { stash: 9999, startTroops: 1000, abilityCdMult: 0.25, runs: 3, wins: 3, expeditions: 3 },
  progression: {
    campaignChoiceAfterRuns: 1, // la durata si sceglie dopo la run guidata
    civChoiceAfterRuns: 3, // le civiltà dopo qualche campagna (un sistema nuovo alla volta)
  },
  // — meccaniche nuove (piano schermate/retention): tutte spente finché Nico non le conferma —
  features: {
    orders: false, // ordini del giorno
    morningReport: false, // rapporto del mattino + calendario 7gg
    rendita: false, // rendita del Centro di Comando
    merit: true, // grado del comandante (13 dicembre 2026: barra nella schermata finale, solo prestigio)
    stars: false, // stelle per fronte
    medals: false, // onorificenze
    archive: false, // archivio della Caduta a puntate
    gradualUnlock: false, // sblocco graduale delle schermate nella prima settimana
  },
  // — navigazione (schermate B1+): quando sblocca ogni voce, se features.gradualUnlock è attivo —
  ui: {
    navUnlock: { comando: 0, operazioni: 0, ricerca: 3, arsenale: 1, estrazione: 2, mercato: 4 }, // runs minimi
    buildMix: 0.5, // COSTRUISCI: colore della costruzione sopra la vista della carta (0 = non si vede, 1 = copre tutto)
  },
  // — HUD (interfaccia in campagna, C0+) —
  hud: {
    toastMs: 2200,
  },
  // — grado del comandante (Merito): sale sempre, anche perdendo —
  merit: {
    perRun: 10,
    perWin: 50, // 13 dicembre 2026: acceso (Grado del Comandante nella schermata finale, solo prestigio)
    perProvince: 1, perProvinceMax: 150, // province tenute nella partita
    tiers: [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200], // soglie di merito per grado (10 gradi)
  },
  // — ordini del giorno: 3 al giorno, un cambio gratis —
  daily: {
    count: 3,
    freeReroll: 1,
  },
  // — rendita del Centro di Comando: matura da sola, tetto a 12h, si ritira nel QG —
  rendita: {
    capHours: 12,
  },
  // — stelle per fronte: vittoria, capitale mai persa, vittoria entro il 60% del tempo —
  stars: {
    fastWinShare: 0.6,
  },
  // — onorificenze: 3 livelli, premio fisso e toppa —
  medals: {
    tiers: ['recluta', 'veterano', 'elite'] as const,
  },
  // — archivio della Caduta: documenti a puntate nei caricamenti —
  archive: {
    docCount: 36,
    skipKnownAfterMs: 2500, // i caricamenti già letti si saltano prima
  },
  weekly: {}, // operazione della settimana (P2): riservato

  // Civiltà: bonus (sempre) + edificio unico (sugli insediamenti, cioè rovine possedute). Testi in src/data/civs.json.
  civs: {
    republica: { unit: 'guardia', unlock: null, bonus: { ownedDefenseMult: 1.2 }, building: { settlementDefense: 6 } },
    imperium: { unit: 'legionari', unlock: null, bonus: { neutralCostMult: 0.85 }, building: { settlementGrowth: 2 } },
    aristocrazia: { unit: 'prototipo', unlock: { wins: 3 }, bonus: { unitCostMult: 0.7, growthMult: 0.92 }, building: { fogBonus: 3 } },
    cabal: { unit: 'infiltrati', unlock: { expeditions: 3 }, bonus: { lootMult: 1.3 }, building: { settlementLoot: 0.25 } },
  },
  // Laboratorio: ricerche (una alla volta, a tempo reale). tier = livello di laboratorio richiesto (max 3). Testi in src/data/tech.json.
  // Albero della ricerca (Laboratorio + Arsenale): una ricerca alla volta, a tempo reale.
  // req = ricerche richieste; col/row = posizione nell'albero; arsenale = livello dell'Arsenale richiesto (ramo Armamenti),
  // tier = grado per il livello del Laboratorio (altri rami). unit/ability/unique = cosa sblocca in campagna.
  // costi e tempi × grado (23 novembre 2026, docs/economia.md): da 15 minuti a 16 ore
  // costi oltre 1000 compressi al 35% (1 dicembre 2026, Nico: "tutto costava ~700.000, la campagna ne dà ~80.000"): tutto
  // l'HQ e l'albero ~320.000, finibili in 3-4 settimane con campagna + sandbox (che ora porta a casa sandboxWorld.lootHome)
  // Ricerca dentro la partita (Nico, 7 dicembre 2026, alla Call of War): il ramo Armamenti (sblocco dei reparti, vita, danni)
  // pagato con le risorse della partita e a tempo di gioco, una alla volta; vale solo per quella partita. Quello che hai già
  // dall'Arsenale fuori conta come fatto. Non nel Training (i reparti li insegnano le missioni).
  // (Nico, 7 dicembre 2026, poi: "come quello della home", "per tutto", "costi più bilanciati", "correlato a quello che hai
  // sbloccato"): tutte le ricerche del ramo Armamenti dell'Arsenale (abilità escluse), al prezzo della home × costMult e in
  // tempo di gioco (timeSec ÷ timeDiv, fra minS e maxS secondi); i potenziamenti di un reparto dopo averlo sbloccato
  fieldTech: { costMult: 0.5, timeDiv: 60, minS: 20, maxS: 180 },
  tech: {
    // Arsenale per reparto (Nico, 23 novembre 2026: "diviso per categoria, poi si va a destra per migliorare, non per sbloccare
    // cose nuove"): una riga per reparto, la prima carta lo sblocca (la Fanteria c'è già), a destra i potenziamenti dello stesso
    // reparto (boost: vita, danni, costo in truppe, solo per quel reparto). Righe senza legami tra loro: decide il livello.
    fanteria_vita: { branch: 'armamenti', col: 1, row: 0, req: [], arsenale: 1, cost: { metallo: 200, benzina: 60, cibo: 0 }, timeSec: 600, boost: { unit: 'fanteria', hp: 1.2 } },
    fanteria_danni: { branch: 'armamenti', col: 2, row: 0, req: ['fanteria_vita'], arsenale: 2, cost: { metallo: 700, benzina: 240, cibo: 0 }, timeSec: 1500, boost: { unit: 'fanteria', atk: 1.2 } },
    fanteria_costo: { branch: 'armamenti', col: 3, row: 0, req: ['fanteria_danni'], arsenale: 3, cost: { metallo: 1490, benzina: 900, cibo: 400 }, timeSec: 5400, boost: { unit: 'fanteria', cost: 0.85 } },
    ricognitori: { branch: 'armamenti', col: 0, row: 1, req: [], arsenale: 1, cost: { metallo: 240, benzina: 80, cibo: 0 }, timeSec: 900, unit: 'ricognitori' },
    ricognitori_vita: { branch: 'armamenti', col: 1, row: 1, req: ['ricognitori'], arsenale: 2, cost: { metallo: 600, benzina: 200, cibo: 0 }, timeSec: 1500, boost: { unit: 'ricognitori', hp: 1.2 } },
    ricognitori_danni: { branch: 'armamenti', col: 2, row: 1, req: ['ricognitori_vita'], arsenale: 3, cost: { metallo: 1490, benzina: 900, cibo: 0 }, timeSec: 5400, boost: { unit: 'ricognitori', atk: 1.2 } },
    artiglieria: { branch: 'armamenti', col: 0, row: 2, req: [], arsenale: 2, cost: { metallo: 960, benzina: 320, cibo: 0 }, timeSec: 1800, unit: 'artiglieria' },
    artiglieria_vita: { branch: 'armamenti', col: 1, row: 2, req: ['artiglieria'], arsenale: 3, cost: { metallo: 1420, benzina: 700, cibo: 0 }, timeSec: 5400, boost: { unit: 'artiglieria', hp: 1.2 } },
    artiglieria_danni: { branch: 'armamenti', col: 2, row: 2, req: ['artiglieria_vita'], arsenale: 4, cost: { metallo: 2750, benzina: 1490, cibo: 0 }, timeSec: 12000, boost: { unit: 'artiglieria', atk: 1.2 } },
    corazzati: { branch: 'armamenti', col: 0, row: 3, req: [], arsenale: 3, cost: { metallo: 1910, benzina: 1180, cibo: 0 }, timeSec: 7200, unit: 'corazzati' },
    corazzati_vita: { branch: 'armamenti', col: 1, row: 3, req: ['corazzati'], arsenale: 4, cost: { metallo: 3100, benzina: 1700, cibo: 0 }, timeSec: 14400, boost: { unit: 'corazzati', hp: 1.2 } },
    corazzati_danni: { branch: 'armamenti', col: 2, row: 3, req: ['corazzati_vita'], arsenale: 5, cost: { metallo: 5550, benzina: 3100, cibo: 0 }, timeSec: 28800, boost: { unit: 'corazzati', atk: 1.2 } },
    genio: { branch: 'armamenti', col: 0, row: 4, req: [], arsenale: 3, cost: { metallo: 1600, benzina: 600, cibo: 600 }, timeSec: 5760, unit: 'genio' },
    genio_vita: { branch: 'armamenti', col: 1, row: 4, req: ['genio'], arsenale: 4, cost: { metallo: 2400, benzina: 1070, cibo: 1070 }, timeSec: 10800, boost: { unit: 'genio', hp: 1.2 } },
    genio_danni: { branch: 'armamenti', col: 2, row: 4, req: ['genio_vita'], arsenale: 5, cost: { metallo: 4850, benzina: 2050, cibo: 1350 }, timeSec: 25200, boost: { unit: 'genio', atk: 1.2 } },
    cannoniera: { branch: 'armamenti', col: 0, row: 5, req: [], arsenale: 4, cost: { metallo: 3450, benzina: 2050, cibo: 0 }, timeSec: 14400, unit: 'cannoniera' },
    cannoniera_vita: { branch: 'armamenti', col: 1, row: 5, req: ['cannoniera'], arsenale: 5, cost: { metallo: 4850, benzina: 2750, cibo: 0 }, timeSec: 21600, boost: { unit: 'cannoniera', hp: 1.2 } },
    cannoniera_danni: { branch: 'armamenti', col: 2, row: 5, req: ['cannoniera_vita'], arsenale: 6, cost: { metallo: 9050, benzina: 4850, cibo: 0 }, timeSec: 43200, boost: { unit: 'cannoniera', atk: 1.2 } },
    unica: { branch: 'armamenti', col: 0, row: 6, req: [], arsenale: 6, cost: { metallo: 12200, benzina: 6810, cibo: 2960 }, timeSec: 57600, unique: true },
    munizioni: { branch: 'armamenti', col: 0, row: 7, req: [], arsenale: 3, cost: { metallo: 2120, benzina: 1070, cibo: 0 }, timeSec: 8640, mods: { unitAttackMult: 1.15 } },
    corazze: { branch: 'armamenti', col: 1, row: 7, req: ['munizioni'], arsenale: 4, cost: { metallo: 4150, benzina: 1700, cibo: 1000 }, timeSec: 17280, mods: { unitHpMult: 1.1 } },
    ricognizione: { branch: 'armamenti', col: 0, row: 8, req: [], arsenale: 5, cost: { metallo: 5690, benzina: 3450, cibo: 0 }, timeSec: 28800, ability: 'ricognizione' },
    bombardamento: { branch: 'armamenti', col: 1, row: 8, req: ['ricognizione'], arsenale: 5, cost: { metallo: 7370, benzina: 4570, cibo: 0 }, timeSec: 36000, ability: 'bombardamento' },
    addestramento: { branch: 'esercito', col: 0, row: 9, req: [], tier: 1, cost: { metallo: 320, benzina: 160, cibo: 160 }, timeSec: 1800, mods: { unitHpMult: 1.15 } },
    elite: { branch: 'esercito', col: 1, row: 9, req: ['addestramento'], tier: 2, cost: { metallo: 1800, benzina: 1180, cibo: 1070 }, timeSec: 10800, mods: { unitCostMult: 0.85 } },
    assalto: { branch: 'esercito', col: 2, row: 9, req: ['elite'], tier: 3, cost: { metallo: 6810, benzina: 3170, cibo: 2890 }, timeSec: 34560, mods: { attackCostMult: 0.85 } },
    strade: { branch: 'logistica', col: 0, row: 10, req: [], tier: 1, cost: { metallo: 320, benzina: 240, cibo: 80 }, timeSec: 1800, mods: { flowSpeedMult: 1.25 } },
    rifornimenti: { branch: 'logistica', col: 1, row: 10, req: ['strade'], tier: 2, cost: { metallo: 1490, benzina: 1070, cibo: 1380 }, timeSec: 10800, mods: { startTroops: 40 } },
    ferrovie: { branch: 'logistica', col: 2, row: 10, req: ['rifornimenti'], tier: 3, cost: { metallo: 6250, benzina: 4010, cibo: 2330 }, timeSec: 34560, mods: { growthMult: 1.12 } },
    estrazione: { branch: 'economia', col: 0, row: 11, req: [], tier: 1, cost: { metallo: 240, benzina: 160, cibo: 240 }, timeSec: 1800, mods: { expeditionTimeMult: 0.75 } },
    industria: { branch: 'economia', col: 1, row: 11, req: ['estrazione'], tier: 2, cost: { metallo: 1910, benzina: 1070, cibo: 1070 }, timeSec: 10800, mods: { capitalTroopsMult: 1.5 } },
    pianificazione: { branch: 'economia', col: 2, row: 11, req: ['industria'], tier: 3, cost: { metallo: 5130, benzina: 2890, cibo: 4010 }, timeSec: 28800, mods: { prodMult: 1.4 } },
    trincee: { branch: 'difesa', col: 0, row: 12, req: [], tier: 1, cost: { metallo: 400, benzina: 80, cibo: 160 }, timeSec: 1800, mods: { ownedDefenseMult: 1.1 } },
    radar: { branch: 'difesa', col: 1, row: 12, req: ['trincee'], tier: 2, cost: { metallo: 1700, benzina: 1280, cibo: 600 }, timeSec: 10800, mods: { fogBonus: 2 } },
    fortezze: { branch: 'difesa', col: 2, row: 12, req: ['radar'], tier: 3, cost: { metallo: 7370, benzina: 2330, cibo: 1770 }, timeSec: 28800, mods: { bunkerMult: 1.4, ownedDefenseMult: 1.1 } },
    segnale: { branch: 'caduta', col: 0, row: 13, req: [], tier: 1, cost: { metallo: 240, benzina: 240, cibo: 240 }, timeSec: 2250, mods: { fogBonus: 2 } },
    frammenti: { branch: 'caduta', col: 1, row: 13, req: ['segnale'], tier: 2, cost: { metallo: 1600, benzina: 1280, cibo: 1180 }, timeSec: 10800, mods: { lootMult: 1.1 } },
    prototipo: { branch: 'caduta', col: 2, row: 13, req: ['frammenti'], tier: 3, cost: { metallo: 5690, benzina: 3450, cibo: 2890 }, timeSec: 28800, mods: { unitHpMult: 1.1 } },
    caduta: { branch: 'caduta', col: 3, row: 13, req: ['prototipo'], tier: 3, cost: { metallo: 9050, benzina: 5130, cibo: 4010 }, timeSec: 28800, mods: { growthMult: 1.08 } },
  } as Record<string, TechDef>,

  camera: {
    minZoom: 0.75,
    linksZoom: 30, // da qui (zoom massimo) si vedono i centri delle province e i collegamenti
    dotPx: 3, // pixel della carta in punti sullo schermo: fra 3 e 6 a ogni zoom (WorldMap; Nico, 28 novembre 2026: "la risoluzione deve essere la stessa da vicino e da lontano", poi "l'effetto pixelato era figo")
    maxZoom: 66, // Nico: si va 3 volte più vicino di prima; da 15 e da 33 livelli di puntini più fitti (WorldMap)
    startZoom: 8, // si vedono più province attorno alla partenza
    labelMinZoom: 5.5, // sotto questo zoom niente numeri di difesa
    dragThreshold: 8, // px schermo prima che un tap diventi trascinamento
  },
} as const;

export interface TechDef {
  branch: string;
  col: number;
  row: number;
  req: string[];
  arsenale?: number;
  tier?: number;
  cost: { metallo: number; benzina: number; cibo: number };
  timeSec: number;
  mods?: Record<string, number>;
  unit?: UnitType;
  ability?: AbilityType;
  unique?: boolean;
  boost?: { unit: UnitType; hp?: number; atk?: number; cost?: number }; // potenziamento di un reparto solo (Arsenale)
}

export type TileType = 'terra' | 'rovine';
export type WorkId = 'fabbrica' | 'bunker' | 'caserma' | 'ospedale' | 'radar' | 'porto' | 'aeroporto' | 'rifornimenti' | 'ferrovia' | 'contraerea' | 'raffineria' | 'fattoria' | 'citta';
export interface WorkDef {
  troops: number; cost: Record<Resource, number>; countStep?: number; timeMs: number; prodAdd: number; defenseMult: number; growthTiles: number; tech: string;
  heal?: number; vision?: number; coastal?: boolean; seaMult?: number; abilityCdMult?: number;
  supplyHub?: boolean; supplyRange?: number; makesCity?: boolean;
  railMult?: number; antiAir?: boolean; res?: Resource; prodMult?: number;
  maxLevel?: number; levelProd?: number[]; levelCostMult?: number; // livelli (fabbrica): produzione per livello, prezzo × per livello
}
export interface FrontDef {
  name: string; power: number; lootMult: number;
  aiGrowthMult: number; aiStartTroops: number; aiActChance: number; aiUnits: UnitType[]; aiUnitHpMult: number; aiDefenseMult: number;
  aiBunkers: number; aiBunkerEveryMs: number; graceMs: number; offensiveFirstMs: number; offensiveEveryMs: number; maxAiUnits: number;
  aiProvPerUnit?: number; // una pedina in più ogni tante province (senza: units.aiProvPerUnit)
  // sandbox difficile (4 dicembre 2026): anche chi è più debole di te può dichiararti guerra, e la coalizione contro di te
  // parte prima (rispetto all'impero più grande e con meno province); senza = BALANCE.coalition
  warOnStronger?: boolean; coalitionRatio?: number; coalitionMin?: number;
  // sandbox Easy (feedback del 15 dicembre 2026, "too hard and i'm playing on easy": un impero dichiarava guerra a chi aveva una
  // provincia sola appena finita la tregua e lo eliminava in 5 secondi): probabilità di guerra × warChanceMult, e la tua
  // debolezza conta al massimo warWeakCap (senza: 3)
  warChanceMult?: number; warWeakCap?: number;
  aiDistance: [number, number]; // passi esagonali tra te e gli imperi alla partenza (fronti duri: vicini)
}
export type Terrain = 'pianura' | 'colline' | 'montagne' | 'deserto';
export interface TerrainDef { defense: number; growth: number; move: number; res: Resource; perMin: number }
export type Resource = 'metallo' | 'benzina' | 'cibo';
export type UnitType = 'fanteria' | 'ricognitori' | 'artiglieria' | 'corazzati' | 'genio' | 'cannoniera' | 'legionari' | 'guardia' | 'prototipo' | 'infiltrati';
export type AbilityType = 'ricognizione' | 'bombardamento';
export type CivId = 'republica' | 'imperium' | 'aristocrazia' | 'cabal';
export type CampaignId = 'breve' | 'standard' | 'lunga';
