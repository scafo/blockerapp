// Carte della sandbox (Nico, 26 novembre 2026: "mappe più specifiche nel sandbox, tipo Europa o i continenti, che puoi giocare
// solo quelli"): ogni carta è un riquadro di longitudini e latitudini con la sua griglia. La griglia ha più o meno le stesse
// caselle del mondo intero (~590.000), così pedine, nebbia e prestazioni restano uguali, ma su una zona più piccola: le
// province sono molto più fitte. La carta si sceglie prima della partita (setRegion) e vale finché non se ne sceglie un'altra.
import { BALANCE } from '../config/balance';
import { setGrid } from './hexGrid';
import { setProjection } from './projection';

export type MapId = 'world' | 'europa' | 'america' | 'sudamerica' | 'africa' | 'asia' | 'mediterraneo';

export interface RegionDef {
  id: MapId;
  name: string;
  lonMin: number; lonMax: number; latMin: number; latMax: number;
  cols: number; rows: number; // proporzioni del riquadro in Mercatore (larghezza / altezza come la griglia)
  provinces: number; // province circa (scripts/build-map.ts)
  countries?: string[]; // nazioni della carta (nomi di Natural Earth); le altre restano mare
}

const W = BALANCE.map;

export const REGIONS: Record<MapId, RegionDef> = {
  world: { id: 'world', name: 'World', lonMin: -180, lonMax: 180, latMin: W.latMin, latMax: W.latMax, cols: W.cols, rows: W.rows, provinces: 17_700 },
  // Europa fino agli Urali, col Caucaso e la Turchia; il Nord Africa resta mare
  europa: {
    id: 'europa', name: 'Europe', lonMin: -25, lonMax: 60, latMin: 33, latMax: 71.5, cols: 792, rows: 742, provinces: 9000,
    countries: ['Albania', 'Andorra', 'Armenia', 'Austria', 'Azerbaijan', 'Belarus', 'Belgium', 'Bosnia and Herz.', 'Bulgaria', 'Croatia',
      'Cyprus', 'N. Cyprus', 'Czechia', 'Denmark', 'Estonia', 'Faeroe Is.', 'Finland', 'France', 'Georgia', 'Germany', 'Greece', 'Guernsey',
      'Hungary', 'Iceland', 'Ireland', 'Isle of Man', 'Italy', 'Jersey', 'Kosovo', 'Latvia', 'Liechtenstein', 'Lithuania', 'Luxembourg',
      'Macedonia', 'Malta', 'Moldova', 'Monaco', 'Montenegro', 'Netherlands', 'Norway', 'Poland', 'Portugal', 'Romania', 'Russia',
      'San Marino', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'Turkey', 'Ukraine', 'United Kingdom', 'Vatican', 'Åland'],
  },
  // America del Nord e centrale, Caraibi compresi (le due Americhe insieme sono troppo alte per una carta larga). Sotto una fascia
  // di mare in più (Nico, 29 novembre 2026: "lascia un bordino di mare sotto, è proprio al limite del bordo"): da 7° a 1°
  america: {
    id: 'america', name: 'North America', lonMin: -170, lonMax: -50, latMin: 1, latMax: 72, cols: 764, rows: 769, provinces: 9000,
    countries: ['United States of America', 'Canada', 'Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica',
      'Panama', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Rep.', 'Puerto Rico', 'Bahamas', 'Bermuda', 'Cayman Is.', 'Turks and Caicos Is.',
      'Trinidad and Tobago', 'Barbados', 'Grenada', 'St. Vin. and Gren.', 'Saint Lucia', 'Dominica', 'Antigua and Barb.', 'St. Kitts and Nevis',
      'Montserrat', 'Anguilla', 'British Virgin Is.', 'U.S. Virgin Is.', 'St-Martin', 'Sint Maarten', 'St-Barthélemy', 'Aruba', 'Curaçao',
      'St. Pierre and Miquelon'],
  },
  // carte nuove (Nico, 29 novembre 2026: "le principali che si fanno in giochi così, Sud America, l'Asia"), con un bordo di mare
  // attorno: Sud America con Panama
  sudamerica: {
    id: 'sudamerica', name: 'South America', lonMin: -93, lonMax: -26, latMin: -57, latMax: 14, cols: 637, rows: 921, provinces: 9000,
    countries: ['Argentina', 'Bolivia', 'Brazil', 'Chile', 'Colombia', 'Ecuador', 'Falkland Is.', 'Guyana', 'Panama', 'Paraguay', 'Peru', 'Suriname',
      'Trinidad and Tobago', 'Uruguay', 'Venezuela'],
  },
  // Africa, Madagascar compreso; il Medio Oriente sta nella carta dell'Asia
  africa: {
    id: 'africa', name: 'Africa', lonMin: -20, lonMax: 56, latMin: -37, latMax: 38, cols: 691, rows: 850, provinces: 9000,
    countries: ['Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cameroon', 'Central African Rep.', 'Chad', 'Congo', "Côte d'Ivoire",
      'Dem. Rep. Congo', 'Djibouti', 'Egypt', 'Eq. Guinea', 'Eritrea', 'Ethiopia', 'Gabon', 'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Kenya', 'Lesotho',
      'Liberia', 'Libya', 'Madagascar', 'Malawi', 'Mali', 'Mauritania', 'Morocco', 'Mozambique', 'Namibia', 'Niger', 'Nigeria', 'Rwanda', 'S. Sudan',
      'Senegal', 'Sierra Leone', 'Somalia', 'Somaliland', 'South Africa', 'Sudan', 'Tanzania', 'Togo', 'Tunisia', 'Uganda', 'W. Sahara', 'Zambia',
      'Zimbabwe', 'eSwatini'],
  },
  // Asia dal Medio Oriente al Giappone, con tutta la terra del riquadro (Nico, 29 novembre 2026: "ci deve essere tutta la terra"):
  // anche la Siberia del sud e il Corno d'Africa
  asia: {
    id: 'asia', name: 'Asia', lonMin: 25, lonMax: 150, latMin: -12, latMax: 56, cols: 891, rows: 659, provinces: 9000,
  },
  // Europa e tutto il Mediterraneo (Nico, 29 novembre 2026: "l'impero romano, tutto il Mediterraneo, il margine in più"): la carta
  // degli scenari storici, con tutta la terra del riquadro e mare attorno dove la costa arriva al bordo
  mediterraneo: {
    id: 'mediterraneo', name: 'Europe and the Mediterranean', lonMin: -28, lonMax: 62, latMin: 20, latMax: 72, cols: 733, rows: 801, provinces: 11000,
  },
};

let cur: RegionDef = REGIONS.world;

/** Carta in uso. */
export const region = (): RegionDef => cur;

/** Sceglie la carta: griglia, proiezione e confini del riquadro (BALANCE.map) cambiano insieme. */
export function setRegion(id: MapId) {
  const r = REGIONS[id] ?? REGIONS.world;
  cur = r;
  Object.assign(BALANCE.map, { cols: r.cols, rows: r.rows, latMin: r.latMin, latMax: r.latMax, lonMin: r.lonMin, lonMax: r.lonMax });
  setProjection(r.latMin, r.latMax);
  setGrid(r.cols, r.rows);
}
