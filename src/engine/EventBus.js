/**
 * Einfacher Publish/Subscribe-Bus. Systeme kommunizieren nur über Events,
 * nicht über direkte Abhängigkeiten (siehe docs/PLAN.md, Abschnitt 2.2).
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * @param {string} type
   * @param {(payload: any) => void} handler
   * @returns {() => void} Funktion zum Abmelden
   */
  on(type, handler) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type).add(handler);
    return () => this.off(type, handler);
  }

  /**
   * @param {string} type
   * @param {(payload: any) => void} handler
   */
  off(type, handler) {
    this.listeners.get(type)?.delete(handler);
  }

  /**
   * @param {string} type
   * @param {any} [payload]
   */
  emit(type, payload) {
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    for (const handler of [...handlers]) {
      handler(payload);
    }
  }
}
