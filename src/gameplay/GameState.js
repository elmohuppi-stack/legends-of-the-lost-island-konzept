import { Inventory } from './Inventory.js';
import { Skills } from './Skills.js';
import { WorldState } from './WorldState.js';
import { QuestLog } from './Quests.js';
import { evaluate, applyEffects } from './Conditions.js';
import { Exploration } from './Exploration.js';
import { HALF_SIZE } from '../world/Terrain.js';

export const SAVE_VERSION = 1;

/** Standard-Aussehen: Indizes in die Paletten (siehe characters/Appearance.js). */
export const DEFAULT_APPEARANCE = { skin: 0, hair: 0, tunic: 0, pants: 0 };

/**
 * Gesamter Spielzustand: Beutel, Fertigkeiten, Weltflags, Quests, Besiegte Gegner, Aussehen.
 * Alles, was gespeichert wird, läuft über diese Klasse.
 */
export class GameState {
  /**
   * @param {object} data
   * @param {Record<string, any>} data.items
   * @param {Record<string, any>} data.quests
   * @param {(event: { type: string, quest: string, stage?: string }) => void} [onQuestEvent]
   */
  constructor({ items, quests, onQuestEvent = () => {} }) {
    this.inventory = new Inventory(items);
    this.skills = new Skills();
    this.world = new WorldState();
    /** Entdeckte Zellen der Insel (Weltkarte). */
    this.exploration = new Exploration({ half: HALF_SIZE, cell: 4 });
    this.quests = new QuestLog(quests, onQuestEvent);
    /** @type {Record<string, number>} */
    this.kills = {};
    /** Schon gehörte Dialogknoten (`npc/knoten`), siehe DialogRunner. */
    this.heard = new Set();
    this.appearance = { ...DEFAULT_APPEARANCE };
    this.quests.ctx = this.ctx();
  }

  /** Lesekontext für Bedingungen. */
  ctx() {
    return {
      inventory: this.inventory,
      world: this.world,
      quests: this.quests,
      skills: this.skills,
      kills: this.kills,
    };
  }

  /**
   * @param {string} expr
   * @returns {boolean}
   */
  evaluate(expr) {
    return evaluate(expr, this.ctx());
  }

  /**
   * Effekte anwenden, danach Quests neu prüfen.
   * @param {string[]} effects
   * @returns {{ type: string, name: string }[]} Aktionen für die Oberfläche
   */
  apply(effects) {
    const actions = applyEffects(effects, this);
    this.refresh();
    return actions;
  }

  /** Quest-Übergänge prüfen. Nach jeder Änderung am Zustand aufrufen. */
  refresh() {
    this.quests.advance();
  }

  /** @param {string} enemyType */
  registerKill(enemyType) {
    this.kills[enemyType] = (this.kills[enemyType] ?? 0) + 1;
    this.refresh();
  }

  toJSON() {
    return {
      version: SAVE_VERSION,
      inventory: this.inventory.toJSON(),
      skills: this.skills.toJSON(),
      world: this.world.toJSON(),
      quests: this.quests.toJSON(),
      exploration: this.exploration.toJSON(),
      kills: { ...this.kills },
      heard: [...this.heard],
      appearance: { ...this.appearance },
    };
  }

  /**
   * Aus gespeicherten Daten wiederherstellen. Unbekannte Versionen werden abgelehnt.
   * @param {any} data
   */
  restore(data) {
    const d = migrate(data);
    this.inventory.restore(d.inventory);
    this.skills.restore(d.skills);
    this.world.restore(d.world);
    this.quests.restore(d.quests);
    this.exploration.restore(d.exploration);
    this.kills = { ...(d.kills ?? {}) };
    this.heard = new Set(d.heard ?? []);
    this.appearance = { ...DEFAULT_APPEARANCE, ...(d.appearance ?? {}) };
    this.quests.ctx = this.ctx();
  }
}

/**
 * Bringt gespeicherte Daten auf die aktuelle Version.
 * Heute gibt es nur Version 1; ältere oder neuere Stände werden abgelehnt.
 * @param {any} data
 */
export function migrate(data) {
  if (!data || typeof data !== 'object') throw new Error('Speicherstand ist leer oder defekt');
  if (data.version === SAVE_VERSION) return data;
  throw new Error(`Speicherstand Version ${data.version} wird nicht unterstützt`);
}
