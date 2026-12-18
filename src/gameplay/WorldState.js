/**
 * Weltflags: alles, was dauerhaft gilt (Quests, Truhen, besiegte Gegner, Entscheidungen).
 */
export class WorldState {
  constructor() {
    /** @type {Map<string, any>} */
    this.flags = new Map();
  }

  /** @param {string} key */
  get(key) {
    return this.flags.get(key);
  }

  /**
   * @param {string} key
   * @param {any} value
   */
  set(key, value = true) {
    this.flags.set(key, value);
  }

  toJSON() {
    return Object.fromEntries(this.flags);
  }

  /** @param {Record<string, any>} data */
  restore(data) {
    this.flags = new Map(Object.entries(data ?? {}));
  }
}
