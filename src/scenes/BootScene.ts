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
    preloadImages(this, true); // solo titolo e intro: il resto lo scarica il titolo in sottofondo
    preloadIcons(this);
    preloadLineIcons(this);
    // la scritta di caricamento della pagina (index.html) segue le foto, e sparisce quando si apre la prima schermata
    const msg = document.getElementById('msg');
    this.load.on('progress', (v: number) => { if (msg) msg.textContent = `LOADING ${Math.round(v * 100)}%`; });
  }

  async create() {
    document.getElementById('msg')?.remove();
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
    // l'intro una volta sola in questo browser (Nico, 1 dicembre 2026: "ogni volta che si carica la pagina viene mostrata l'intro")
    let seen = false;
    try { seen = localStorage.getItem('aa-intro-seen') === '1'; } catch { /* senza storage: si mostra */ }
    if (seed || first || seen) this.scene.start('Title', d);
    else {
      try { localStorage.setItem('aa-intro-seen', '1'); } catch { /* niente */ }
      this.scene.start('Intro', { key: 'Title', data: d });
    }
  }
}
