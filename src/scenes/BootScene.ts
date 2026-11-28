import Phaser from 'phaser';
import { missionLoad } from '../game/camp';
import { loadProfile } from '../save/storage';
import { restoreIfEmpty, requestPersistence } from '../save/backup';
import { preloadImages } from '../ui/images';
import { preloadIcons } from '../ui/icons';
import { preloadLineIcons } from '../ui/lineIcons';
import type { LoadData } from './LoadScene';
import { takeResume } from '../save/devResume';

/** Carica le immagini e passa alla schermata di caricamento, che calcola terre e nazioni e apre la prima scena. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    preloadImages(this);
    preloadIcons(this);
    preloadLineIcons(this);
  }

  async create() {
    this.cameras.main.setBackgroundColor(0x000000);
    const g = this.add.graphics().fillStyle(0xffffff).fillRect(0, 0, 6, 6);
    g.generateTexture('dot', 6, 6).destroy();
    requestPersistence(); // chiede al browser di non svuotare lo storage senza avviso (non bloccante)
    await restoreIfEmpty(); // localStorage vuoto: prova a ripristinare da IndexedDB prima di decidere "prima run"
    // ?seed=... salta l'accampamento e apre subito quella mappa (test e rivincite condivise)
    const seed = new URLSearchParams(location.search).get('seed');
    const first = loadProfile().runs === 0; // prima volta: subito in azione (run guidata)
    // sviluppo: Vite ha ricaricato la pagina per una modifica al codice → si riprende la partita di prima, senza schermate
    const resume = await takeResume();
    if (resume) {
      this.registry.set('resume', resume);
      this.scene.start('Load', { boot: true, quick: true, next: 'Run', data: { seed: resume.seed } } as LoadData);
      return;
    }
    // prima volta: la prima missione della campagna, che fa da guida (Nico, 28 novembre 2026)
    const d: LoadData = seed ? { boot: true, next: 'Run', data: { seed } } : first ? { boot: true, ...missionLoad(loadProfile()) } : { boot: true, next: 'Camp' };
    // intro con le finestre solo entrando nella home (non nella run guidata né con ?seed=)
    if (seed || first) this.scene.start('Title', d);
    else this.scene.start('Intro', { key: 'Title', data: d });
  }
}
