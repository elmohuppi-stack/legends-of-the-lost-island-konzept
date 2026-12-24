import { createProp } from './CharacterModels.js';

const BODY_PARTS = ['Body', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight'];
/** Wo die weggesteckte Waffe am Rücken liegt (im Raum des Brustknochens). */
const ON_BACK = {
  sword: { position: [0.2, 0.3, -0.42], rotation: [0, 0, 2.5] },
  axe: { position: [0.2, 0.3, -0.42], rotation: [0, 0, 2.5] },
  bow: { position: [0, 0.1, -0.45], rotation: [0, Math.PI / 2, 0.6] },
};
const HELM_PARTS = { Knight: ['Helmet', 'HelmetVisor'], Barbarian: ['BearHat'] };

/**
 * Sichtbare Ausrüstung der Spielfigur. Rüstung, Helm und Umhang sind Teile anderer Figuren
 * am selben Skelett (`model` in items.json), Waffen und Schild hängen an den Händen.
 */
export class Outfit {
  /** @param {import('./Figure.js').Figure} figure */
  constructor(figure) {
    this.figure = figure;
    this.weapons = {
      sword: createProp('sword_1handed'),
      axe: createProp('axe_1handed'),
    };
    this.bow = createProp('bow_withString');
    figure.handR.add(this.weapons.sword, this.weapons.axe);
    figure.handL.add(this.bow);

    /** Angelegte Teile je Slot, mit der Item-ID zum Vergleichen. */
    this.worn = {};
    this.shield = null;
    this.melee = 'fist';
    this.ranged = false;
    this.stowed = false;
    figure.showParts(['Cape'], false);
    this.#refreshWeapons();
  }

  /**
   * Ausrüstung aus dem Inventar anzeigen.
   * @param {Record<string, string | null>} equipped
   * @param {Record<string, any>} items
   */
  apply(equipped, items) {
    this.#wear('armor', equipped.armor, (id) => {
      const { model, color } = items[id];
      return this.figure.addParts(model, BODY_PARTS, { tunic: color, metal: color });
    });
    this.figure.showParts(BODY_PARTS, !equipped.armor);
    this.#wear('helm', equipped.helm, (id) => {
      const { model, color } = items[id];
      return this.figure.addParts(model, HELM_PARTS[model], { tunic: color, metal: color });
    });
    this.#wear('cape', equipped.cape, (id) =>
      this.figure.addParts(items[id].model, ['Cape'], { accent: items[id].color }),
    );

    if (this.shieldId !== equipped.shield) {
      this.shield?.removeFromParent();
      this.shield = null;
      this.shieldId = equipped.shield;
      if (equipped.shield) {
        const { model, color } = items[equipped.shield];
        this.shield = createProp(model, { accent: color });
        this.figure.handL.add(this.shield);
      }
    }
    this.hasBow = Boolean(equipped.ranged);
    this.#refreshWeapons();
  }

  /**
   * Welche Waffe geführt wird, in der Hand oder weggesteckt auf dem Rücken.
   * @param {'sword'|'axe'|'fist'} melee
   * @param {boolean} ranged Bogen statt Nahkampf
   * @param {boolean} [stowed]
   */
  setActive(melee, ranged, stowed = false) {
    this.melee = melee;
    this.ranged = ranged;
    this.stowed = stowed;
    this.#refreshWeapons();
  }

  #wear(slot, id, create) {
    const current = this.worn[slot];
    if ((current?.id ?? null) === (id ?? null)) return;
    if (current) this.figure.removeParts(current.meshes);
    this.worn[slot] = id ? { id, meshes: create(id) } : null;
  }

  #hang(object, hand, back) {
    const parent = this.stowed ? this.figure.chest : hand;
    if (object.parent === parent) return;
    parent.add(object);
    object.position.set(...(this.stowed ? back.position : [0, 0, 0]));
    object.rotation.set(...(this.stowed ? back.rotation : [0, 0, 0]));
  }

  #refreshWeapons() {
    this.#hang(this.weapons.sword, this.figure.handR, ON_BACK.sword);
    this.#hang(this.weapons.axe, this.figure.handR, ON_BACK.axe);
    this.#hang(this.bow, this.figure.handL, ON_BACK.bow);
    this.weapons.sword.visible = !this.ranged && this.melee === 'sword';
    this.weapons.axe.visible = !this.ranged && this.melee === 'axe';
    this.bow.visible = this.ranged;
    if (this.shield) this.shield.visible = !this.ranged;
    this.figure.showParts(['Quiver'], Boolean(this.hasBow));
  }
}
