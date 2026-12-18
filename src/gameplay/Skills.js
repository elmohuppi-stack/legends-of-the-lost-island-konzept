/**
 * Fertigkeiten, die durch Benutzung wachsen. Stufe aus Erfahrung, kein Klassensystem.
 */

export const SKILL_IDS = ['oneHanded', 'bow', 'block', 'sneak'];
export const MAX_LEVEL = 20;

/** Stufe aus Erfahrungspunkten: 25 XP für Stufe 2, 100 XP für Stufe 3, 225 XP für Stufe 4 … */
export function levelFromXp(xp) {
  return Math.min(MAX_LEVEL, 1 + Math.floor(Math.sqrt(xp / 25)));
}

export class Skills {
  constructor() {
    /** @type {Record<string, number>} */
    this.xp = Object.fromEntries(SKILL_IDS.map((s) => [s, 0]));
  }

  /** @param {string} id */
  level(id) {
    return levelFromXp(this.xp[id] ?? 0);
  }

  /** Summe aller Stufen. Bestimmt die maximalen Lebenspunkte. */
  totalLevel() {
    return SKILL_IDS.reduce((sum, id) => sum + this.level(id), 0);
  }

  /**
   * @param {string} id
   * @param {number} amount
   * @returns {boolean} true, wenn dabei eine Stufe aufgestiegen ist
   */
  addXp(id, amount) {
    if (!(id in this.xp)) throw new Error(`Unbekannte Fertigkeit: ${id}`);
    const before = this.level(id);
    this.xp[id] += amount;
    return this.level(id) > before;
  }

  /** Schadensfaktor für Nahkampf: +3 % je Stufe über der ersten. */
  oneHandedMult() {
    return 1 + 0.03 * (this.level('oneHanded') - 1);
  }

  /** Schadensfaktor für den Bogen. */
  bowMult() {
    return 1 + 0.03 * (this.level('bow') - 1);
  }

  /** Zusätzliche Blockwirkung: 2 % je Stufe über der ersten, höchstens 30 %. */
  blockBonus() {
    return Math.min(0.3, 0.02 * (this.level('block') - 1));
  }

  /** Sichtweite-Faktor beim Schleichen. Kleiner ist besser. */
  sneakSightMult() {
    return Math.max(0.35, 1 - 0.05 * (this.level('sneak') - 1));
  }

  /** Maximale Lebenspunkte: 100 bei Gesamtstufe 4, +4 je weitere Stufe. */
  maxHp() {
    return 100 + 4 * (this.totalLevel() - SKILL_IDS.length);
  }

  toJSON() {
    return { ...this.xp };
  }

  /** @param {Record<string, number>} data */
  restore(data) {
    for (const id of SKILL_IDS) this.xp[id] = data?.[id] ?? 0;
  }
}
