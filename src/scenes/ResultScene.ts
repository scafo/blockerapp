import { music } from '../audio/music';
import { gameCenterMatch } from '../online/gameCenter';
import { premiumOn, signedEmail } from '../online/premium';
import { loadDailyBoard, submitDaily } from '../online/daily';
import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { PALETTE } from '../config/palette';
import bulletins from '../data/bulletins.json';
import { RESOURCES, RESOURCE_INFO, bagTotal } from '../game/resources';
import { missionLoad, stashCap, type RunOptions } from '../game/camp';
import { randomSeed } from '../map/rng';
import { CHAPTERS, MISSIONS, chapterOf, missionById } from '../game/mission';
import { applyRunResult, type RunResult } from '../game/progress';
import type { RunSummary } from '../game/RunState';
import { matchXp, rankOf } from '../game/rank';
import { loadProfile, type Profile } from '../save/storage';
import { profileStore } from '../save/profileStore';
import { analytics } from '../analytics/analytics';
import { Button } from '../ui/Button';
import { OPS, body, caps, icon, keyCap, label, panel, pips, resIcon, resPhoto, rule, tech } from '../ui/ops';
import { uiCamera, view } from '../ui/screen';
import { civImage, coverImage, fade, preloadImages } from '../ui/images';

const TITLES: Record<RunSummary['outcome'], string> = {
  victory: 'Victory',
  retreat: 'Retreat',
  eliminated: 'Eliminated',
  timeout: 'End of operations',
};

const REASONS = { map: 'The three rival empires have fallen', time: 'The most provinces at the end of the campaign', tutorial: 'The first piece of the world is yours', dominance: 'Twice the provinces of the strongest empire, held for a minute', share: 'Eighty percent of the world is yours', mission: 'Mission objective complete' };

/** Rapporto di fine campagna: a sinistra l'esito e la campagna, a destra il bottino portato a casa con le foto, in basso
 *  a destra TORNA ALLA BASE e la rivincita. Dal 29 novembre 2026 nello stile di Halo (Nico): esito in maiuscolo spaziato
 *  grande, numeri in riquadri di vetro, tasti della tastiera accanto alle azioni (Invio, R). */
const APPLIED = new WeakMap<RunSummary, { lostCap: number; unlocked: number }>(); // risultati già assegnati (per ridisegnare)
const DAILY_SENT = new WeakSet<RunSummary>(); // Fronte del Giorno: risultato già mandato (per ridisegnare)
const XP_GAIN = new WeakMap<RunSummary, number>(); // esperienza della partita, per ridisegnare dopo un ridimensionamento

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  preload() {
    preloadImages(this); // foto dei menu tolte durante la partita: tornano qui (solo quelle mancanti)
  }

  create(sum: RunSummary) {
    uiCamera(this);
    music.setMode('hq'); // dopo la campagna la musica torna quella della base
    const profile = loadProfile();
    // finestra ridimensionata: si ridisegna con gli stessi numeri, il bottino non si assegna una seconda volta (Nico, 2 dicembre
    // 2026: "il layout si deve adattare se muovo o ridimensiono la pagina")
    const again = APPLIED.get(sum);
    // sandbox: partita libera, il profilo non cambia (niente bottino, registro, fronti)
    const res = again ?? (sum.sandbox ? { lostCap: 0, unlocked: -1 } : applyRunResult(profile, sum, Date.now())), { lostCap, unlocked } = res;
    if (!again) {
      APPLIED.set(sum, res);
      if (!sum.tutorial) gameCenterMatch(sum.maxProvinces, sum.outcome === 'victory'); // app iOS: classifica e trofei
      if (!sum.tutorial) {
        profile.played = (profile.played ?? 0) + 1; // la home toglie PLAY NOW
        XP_GAIN.set(sum, matchXp(sum));
        profile.xp = (profile.xp ?? 0) + matchXp(sum); // Grado del Comandante (merito)
        profile.rank = rankOf(profile.xp).i;
      }
      profileStore.save(profile);
      analytics.runEnd(sum.outcome, sum.reason, sum.maxTiles, sum.timeMs, sum.seed);
      analytics.resources('source', sum.kept, 'run', sum.outcome);
    }
    const onResize = () => this.scene.restart(sum);
    this.scale.once('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    if (sum.mission && missionById(sum.mission.id)) return this.missionReport(sum, res, profile);

    const { width, height } = view(this);
    this.cameras.main.setBackgroundColor(PALETTE.inchiostro);
    // fondo: la potenza in vittoria, la colonna in ritirata nella sconfitta (Nico, 30 novembre 2026: "un'immagine della
    // sconfitta fatta meglio"), altrimenti la foto del fronte dove si è combattuto
    const lost = sum.outcome === 'retreat' || sum.outcome === 'eliminated';
    const bg = sum.outcome === 'victory' ? civImage(sum.civ) : lost && this.textures.exists('end-sconfitta') ? 'end-sconfitta'
      : this.textures.exists(`front-${sum.front + 1}`) ? `front-${sum.front + 1}` : 'load-nave';
    coverImage(this, bg, 0, 0, width, height, 0.45).setTint(0xb8c4d0);
    this.add.rectangle(0, 0, width, height, 0x05080d, bg === 'end-sconfitta' ? 0.12 : 0.35).setOrigin(0); // la colonna in ritirata si vede
    fade(this, 0, 0, width * 0.62, height, 0x05070a, 0.85, 0, 'h');
    fade(this, 0, height * 0.6, width, height * 0.4, 0x05070a, 0, 0.8);
    const n0 = this.children.list.length; // tutto quello che segue si centra in verticale alla fine
    const g = this.add.graphics();
    const M = Math.max(48, width * 0.04), L = M, R = width - M;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const civName = sum.civ.charAt(0).toUpperCase() + sum.civ.slice(1);
    const camp = { breve: 'Short', standard: 'Standard', lunga: 'Long' }[sum.campaign] ?? sum.campaign;

    // sinistra: di che campagna si parla (testo semplice, non riquadri che sembrano tasti), esito grande, una frase, due numeri
    let y = M + 8;
    caps(this, L, y, `Report from the front, No. ${profile.runs}`, 12, 0xaeb8c0, '600');
    label(this, L, y + 22, sum.sandbox ? `Sandbox, ${BALANCE.difficulty[sum.front]?.name ?? ''}, ${civName}` : `Front ${roman[sum.front]}, ${BALANCE.fronts[sum.front].name}, ${civName}, ${camp}`, OPS.body, 11);
    y += 62;
    const tone = sum.outcome === 'victory' ? OPS.gain : sum.outcome === 'retreat' ? PALETTE.allerta : sum.outcome === 'eliminated' ? OPS.loss : OPS.label;
    const colW = Math.min(560, width * 0.42);
    const title = caps(this, L - 3, y, TITLES[sum.outcome], 64, tone === OPS.label ? OPS.text : tone, '700').setWordWrapWidth(colW + 200).setShadow(0, 2, '#000000', 12, true, true);
    this.tweens.add({ targets: title, alpha: { from: 0, to: 1 }, x: { from: L - 15, to: L - 3 }, duration: 380, ease: 'Quad.easeOut' });
    y += title.height + 6;
    const lines = bulletins[sum.outcome];
    const reason = sum.reason ? `${REASONS[sum.reason]}. ` : '';
    const bul = body(this, L, y, reason + lines[Math.floor(Math.random() * lines.length)], 16, OPS.body, colW);
    y += bul.height + 30;
    const sec = Math.floor(sum.timeMs / 1000);
    ([['Provinces', `${sum.maxProvinces}`], ['Duration', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`]] as [string, string][]).forEach(([k, v], i) => {
      const bx = L + i * 186; // ogni numero nel suo riquadro di vetro (Halo)
      panel(g, bx, y, 170, 78, 0.8);
      caps(this, bx + 14, y + 12, k, 11, 0xaeb8c0, '600');
      tech(this, bx + 14, y + 30, v, 32);
    });
    y += 98;
    // Grado del Comandante: nome, barra verso il prossimo e l'esperienza di questa partita (sale anche perdendo)
    const gain = XP_GAIN.get(sum) ?? 0;
    if (gain) {
      const rk = rankOf(profile.xp ?? 0), bw = 356;
      panel(g, L, y, bw, 70, 0.8);
      caps(this, L + 14, y + 12, 'Commander rank', 11, 0xaeb8c0, '600');
      tech(this, L + 14, y + 28, rk.name, 22);
      label(this, L + bw - 14, y + 20, `+${gain} XP`, OPS.gain, 12).setOrigin(1, 0.5);
      label(this, L + bw - 14, y + 40, rk.need === null ? 'highest rank' : `${rk.into} / ${rk.need} to ${rk.next}`, OPS.label, 10).setOrigin(1, 0.5);
      pips(g, L + 14, y + 58, bw - 28, 6, rk.need === null ? 1 : rk.into / rk.need, OPS.text);
      y += 90;
    }
    if (unlocked > 0) {
      label(this, L, y, `New front unlocked, ${roman[unlocked]}, ${BALANCE.fronts[unlocked].name}`, OPS.gain, 11);
      y += 30;
    }
    const leftEnd = y;

    // destra: il bottino portato a casa, grande, con le foto delle risorse
    const panW = Math.min(520, R - L - colW - 60), panX = R - panW, ip = 24;
    let py = M + 62; // alto come l'esito a sinistra
    const items: (() => void)[] = [];
    const top = py;
    py += ip;
    const hy = py;
    items.push(() => caps(this, panX + ip, hy, 'Brought home', 12, 0xc9d1d6, '600'));
    py += 26;
    const cw = (panW - 2 * ip) / 3, cy = py;
    items.push(() => RESOURCES.forEach((r, i) => {
      const x = panX + ip + i * cw + cw / 2;
      resPhoto(this, r, x, cy + 44, 84);
      tech(this, x, cy + 106, `+${sum.kept[r]}`, 30, sum.kept[r] ? OPS.text : OPS.label).setOrigin(0.5);
      label(this, x, cy + 132, RESOURCE_INFO[r].name, OPS.label, 10).setOrigin(0.5);
      // raccolti in campagna, se diversi da quelli portati a casa
      if (sum.kept[r] !== sum.backpack[r]) label(this, x, cy + 150, `gathered ${sum.backpack[r]}`, OPS.label, 9).setOrigin(0.5);
    }));
    py += 172;
    // perché è cambiato: una riga per voce
    const mods: [string, string, number][] = [];
    if (sum.outcome === 'victory') mods.push(['Victory bonus', `+${Math.round(BALANCE.victory.bonus * 100)}%`, OPS.gain]);
    if (sum.feePct) mods.push([sum.outcome === 'retreat' ? 'Retreat fee' : 'Eliminated', `−${sum.feePct}%`, OPS.loss]);
    if (bagTotal(sum.stake) > 0) {
      const gm = Math.round(sum.gainMult * 100) / 100;
      if (gm !== 1) mods.push(['Gain over the stake', `×${String(gm)}`, OPS.gain]);
      if (sum.stakeLossPct) mods.push(['Stake lost', `−${sum.stakeLossPct}%`, OPS.loss]);
    }
    if (mods.length) {
      const ry = py;
      items.push(() => rule(g, panX + ip, panX + panW - ip, ry));
      py += 10;
      for (const [k, v, c] of mods) {
        const my = py;
        items.push(() => {
          body(this, panX + ip, my + 14, k, 14, OPS.body).setOrigin(0, 0.5);
          tech(this, panX + panW - ip, my + 14, v, 18, c).setOrigin(1, 0.5);
        });
        py += 30;
      }
    }
    // il Deposito dopo la campagna, piccolo
    const dyy = py + 8, st = profile.stash;
    items.push(() => {
      rule(g, panX + ip, panX + panW - ip, dyy);
      label(this, panX + ip, dyy + 18, 'In the Depot now', OPS.label, 10).setOrigin(0, 0.5);
      let dx = panX + panW - ip;
      for (const r of [...RESOURCES].reverse()) {
        const t = label(this, dx, dyy + 18, `${st[r]}`, OPS.body, 11).setOrigin(1, 0.5);
        resIcon(this, r, t.x - t.width - 10, dyy + 18, 14);
        dx = t.x - t.width - 28;
      }
    });
    py += 40;
    if (lostCap) {
      const ly = py;
      items.push(() => body(this, panX + ip, ly, `Depot full: lost ${lostCap} (capacity ${stashCap(profile)})`, 12, OPS.loss, panW - 2 * ip));
      py += 24;
    }
    py += ip;
    panel(g, panX, top, panW, py - top);
    items.forEach((f) => f());

    // tasti sotto il bottino, larghi come il riquadro: tornare alla home sopra (azione principale), sotto rivincita e replay
    const bh = 56, gap = 12, by = py + 20, half = (panW - gap) / 2;
    // tasto grande = la prossima partita (ricerca 13 dicembre 2026, scelta di Nico "PLAY AGAIN"): sandbox nuova con le stesse
    // scelte, o rivincita sulla stessa carta; BACK TO HOME scende tra i tasti piccoli. Multiplayer e partita guidata: la home.
    const home = () => this.scene.start('Title', { next: 'Camp' });
    const lastSb = sum.sandbox ? this.registry.get('lastSandbox') as RunOptions | null : null;
    const playNext: (() => void) | null = sum.tutorial ? null : lastSb ? () => {
      analytics.design(['run', 'ancora', sum.outcome]);
      this.scene.start('Load', { next: 'Run', data: { seed: lastSb.sandbox?.scenario || lastSb.sandbox?.daily ? sum.seed : randomSeed(), opts: lastSb } }); // scenario e Fronte del Giorno: stessa carta
    } : !sum.sandbox ? () => {
      analytics.design(['run', 'rivincita', sum.outcome]); // % rivincita dopo una sconfitta
      this.scene.start('Load', { next: 'Run', data: { seed: sum.seed } });
    } : null;
    const main = new Button(this, playNext ? (lastSb ? 'PLAY AGAIN' : 'REMATCH: SAME MAP') : 'BACK TO HOME', panW, bh, playNext ?? home, 16).setPrimary();
    main.setPosition(panX, by);
    keyCap(this, panX - 46, by + bh / 2, 'Enter', 20); // accanto al tasto, a sinistra: la scritta resta libera
    this.input.keyboard?.once('keydown-ENTER', playNext ?? home);
    const row: Button[] = [];
    if (playNext) row.push(new Button(this, 'BACK TO HOME', half, bh, home, 13)); // in home, non nella base (Nico)
    // replay e cronologia della partita (Nico, 27 novembre 2026)
    const replay = this.registry.get('replay');
    if (replay && !sum.tutorial) row.push(new Button(this, 'REPLAY AND CHRONICLE', row.length ? half : panW, bh, () => this.scene.launch('Replay', replay), 13));
    row.forEach((b, i) => b.setPosition(panX + i * (half + gap), by + bh + gap));
    const rightEnd = by + bh + (row.length ? gap + bh : 0);

    // esito e bottino centrati in verticale nello schermo
    const top0 = M + 8, dy = Math.max(0, (height - (Math.max(leftEnd, rightEnd) - top0)) / 2 - top0);
    for (const o of this.children.list.slice(n0)) (o as unknown as { y: number }).y += dy;
    // Fronte del Giorno: record e classifica (con l'account), poi le prime 5 e la tua posizione sotto l'esito
    const day = lastSb?.sandbox?.daily;
    if (day) {
      const first = !DAILY_SENT.has(sum);
      DAILY_SENT.add(sum);
      void (first ? submitDaily(day, sum.maxProvinces, sum.outcome === 'victory') : Promise.resolve()).then(() => loadDailyBoard(day)).then((rows) => {
        if (!this.sys.isActive()) return;
        let ly = leftEnd + dy;
        caps(this, L, ly, 'Daily front ranking', 11, 0xaeb8c0, '600');
        ly += 22;
        if (!rows) { label(this, L, ly, 'Ranking offline', OPS.label, 11); return; }
        const top = rows.filter((r) => r.pos <= 5), me = rows.find((r) => r.me);
        for (const r of [...top, ...(me && me.pos > 5 ? [me] : [])]) {
          label(this, L, ly, `${r.pos}. ${r.clan ? `[${r.clan}] ` : ''}${r.name}`, r.me ? OPS.gain : OPS.body, 12);
          label(this, L + 300, ly, `${r.provinces}`, r.me ? OPS.gain : OPS.body, 12).setOrigin(1, 0);
          ly += 20;
        }
        if (!me) label(this, L, ly + 4, rows.length ? 'Sign in to enter the ranking' : 'Sign in and be the first in the ranking', OPS.label, 11);
      }).catch(() => undefined);
    }
    // account al momento giusto (ricerca 13 dicembre 2026: solo il 3% fa un account): dopo una vittoria, se non sei entrato,
    // un tasto sotto gli altri porta al Profilo, dove si entra con Google o col codice via email
    if (sum.outcome === 'victory' && !sum.tutorial && premiumOn) void signedEmail().then((email) => {
      if (email || !this.sys.isActive()) return;
      new Button(this, 'KEEP YOUR PROGRESS: SIGN IN', panW, bh, () => {
        analytics.design(['account', 'vittoria']);
        this.scene.start('Camp', { open: 'profilo' });
      }, 13).setPosition(panX, rightEnd + gap + dy);
    }).catch(() => undefined);
  }

  /** Rapporto di una missione della campagna (Nico, 28 novembre 2026): capitolo e missione, esito grande, i tre obiettivi con
   *  la spunta, ricompensa e bottino a destra, PROSSIMA MISSIONE (Invio) o RIPROVA (R). */
  private missionReport(sum: RunSummary, res: RunResult, profile: Profile) {
    const { width, height } = view(this), S = sum.mission!, M = missionById(S.id)!, ch = chapterOf(S.id)!;
    const win = sum.outcome === 'victory', k = MISSIONS.indexOf(M), next = win ? MISSIONS[k + 1] ?? null : null;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'], ci = CHAPTERS.indexOf(ch), mi = ch.missions.indexOf(M);
    this.cameras.main.setBackgroundColor(PALETTE.inchiostro);
    coverImage(this, this.textures.exists(M.image) ? M.image : 'load-nave', 0, 0, width, height, 0.45).setTint(0xb8c4d0);
    this.add.rectangle(0, 0, width, height, 0x05080d, 0.35).setOrigin(0);
    fade(this, 0, 0, width * 0.62, height, 0x05070a, 0.85, 0, 'h');
    fade(this, 0, height * 0.6, width, height * 0.4, 0x05070a, 0, 0.8);
    const g = this.add.graphics(), Mg = Math.max(48, width * 0.04), L = Mg, R = width - Mg, colW = Math.min(560, width * 0.42);
    let y = Mg + 8;
    caps(this, L, y, `Chapter ${roman[ci]}, ${ch.title}`, 12, 0xaeb8c0, '600');
    label(this, L, y + 22, `Mission ${mi + 1} of ${ch.missions.length}, ${M.title}, ${M.place}`, OPS.body, 11);
    y += 62;
    const tone = win ? OPS.gain : sum.outcome === 'eliminated' ? OPS.loss : OPS.text;
    const title = caps(this, L - 3, y, win ? 'Mission complete' : sum.outcome === 'retreat' ? 'Retreat' : 'Mission failed', 60, tone, '700').setShadow(0, 2, '#000000', 12, true, true);
    title.setScale(Math.min(1, colW / title.width)); // sta nella colonna, non sotto il riquadro del bottino
    this.tweens.add({ targets: title, alpha: { from: 0, to: 1 }, x: { from: L - 15, to: L - 3 }, duration: 380, ease: 'Quad.easeOut' });
    y += title.displayHeight + 18;
    // i tre obiettivi: principale e due in più, con la spunta se riusciti
    // obiettivo della fase in cui la missione è finita (prima si leggeva sempre quello della prima fase, test 1 dicembre 2026)
    const ph = S.phase ?? 0, goal = ph && M.phases?.[ph - 1] ? M.phases[ph - 1].text : M.goal.text;
    const rows: [string, boolean][] = [[goal, win], ...M.stars.map((st, j): [string, boolean] => [st.text, !!S.got[j]])];
    caps(this, L, y, `Objectives ${S.stars} of ${rows.length}`, 12, 0xc9d1d6, '600');
    pips(g, L + 190, y + 3, 60, 10, S.stars / rows.length, OPS.gain, rows.length);
    y += 30;
    for (const [t, ok] of rows) {
      icon(this, ok ? 'ui-spunta' : 'ui-chiudi', L + 8, y + 9, 14, ok ? OPS.gain : OPS.label);
      body(this, L + 28, y, t, 15, ok ? OPS.text : OPS.label, colW - 28);
      y += 30;
    }
    y += 14;
    const sec = Math.floor(sum.timeMs / 1000);
    ([['Provinces', `${sum.maxProvinces}`], ['Duration', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`]] as [string, string][]).forEach(([kk, v], i) => {
      const bx = L + i * 186;
      panel(g, bx, y, 170, 78, 0.8);
      caps(this, bx + 14, y + 12, kk, 11, 0xaeb8c0, '600');
      tech(this, bx + 14, y + 30, v, 32);
    });

    // destra: ricompensa della missione e bottino, insieme
    const panW = Math.min(520, R - L - colW - 60), panX = R - panW, ip = 24, top = Mg + 70;
    const got = Object.fromEntries(RESOURCES.map((r) => [r, sum.kept[r] + (res.reward?.[r] ?? 0)])) as Record<string, number>;
    let py = top + ip;
    const draw: (() => void)[] = [];
    const hy = py;
    draw.push(() => caps(this, panX + ip, hy, 'Brought home', 12, 0xc9d1d6, '600'));
    py += 26;
    const cw = (panW - 2 * ip) / 3, cy = py;
    draw.push(() => RESOURCES.forEach((r, i) => {
      const x = panX + ip + i * cw + cw / 2;
      resPhoto(this, r, x, cy + 40, 72);
      tech(this, x, cy + 96, `+${got[r]}`, 30, got[r] ? OPS.text : OPS.label).setOrigin(0.5);
      label(this, x, cy + 122, RESOURCE_INFO[r].name, OPS.label, 10).setOrigin(0.5);
    }));
    py += 150;
    const lines: [string, string, number][] = [];
    if (res.reward) lines.push([res.firstClear ? 'Mission reward' : 'Mission replayed', `+${bagTotal(res.reward)}`, OPS.gain]);
    lines.push(['Gathered in the field', `+${bagTotal(sum.kept)}`, OPS.text]);
    if (sum.feePct) lines.push([sum.outcome === 'retreat' ? 'Retreat fee' : 'Eliminated', `−${sum.feePct}%`, OPS.loss]);
    const ry = py;
    draw.push(() => rule(g, panX + ip, panX + panW - ip, ry));
    py += 10;
    for (const [kk, v, c] of lines) {
      const my = py;
      draw.push(() => { body(this, panX + ip, my + 14, kk, 14, OPS.body).setOrigin(0, 0.5); tech(this, panX + panW - ip, my + 14, v, 18, c).setOrigin(1, 0.5); });
      py += 30;
    }
    if (res.lostCap) { const ly = py + 6; draw.push(() => body(this, panX + ip, ly, `Depot full: lost ${res.lostCap} (capacity ${stashCap(profile)})`, 12, OPS.loss, panW - 2 * ip)); py += 30; }
    if (win && !next) { const ly = py + 6; draw.push(() => body(this, panX + ip, ly, 'Next chapter in preparation.', 12, OPS.label, panW - 2 * ip)); py += 30; }
    py += ip;
    panel(g, panX, top, panW, py - top);
    draw.forEach((f) => f());

    // tasti: avanti (la prossima missione nella Sala Operazioni) o riprova; la home sempre
    const bh = 56, bw = 260, by = height - Mg - bh;
    const retry = () => { analytics.design(['missione', 'riprova', M.id]); this.scene.start('Load', missionLoad(loadProfile(), M)); };
    const go = next ? () => this.scene.start('Camp', { open: 'gioca' }) : win ? () => this.scene.start('Title', { next: 'Camp' }) : retry;
    const main = new Button(this, next ? 'NEXT MISSION' : win ? 'BACK TO HOME' : 'RETRY MISSION', bw, bh, go, 16).setPrimary();
    main.setPosition(R - bw, by);
    keyCap(this, R - bw - 46, by + bh / 2, 'Enter', 20, []);
    this.input.keyboard?.once('keydown-ENTER', go);
    const second = win ? new Button(this, 'RETRY MISSION', bw, bh, retry, 13) : new Button(this, 'BACK TO HOME', bw, bh, () => this.scene.start('Title', { next: 'Camp' }), 13);
    second.setPosition(R - 2 * bw - 58, by);
    if (win) { keyCap(this, R - 2 * bw - 58 - 28, by + bh / 2, 'R', 20); this.input.keyboard?.once('keydown-R', retry); }
    const replay = this.registry.get('replay');
    if (replay && !sum.tutorial) new Button(this, 'REPLAY AND CHRONICLE', bw, bh, () => this.scene.launch('Replay', replay), 13).setPosition(R - bw, by - bh - 12);
  }
}
