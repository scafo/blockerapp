// Carta unità: foto del reparto (generata con Draw Things) velata, icona al centro, ricarica che scende dall'alto.
import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import type { AbilityType, UnitType } from '../config/balance';
import { PALETTE } from '../config/palette';
import { TCOL, hudTerm } from './terminal';
import { coverImage } from './images';
import { icon } from './ops';
import { drawUnitSymbol } from './unitSymbols';

/** Fondo della carta: la foto del reparto ben visibile (il volto del soldato), buio solo in basso dove sta l'icona del tipo,
 *  piccola nell'angolo (Nico, 29 novembre 2026: "le units potrebbero essere più belle"; prima l'icona grande copriva il volto). */
function cardArt(scene: Phaser.Scene, key: string, glyph: string, unit?: UnitType): Phaser.GameObjects.GameObject[] {
  // Radar Terminal: foto virata in ciano e buio petrolio, come un'immagine sul monitor a fosfori
  const t = hudTerm(), dark = t ? TCOL.bg : 0x05080d;
  const img = coverImage(scene, key, 0, 0, CARD_W, CARD_H, 0.3).setTint(t ? TCOL.edge : 0xd2d9e0);
  const shade = scene.add.graphics().fillGradientStyle(dark, dark, dark, dark, 0, 0, 0.9, 0.9).fillRect(0, CARD_H * 0.45, CARD_W, CARD_H * 0.55);
  // reparto: lo stesso segno della pedina sulla mappa (Nico, 29 novembre 2026: "così si capisce subito"); abilità: l'icona
  if (unit) {
    const sym = scene.add.graphics().setPosition(CARD_W - 17, CARD_H - 12).setScale(0.82);
    drawUnitSymbol(sym, unit, true, t ? TCOL.text : 0xf2f2f2, t ? TCOL.bg : undefined);
    return [img, shade, sym];
  }
  return [img, shade, icon(scene, glyph, CARD_W - 12, CARD_H - 12, 15, t ? TCOL.text : PALETTE.carta)];
}

// solo l'icona (Nico: nomi e costi non si leggevano): carte quadrate, in file da due a sinistra
export const CARD_W = 58;
export const CARD_H = 58;

export class UnitCard extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private cool: Phaser.GameObjects.Rectangle;
  private coolEdge!: Phaser.GameObjects.Rectangle;
  private selected = false;
  baseY = 0;

  /** Carta del reparto: l'icona e basta; se non bastano truppe o risorsa si spegne. */
  constructor(scene: Phaser.Scene, readonly type: UnitType, onClick: () => void, onHover?: (on: boolean) => void) {
    super(scene, 0, 0);
    this.bg = scene.add.rectangle(0, 0, CARD_W, CARD_H, TCOL.bg, 0.92).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.75);
    this.cool = scene.add.rectangle(0, 0, CARD_W, 0, TCOL.bg, 0.75).setOrigin(0);
    this.coolEdge = scene.add.rectangle(0, 0, CARD_W, 2, TCOL.text, 0.9).setOrigin(0).setVisible(false); // filo acceso dove arriva la ricarica
    this.add([this.bg, ...cardArt(scene, `u-${type}`, `u-${type}`, type), this.cool, this.coolEdge]);
    this.bg.setFillStyle(TCOL.bg, 0); // il filo resta sopra la foto
    this.bringToTop(this.bg);
    this.setSize(CARD_W, CARD_H);
    this.bg.setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx('select'); onClick(); });
    this.bg.on('pointerover', () => onHover?.(true)).on('pointerout', () => onHover?.(false));
    scene.add.existing(this);
  }

  /** cooldown 0..1 (1 = appena usata), usable = si può schierare, troopsOk/resOk = bastano truppe e risorsa. */
  refresh(cooldown: number, usable: boolean, selected: boolean, troopsOk = true, resOk = true) {
    this.cool.setSize(CARD_W, CARD_H * cooldown);
    this.coolEdge.setVisible(cooldown > 0).setY(Math.min(CARD_H - 2, CARD_H * cooldown));
    this.setAlpha(usable && cooldown === 0 && troopsOk && resOk ? 1 : 0.45);
    if (selected !== this.selected) {
      this.selected = selected;
      this.bg.setStrokeStyle(selected ? 2 : 1, selected ? TCOL.text : TCOL.edge, selected ? 1 : 0.75);
      this.scene.tweens.add({ targets: this, y: this.baseY - (selected ? 8 : 0), duration: 120 });
    }
  }

  baseX = 0;

  contains(x: number, y: number): boolean {
    return x >= this.x && x <= this.x + CARD_W * this.scaleX && y >= this.y && y <= this.y + CARD_H * this.scaleY;
  }
}

/** Abilità a ricarica (Ricognizione aerea, Bombardamento): si tocca e poi si tocca la mappa. */
export class AbilityCard extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private cool: Phaser.GameObjects.Rectangle;
  private selected = false;
  baseY = 0;

  constructor(scene: Phaser.Scene, readonly ability: AbilityType, onClick: () => void) {
    super(scene, 0, 0);
    this.bg = scene.add.rectangle(0, 0, CARD_W, CARD_H, TCOL.bg, 0.92).setOrigin(0).setStrokeStyle(1, TCOL.edge, 0.75);
    this.cool = scene.add.rectangle(0, 0, CARD_W, 0, TCOL.bg, 0.75).setOrigin(0);
    this.add([this.bg, ...cardArt(scene, `a-${ability}`, `a-${ability}`), this.cool]);
    this.bg.setFillStyle(TCOL.bg, 0);
    this.bringToTop(this.bg);
    this.setSize(CARD_W, CARD_H);
    this.bg.setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx('select'); onClick(); });
    scene.add.existing(this);
  }

  refresh(cooldown: number, selected: boolean) {
    this.cool.setSize(CARD_W, CARD_H * cooldown);
    this.setAlpha(cooldown === 0 ? 1 : 0.55);
    if (selected !== this.selected) {
      this.selected = selected;
      this.bg.setStrokeStyle(selected ? 2 : 1, selected ? TCOL.text : TCOL.edge, selected ? 1 : 0.75);
      this.scene.tweens.add({ targets: this, y: this.baseY - (selected ? 8 : 0), duration: 120 });
    }
  }

  baseX = 0;

  contains(x: number, y: number): boolean {
    return x >= this.x && x <= this.x + CARD_W * this.scaleX && y >= this.y && y <= this.y + CARD_H * this.scaleY;
  }
}
