// Notifiche locali nell'app (Nico, 13 dicembre 2026: App Store, regola 4.2 "serve qualcosa che una pagina web non ha"):
// quando finisce un lavoro della base (cantiere, ricerca, spedizione) il telefono avvisa anche ad app chiusa. Niente server:
// a ogni salvataggio si cancellano le vecchie e si programmano quelle dei lavori ancora in corso. Solo nelle app native.
import { Capacitor } from '@capacitor/core';
import { onProfileSaved, type Profile } from '../save/storage';
import buildings from '../data/buildings.json';

type Job = { id: number; at: number; title: string; body: string };

const IDS = { construction: 1, research: 2, expedition: 3 };

function jobs(p: Profile, now: number): Job[] {
  const out: Job[] = [];
  const B = buildings as Record<string, { name?: string }>;
  if (p.construction && p.construction.until > now)
    out.push({ id: IDS.construction, at: p.construction.until, title: 'Construction complete', body: `${B[p.construction.id]?.name ?? 'Your room'} is ready. Come back to the base.` });
  if (p.research && p.research.until > now)
    out.push({ id: IDS.research, at: p.research.until, title: 'Research complete', body: 'The Laboratory finished its study. Pick the next one.' });
  if (p.expedition && p.expedition.until > now)
    out.push({ id: IDS.expedition, at: p.expedition.until, title: 'Extraction team is back', body: 'Your team returned with metal, fuel and food.' });
  return out;
}

let last = '';
let asked = false;

async function schedule(p: Profile) {
  const list = jobs(p, Date.now());
  const key = list.map((j) => `${j.id}:${j.at}`).join();
  if (key === last) return; // niente di nuovo da programmare
  last = key;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  // il permesso si chiede la prima volta che parte un lavoro, non all'apertura dell'app
  if (list.length && !asked) {
    asked = true;
    const s = await LocalNotifications.checkPermissions();
    if (s.display === 'prompt' || s.display === 'prompt-with-rationale') await LocalNotifications.requestPermissions();
  }
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  if (!list.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await LocalNotifications.schedule({ notifications: list.map((j) => ({ id: j.id, title: j.title, body: j.body, schedule: { at: new Date(j.at), allowWhileIdle: true } })) });
}

export function installJobNotifications() {
  if (!Capacitor.isNativePlatform()) return;
  onProfileSaved((p) => void schedule(p).catch(() => undefined));
}
