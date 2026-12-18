/**
 * Beutel, Gold und Ausrüstungsplätze. Reine Logik, Item-Daten werden injiziert.
 */

/** Ausrüstungsplätze und was hineinpasst. */
export const SLOTS = ['melee', 'ranged', 'shield', 'armor', 'helm', 'cape'];

/**
 * Zu welchem Ausrüstungsplatz gehört ein Gegenstand?
 * @param {object} item Eintrag aus items.json
 * @returns {string | null}
 */
export function slotFor(item) {
  if (!item) return null;
  switch (item.type) {
    case 'weapon':
      return item.weapon === 'bow' ? 'ranged' : 'melee';
    case 'shield':
      return 'shield';
    case 'armor':
      return 'armor';
    case 'helm':
      return 'helm';
    case 'cape':
      return 'cape';
    default:
      return null;
  }
}

export class Inventory {
  /**
   * @param {Record<string, any>} itemData Eintrag je Item-ID
   */
  constructor(itemData) {
    this.itemData = itemData;
    /** @type {Map<string, number>} */
    this.bag = new Map();
    /** @type {Record<string, string | null>} */
    this.equipped = Object.fromEntries(SLOTS.map((s) => [s, null]));
    this.gold = 0;
  }

  /** @param {string} id */
  item(id) {
    const def = this.itemData[id];
    if (!def) throw new Error(`Unbekannter Gegenstand: ${id}`);
    return def;
  }

  /**
   * Anzahl im Beutel (ausgerüstete Gegenstände nicht eingerechnet).
   * @param {string} id
   */
  count(id) {
    return this.bag.get(id) ?? 0;
  }

  /**
   * @param {string} id
   * @param {number} [n=1]
   */
  add(id, n = 1) {
    this.item(id);
    this.bag.set(id, this.count(id) + n);
  }

  /**
   * @param {string} id
   * @param {number} [n=1]
   * @returns {boolean} true, wenn genug vorhanden war
   */
  remove(id, n = 1) {
    const have = this.count(id);
    if (have < n) return false;
    if (have === n) this.bag.delete(id);
    else this.bag.set(id, have - n);
    return true;
  }

  /**
   * Gegenstand aus dem Beutel anlegen. Ein bisheriger Gegenstand im Platz kommt zurück in den Beutel.
   * @param {string} id
   * @returns {{ slot: string, previous: string | null }}
   */
  equip(id) {
    const slot = slotFor(this.item(id));
    if (!slot) throw new Error(`${id} ist keine Ausrüstung`);
    if (!this.remove(id, 1)) throw new Error(`${id} nicht im Beutel`);
    const previous = this.equipped[slot];
    if (previous) this.add(previous, 1);
    this.equipped[slot] = id;
    return { slot, previous };
  }

  /**
   * @param {string} slot
   * @returns {string | null} der abgelegte Gegenstand
   */
  unequip(slot) {
    const id = this.equipped[slot];
    if (!id) return null;
    this.equipped[slot] = null;
    this.add(id, 1);
    return id;
  }

  /** Summe der Rüstungswerte an Körper, Kopf und Umhang. */
  armorValue() {
    return ['armor', 'helm', 'cape'].reduce((sum, slot) => {
      const id = this.equipped[slot];
      return sum + (id ? (this.item(id).armor ?? 0) : 0);
    }, 0);
  }

  /** Blockwert des Schildes (0 ohne Schild). */
  blockValue() {
    const id = this.equipped.shield;
    return id ? (this.item(id).block ?? 0) : 0;
  }

  /** Schaden der Nahkampfwaffe, ohne Waffe 4 (Fäuste). */
  meleeDamage() {
    const id = this.equipped.melee;
    return id ? (this.item(id).damage ?? 4) : 4;
  }

  /** Schaden des Bogens, 0 ohne Bogen. */
  rangedDamage() {
    const id = this.equipped.ranged;
    return id ? (this.item(id).damage ?? 0) : 0;
  }

  /** Art der Nahkampfwaffe: 'sword' | 'axe' | 'fist'. */
  meleeKind() {
    const id = this.equipped.melee;
    return id ? (this.item(id).weapon ?? 'sword') : 'fist';
  }

  toJSON() {
    return {
      bag: Object.fromEntries(this.bag),
      equipped: { ...this.equipped },
      gold: this.gold,
    };
  }

  /** @param {ReturnType<Inventory['toJSON']>} data */
  restore(data) {
    this.bag = new Map(Object.entries(data.bag ?? {}));
    this.equipped = Object.fromEntries(SLOTS.map((s) => [s, data.equipped?.[s] ?? null]));
    this.gold = data.gold ?? 0;
  }
}
