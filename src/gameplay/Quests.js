import { evaluate } from './Conditions.js';

/**
 * Quest-Verlauf. Jede Quest ist eine Kette von Stufen (siehe data/quests.json).
 * Übergänge werden aus dem Zustand berechnet, nicht durch Events:
 * eine Quest weiß nichts von Kämpfen oder Gegenständen, sie liest nur den Zustand.
 */
export class QuestLog {
  /**
   * @param {Record<string, any>} questData
   * @param {(event: { type: string, quest: string, stage?: string }) => void} [onChange]
   */
  constructor(questData, onChange = () => {}) {
    this.data = questData;
    this.onChange = onChange;
    /** @type {Map<string, { stage: string, done: boolean }>} */
    this.state = new Map();
    /** Wird vom GameState gesetzt, damit Übergänge Bedingungen prüfen können. */
    this.ctx = null;
  }

  /** @param {string} id */
  has(id) {
    return this.state.has(id);
  }

  /**
   * Stufe einer Quest: Name der Stufe, 'done' wenn erledigt, undefined wenn nicht begonnen.
   * @param {string} id
   */
  stageOf(id) {
    const s = this.state.get(id);
    if (!s) return undefined;
    return s.done ? 'done' : s.stage;
  }

  /** @param {string} id */
  start(id) {
    if (!this.data[id]) throw new Error(`Unbekannte Quest: ${id}`);
    if (this.state.has(id)) return false;
    const first = Object.keys(this.data[id].stages)[0];
    this.state.set(id, { stage: first, done: false });
    this.onChange({ type: 'started', quest: id, stage: first });
    this.advance();
    return true;
  }

  /** @param {string} id */
  complete(id) {
    const s = this.state.get(id);
    if (!s || s.done) return false;
    s.done = true;
    s.stage = 'done';
    this.onChange({ type: 'completed', quest: id });
    return true;
  }

  /**
   * Prüft alle laufenden Quests und setzt die erste erfüllte Übergangsbedingung um.
   * Mehrere Durchläufe, falls eine Stufe sofort die nächste auslöst.
   */
  advance() {
    if (!this.ctx) return;
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, s] of this.state) {
        if (s.done) continue;
        const stage = this.data[id].stages[s.stage];
        for (const t of stage.transitions ?? []) {
          if (evaluate(t.if, this.ctx)) {
            s.stage = t.to;
            this.onChange({ type: 'stage', quest: id, stage: t.to });
            changed = true;
            break;
          }
        }
      }
    }
  }

  /** Text der aktuellen Stufe für das Questlog. */
  textOf(id) {
    const s = this.state.get(id);
    if (!s) return '';
    if (s.done) return 'Erledigt.';
    return this.data[id].stages[s.stage].text;
  }

  /** Aktive und erledigte Quests für die Anzeige. */
  list() {
    return [...this.state.entries()].map(([id, s]) => ({
      id,
      title: this.data[id].title,
      done: s.done,
      text: this.textOf(id),
    }));
  }

  toJSON() {
    return Object.fromEntries(this.state);
  }

  /** @param {Record<string, { stage: string, done: boolean }>} data */
  restore(data) {
    this.state = new Map(Object.entries(data ?? {}));
  }
}

/**
 * Führt Effekte aus, die ein Quest-Stufenwechsel braucht (z. B. Belohnungen).
 * Wird von GameState genutzt, hier nur zur Vollständigkeit des Exports.
 */
