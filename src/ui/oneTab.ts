// Una scheda sola (Nico, 2 dicembre 2026: "avviso due schede"): il salvataggio sta nel browser e due schede aperte si
// sovrascrivevano a vicenda. L'ultima aperta comanda; le altre si fermano con un avviso e PLAY HERE la ricarica (così riparte
// dal salvataggio più recente) e diventa lei quella attiva.
import type Phaser from 'phaser';
import { FONT } from './style';
import { silenceAudio } from '../audio/engine';

const me = Math.random().toString(36).slice(2);

export function oneTab(game: Phaser.Game) {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel('archeon-tab');
  ch.onmessage = (e: MessageEvent<{ claim?: string }>) => {
    if (!e.data?.claim || e.data.claim === me || document.getElementById('one-tab')) return;
    game.loop.sleep(); // niente più aggiornamenti né salvataggi da questa scheda
    silenceAudio();
    const wrap = document.createElement('div');
    wrap.id = 'one-tab';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(5,9,14,0.92);color:#f2f5f7;'
      + `font-family:${FONT};display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;`;
    const box = document.createElement('div');
    box.style.cssText = 'width:min(420px,100%);';
    const h = document.createElement('div');
    h.textContent = 'OPEN IN ANOTHER TAB';
    h.style.cssText = 'font-size:18px;font-weight:700;letter-spacing:2px;margin-bottom:10px;';
    const p = document.createElement('div');
    p.textContent = 'Archeon is running in another tab or window. Only one can play at a time, so your progress is not overwritten.';
    p.style.cssText = 'font-size:15px;line-height:1.45;color:#b9c4cc;';
    const b = document.createElement('button');
    b.textContent = 'PLAY HERE';
    b.style.cssText = `display:block;width:100%;min-height:48px;margin-top:18px;font-family:${FONT};font-size:16px;font-weight:700;`
      + 'letter-spacing:2px;cursor:pointer;background:#f2f5f7;color:#0b1622;border:none;';
    b.onclick = () => location.reload();
    box.append(h, p, b);
    wrap.append(box);
    document.body.append(wrap);
  };
  ch.postMessage({ claim: me });
}
