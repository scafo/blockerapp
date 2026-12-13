// Eventi stile Reigns: testo + 2 scelte con effetti. Contenuti in src/data/events.json.
import type { Resource, UnitType } from '../config/balance';
import data from '../data/events.json';

export interface EventEffects {
  troops?: number;
  loot?: Partial<Record<Resource, number>>;
  unit?: UnitType; // pedina gratuita
  growth?: { mult: number; durationMs: number }; // crescita truppe temporanea
  timeBonusMs?: number; // tempo in più per la campagna
  // rapporti del radar (Nico: vantaggi veri)
  focus?: number; // provincia da inquadrare
  alert?: { from: number; to: number }; // freccia sulla carta: armata nemica (casella) verso la tua provincia (casella)
  weak?: number; // provincia nemica sguarnita: per un minuto prenderla costa la metà
  guard?: number; // tua provincia minacciata: difesa ×1,5 per 90 s (rapporto d'attacco del radar)
  // ultimatum e resa (ricerca 13 dicembre 2026, richiesta dei giocatori): guerra subito, cedere la provincia chiesta,
  // annettere l'impero arreso o fare pace coi danni di guerra
  diplo?: { f: number; act: 'war' | 'cede' | 'annex' | 'peace'; p?: number };
}

export interface EventChoice {
  label: string;
  effects: EventEffects;
  result: string;
  chance?: number; // probabilità di `effects`; altrimenti `fail`
  fail?: EventEffects;
  failResult?: string;
}

export interface GameEvent {
  id: string;
  rare: boolean;
  text: string;
  left: EventChoice;
  right: EventChoice;
  until?: number; // rapporti del radar: scadono (tempo di gioco), poi spariscono dal RADAR
  img?: string; // immagine della carta (se no `ev-<id>`): i rapporti del radar ne scelgono una fra più
}

export const EVENTS = data as GameEvent[];
