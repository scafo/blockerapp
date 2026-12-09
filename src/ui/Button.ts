import Phaser from 'phaser';
import { PALETTE, hex } from '../config/palette';
import { FONT_TECH, textStyle } from './style';
import { TOUCH, UI } from './screen';
import { OPS } from './ops';
import { TCOL, hudFont, hudTerm } from './terminal';
import { sfx } from '../audio/sfx';

export interface ButtonOpts {
  icon?: string; // chiave di una texture già caricata, disegnata a sinistra dell'etichetta
  hotkey?: string; // es. "G": piccolo distintivo nell'angolo, solo indicativo (la scorciatoia vera la registra hotkeys.ts)
  tip?: string; // tasto a sola icona (colonna alla Call of War): il nome compare a destra al passaggio del mouse
  stack?: boolean; // icona sopra e nome piccolo sotto (colonna dell'HUD, Nico 4 dicembre 2026: "icona + nome sotto")
}

/** Bottone di vetro ardesia con filo sottile ed etichetta spaziata; attivo = ruggine piena (azione principale, Figma di Nico). */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private edge: Phaser.GameObjects.Rectangle;
  private icon?: Phaser.GameObjects.Image;
  private hotkeyBadge?: Phaser.GameObjects.Text;
  private focusRing: Phaser.GameObjects.Rectangle;
  private reasonBubble?: Phaser.GameObjects.Text;
  private active_ = false;
  private disabled_ = false;
  private disabledReason?: string;
  private base = { x: 0, y: 0 };
  private pressT: { s: number } = { s: 1 };
  private btnW: number;
  private term = false; // stile della carta da terminale (campagna): nero, filo grigio, monospazio
  private stack = false;

  constructor(scene: Phaser.Scene, text: string, w: number, h: number, onClick: () => void, size = 16, opts: ButtonOpts = {}) {
    super(scene, 0, 0);
    this.btnW = w;
    this.stack = !!opts.stack;
    // stile Halo: vetro blu trasparente, filo bianco sottile, scritta maiuscola spaziata; sotto il mouse il filo si accende
    this.bg = scene.add.rectangle(0, 0, w, h, OPS.row, 0.78).setStrokeStyle(1.5, OPS.edge, 0.55).setOrigin(0);
    this.edge = scene.add.rectangle(0, h - 2, w, 2, PALETTE.carta, 0).setOrigin(0); // (niente filo in basso: il riquadro basta)
    this.focusRing = scene.add.rectangle(-3, -3, w + 6, h + 6, 0, 0)
      .setStrokeStyle(2, PALETTE.radioattivo, 1).setOrigin(0).setVisible(false);
    const labelX = opts.icon ? w / 2 + 10 : w / 2;
    this.label = scene.add.text(labelX, h / 2, text.toUpperCase(), textStyle(size, 0xffffff)).setOrigin(0.5).setLetterSpacing(Math.max(1.5, size * 0.14));
    this.add([this.bg, this.edge, this.focusRing, this.label]);
    if (opts.icon) {
      this.icon = scene.add.image(0, opts.stack ? h * 0.4 : h / 2, opts.icon).setDisplaySize(size + 2, size + 2);
      this.add(this.icon);
    }
    if (opts.stack) this.label.setFontSize(9).setLetterSpacing(1).setY(h - 9);
    this.fitLabel();
    if (opts.hotkey && !TOUCH) { // col dito niente tasti
      // tasto della tastiera in un quadratino bianco sull'angolo (come i suggerimenti di Halo)
      this.hotkeyBadge = scene.add.text(w - 3, -6, opts.hotkey, { fontFamily: FONT_TECH, fontSize: '9px', fontStyle: '700', color: '#0b1622', resolution: UI() })
        .setOrigin(1, 0).setPadding(3, 1, 3, 1).setBackgroundColor('#eef2f5');
      this.add(this.hotkeyBadge);
    }
    this.setSize(w, h);
    // risposta al tocco: si abbassa quando premi, torna su con un piccolo rimbalzo quando lasci; si schiarisce sotto il mouse
    this.bg.setInteractive({ useHandCursor: true })
      .on('pointerdown', () => { if (!this.disabled_) this.squash(0.94, 60, 'Quad.easeOut'); })
      .on('pointerover', () => {
        if (opts.tip) this.showTip(opts.tip);
        if (this.disabled_) { if (this.disabledReason) this.showReason(); return; }
        if (this.active_ && !this.term) this.bg.setFillStyle(0xffffff, 1);
        else if (!this.active_) { this.bg.setFillStyle(this.term ? TCOL.hover : OPS.row, this.term ? 0.98 : 0.9); this.bg.setStrokeStyle(2, this.term ? TCOL.edge : 0xffffff, 1); }
      })
      .on('pointerout', () => {
        this.hideReason();
        this.tipBubble?.destroy();
        this.tipBubble = undefined;
        if (this.disabled_) return;
        if (this.active_ && !this.term) this.bg.setFillStyle(OPS.cta, 1);
        else if (!this.active_) { this.bg.setFillStyle(this.term ? TCOL.bg : OPS.row, this.term ? 0.95 : 0.78); this.bg.setStrokeStyle(this.term ? 1 : 1.5, this.term ? TCOL.edge : OPS.edge, this.term ? 0.6 : 0.55); }
        if (this.scale < 1) this.squash(1, 120, 'Quad.easeOut');
      })
      .on('pointerup', () => {
        if (this.disabled_) return;
        this.squash(1, 220, 'Back.easeOut', 0.94);
        sfx('click');
        onClick();
      });
    scene.add.existing(this);
  }

  /** Cambia l'icona (stessa misura): es. altoparlante barrato quando l'audio è muto. */
  setIcon(key: string): this {
    if (!this.scene) return this; // tasto già distrutto (pagina chiusa) ma ancora avvisato da un evento: Sentry, 9 dicembre 2026
    this.icon?.setTexture(key);
    return this;
  }

  /** Scala attorno al centro (il contenitore ha l'origine in alto a sinistra): la posizione compensa. */
  private squash(to: number, duration: number, ease: string, from = this.scale) {
    if (this.scale === 1) this.base = { x: this.x, y: this.y };
    const b = this.base, o = { s: from };
    this.scene.tweens.killTweensOf(this.pressT);
    this.pressT = o;
    this.scene.tweens.add({
      targets: o, s: to, duration, ease,
      onUpdate: () => this.setScale(o.s).setPosition(b.x + ((1 - o.s) * this.width) / 2, b.y + ((1 - o.s) * this.height) / 2),
    });
  }

  private showReason() {
    if (!this.disabledReason) return;
    this.reasonBubble?.destroy();
    this.reasonBubble = this.scene.add.text(this.btnW / 2, -8, this.disabledReason, textStyle(10, PALETTE.carta, false))
      .setOrigin(0.5, 1).setBackgroundColor(hex(PALETTE.inchiostro)).setPadding(5, 3, 5, 3).setDepth(50);
    this.add(this.reasonBubble);
  }

  private tipBubble?: Phaser.GameObjects.Text;
  /** Toglie il nome del tasto (es. quando il suo menu si apre al suo posto). */
  hideTip() {
    this.tipBubble?.destroy();
    this.tipBubble = undefined;
  }
  private showTip(tip: string) {
    if (this.isOn) return; // tasto acceso (menu o pannello aperto): niente nome sopra
    this.tipBubble?.destroy();
    this.tipBubble = this.scene.add.text(this.btnW + 8, this.height / 2, tip.toUpperCase(), textStyle(11, this.term ? TCOL.text : PALETTE.carta, false))
      .setOrigin(0, 0.5).setBackgroundColor(hex(this.term ? TCOL.bg : PALETTE.inchiostro)).setPadding(6, 4, 6, 4).setDepth(50);
    if (this.term) this.tipBubble.setFontFamily(hudFont());
    this.add(this.tipBubble);
  }

  private hideReason() {
    this.reasonBubble?.destroy();
    this.reasonBubble = undefined;
  }

  /** Azione principale dello schermo (es. GIOCA): riquadro avorio pieno, etichetta ardesia. */
  setPrimary(): this {
    this.setOn(true);
    return this;
  }

  setOn(on: boolean): this {
    this.active_ = on;
    if (!this.term) { // vetro, oppure bianco pieno con etichetta scura per l'azione principale (Nico: niente ruggine)
      this.bg.setFillStyle(on ? OPS.cta : OPS.row, on ? 1 : 0.78);
      this.label.setColor(on ? '#0a0f16' : '#ffffff');
      if (on) this.icon?.setTint(0x0a0f16); else this.icon?.clearTint();
      return this;
    }
    // Radar Terminal: acceso = ciano pieno con scritta scura, come i tasti numerati della foto
    this.bg.setFillStyle(on ? TCOL.edge : TCOL.bg, on ? 1 : 0.95);
    this.label.setColor(hex(on ? TCOL.bg : TCOL.text));
    this.icon?.setTint(on ? TCOL.bg : TCOL.text);
    return this;
  }

  /** HUD della campagna: stesso stile di vetro del resto del gioco; con la skin Radar Terminal prende i fosfori (riquadro
   *  petrolio, filo ciano, scritta monospazio, tasto della tastiera in ciano pieno). */
  terminal(force = false): this {
    if (!hudTerm() && !force) return this;
    // force: tutti i tasti dell'HUD con lo stesso filo e gli stessi colori dei riquadri, su ogni stile della carta (Nico, 4 dicembre
    // 2026: "tutti i bottoni hanno linee, spessori, colori diversi")
    this.term = true;
    this.bg.setStrokeStyle(1, TCOL.edge, 0.6);
    // stesso font dei testi dell'HUD (Nico: "i font sono tutti diversi")
    this.label.setFontFamily(hudFont()).setFontStyle(hudTerm() ? 'bold' : '500');
    this.hotkeyBadge?.setFontFamily(hudFont()).setBackgroundColor(hex(TCOL.edge)).setColor(hex(TCOL.bg));
    this.setOn(this.active_);
    this.fitLabel();
    return this;
  }

  setLabel(text: string): this {
    if (!this.scene || !this.label.scene) return this; // tasto già distrutto: setText su un testo senza canvas mandava in errore (Sentry)
    this.label.setText(text.toUpperCase());
    this.fitLabel();
    return this;
  }

  /** Colore dell'etichetta (es. il tempo che manca diventa rosso nell'ultimo minuto). */
  setLabelColor(color: number): this {
    if (!this.scene || !this.label.scene) return this;
    this.label.setColor(hex(color));
    return this;
  }

  /** Testi lunghi: si rimpiccioliscono per restare nel tasto. */
  private fitLabel() {
    // icona e scritta centrate insieme, rifatte a ogni cambio di scritta (prima l'icona restava dov'era e finiva sopra il
    // testo nuovo, Nico: BUILD e RADAR)
    if (this.icon && !this.label.text) { this.icon.setX(this.btnW / 2); return; } // tasto a sola icona: icona al centro
    if (this.stack) { // icona al centro in alto, nome sotto, rimpicciolito se non ci sta
      this.icon?.setX(this.btnW / 2);
      this.label.setScale(Math.min(1, (this.btnW - 6) / Math.max(1, this.label.width))).setX(this.btnW / 2);
      return;
    }
    const iw = this.icon ? this.icon.displayWidth + 8 : 0;
    this.label.setScale(Math.min(1, (this.btnW - 16 - iw) / Math.max(1, this.label.width)));
    const tw = this.label.width * this.label.scaleX, x0 = (this.btnW - iw - tw) / 2;
    this.icon?.setX(x0 + (iw - 8) / 2);
    this.label.setX(x0 + iw + tw / 2);
  }

  /** Disattiva il bottone: si scurisce, ignora i clic; se dai un motivo, appare al passaggio del mouse. */
  setDisabled(disabled: boolean, reason?: string): this {
    this.disabled_ = disabled;
    this.disabledReason = reason;
    this.setAlpha(disabled ? 0.45 : 1);
    this.bg.input!.cursor = disabled ? 'default' : 'pointer';
    if (!disabled) this.hideReason();
    return this;
  }

  get isDisabled() {
    return this.disabled_;
  }

  /** Anello di selezione per la navigazione da tastiera (Tab): lo gestisce il registro dei fuochi in hotkeys.ts. */
  setFocused(on: boolean): this {
    this.focusRing.setVisible(on);
    return this;
  }

  get isOn() {
    return this.active_;
  }

  contains(x: number, y: number): boolean {
    return x >= this.x && x <= this.x + this.width && y >= this.y && y <= this.y + this.height;
  }
}
