/**
 * Angriffs-Tokens: höchstens `max` Gegner greifen gleichzeitig an.
 * Die anderen kreisen oder warten. So wirkt eine Gruppe nicht wie ein Pulk.
 */
export class AttackTokens {
  /** @param {number} [max=2] */
  constructor(max = 2) {
    this.max = max;
    /** @type {Set<string>} */
    this.holders = new Set();
  }

  /**
   * @param {string} id
   * @returns {boolean} true, wenn der Gegner angreifen darf
   */
  request(id) {
    if (this.holders.has(id)) return true;
    if (this.holders.size >= this.max) return false;
    this.holders.add(id);
    return true;
  }

  /** @param {string} id */
  release(id) {
    this.holders.delete(id);
  }

  clear() {
    this.holders.clear();
  }
}
