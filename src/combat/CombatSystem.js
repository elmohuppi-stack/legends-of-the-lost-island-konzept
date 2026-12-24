import { isInArc } from './Geometry.js';

/** So nah bemerkt ein Gegner den Schlag der Figur. */
const EVADE_NOTICE = 2.6;
/** So lange taumelt ein Gegner nach einer Parade. */
const PARRY_STAGGER = 1.3;

/**
 * Trefferauflösung: Spieler gegen Gegner und Kisten, Gegner gegen Spieler.
 * Jeder Schlag und jeder Gegner-Angriff zählt höchstens einmal.
 * Belohnungen (Beute, Fertigkeiten, Quests) kommen über Callbacks aus main.js.
 */
export class CombatSystem {
  /**
   * @param {object} deps
   * @param {import('../characters/Player.js').Player} deps.player
   * @param {() => import('./Enemy.js').Enemy[]} deps.getEnemies
   * @param {import('../world/Crates.js').Crates} deps.crates
   * @param {import('../engine/EventBus.js').EventBus} deps.bus
   * @param {import('../engine/Game.js').Game} deps.game
   * @param {import('../effects/Effects.js').Effects} deps.effects
   * @param {(enemy: import('./Enemy.js').Enemy, info: { unaware: boolean, source: string }) => void} deps.onKill
   * @param {(skill: string, amount: number) => void} deps.onXp
   */
  constructor({ player, getEnemies, crates, bus, game, effects, onKill, onXp }) {
    this.player = player;
    this.getEnemies = getEnemies;
    this.crates = crates;
    this.bus = bus;
    this.game = game;
    this.effects = effects;
    this.onKill = onKill;
    this.onXp = onXp;
    /** Pro Schlag: welche Gegner schon getroffen wurden. */
    this.swingKey = null;
    this.swingId = -1;
    this.swingHits = new Set();
    this.seenSwing = player.swingId;
    /** Pro Gegner-Angriff: wurde der Spieler schon getroffen? */
    this.enemyHitIds = new Map();
  }

  /**
   * Treffer auf einen Gegner (Nahkampf oder Pfeil): Schaden, Wirkung, Belohnung bei Tod.
   * @param {import('./Enemy.js').Enemy} enemy
   * @param {number} damage
   * @param {{ source: 'melee' | 'arrow', from: { x: number, z: number }, heavy?: boolean, stagger?: number, unblockable?: boolean }} opts
   */
  hitEnemy(enemy, damage, { source, from, heavy = false, stagger = 0, unblockable = false }) {
    if (!enemy.alive) return null;
    const unaware = !enemy.aware;
    const result = enemy.takeDamage(damage, from, { blockable: !unblockable });
    const at = { x: enemy.x, y: enemy.y + 1, z: enemy.z };
    if (result.evaded) {
      this.bus.emit('combat:evaded', { at });
      return result;
    }
    if (result.blocked) {
      this.effects.burst(at, '#cfd8e3', 8);
      this.game.hitStop(0.04);
      this.bus.emit('combat:blocked', { target: enemy.id, at });
      return result;
    }
    this.effects.burst(at, heavy ? '#ffb020' : '#fff1c1', heavy ? 18 : 10);
    this.effects.addShake(heavy ? 0.6 : 0.3);
    this.game.hitStop(heavy ? 0.11 : 0.06);
    this.bus.emit('combat:hit', {
      heavy,
      kill: result.killed,
      damage: result.damage,
      target: enemy.id,
      at,
    });
    // Schwere Angreifer lassen sich nicht aus ihrem Ausholen treten.
    if (stagger && !(enemy.config.telegraph && enemy.state === 'attack')) enemy.stagger(stagger);
    if (source === 'arrow') this.onXp('bow', 3);
    else this.onXp('oneHanded', 2);
    if (result.killed) this.onKill(enemy, { unaware, source });
    return result;
  }

  /** @param {number} _dt */
  update(_dt) {
    const player = this.player;
    const enemies = this.getEnemies();

    // Flinke Gegner versuchen, einem neuen Schlag auszuweichen.
    if (player.swingId !== this.seenSwing) {
      this.seenSwing = player.swingId;
      for (const enemy of enemies) {
        const p = player.position;
        if (Math.hypot(enemy.x - p.x, enemy.z - p.z) < EVADE_NOTICE) enemy.tryEvade(p);
      }
    }

    // Spieler trifft Gegner und Kisten.
    const hb = player.activeHitbox();
    if (hb) {
      if (hb.key !== this.swingKey || player.swingId !== this.swingId) {
        this.swingKey = hb.key;
        this.swingId = player.swingId;
        this.swingHits.clear();
      }
      for (const enemy of enemies) {
        if (!enemy.alive || this.swingHits.has(enemy)) continue;
        if (!isInArc(hb, hb.facing, enemy.position, hb.range, hb.arc)) continue;
        this.swingHits.add(enemy);
        this.hitEnemy(enemy, hb.damage, {
          source: 'melee',
          from: player.position,
          heavy: hb.heavy,
          stagger: hb.stagger,
          unblockable: hb.unblockable,
        });
      }
      this.crates.hitWithin(
        (t) => isInArc(hb, hb.facing, { x: t.x, z: t.z }, hb.range + 0.4, hb.arc),
        hb.facing,
        hb.heavy ? 7 : 3.5,
      );
    }

    // Gegner trifft Spieler.
    for (const enemy of enemies) {
      const ehb = enemy.activeHitbox();
      if (!ehb) continue;
      if (this.enemyHitIds.get(enemy.id) === enemy.attackId) continue;
      if (!isInArc(ehb, ehb.facing, player.position, ehb.range, ehb.arc)) continue;
      this.enemyHitIds.set(enemy.id, enemy.attackId);
      const result = player.takeDamage(ehb.damage, enemy.position);
      if (result.parried) {
        this.bus.emit('combat:parried');
        enemy.stagger(PARRY_STAGGER);
        this.effects.addShake(0.35);
        this.game.hitStop(0.12);
        const p = player.position;
        this.effects.burst({ x: p.x, y: p.y + 1.2, z: p.z }, '#ffe27a', 20);
      } else if (result.hit) {
        this.effects.addShake(result.blocked ? 0.15 : 0.4);
        this.game.hitStop(result.blocked ? 0.04 : 0.07);
        const p = player.position;
        this.effects.burst(
          { x: p.x, y: p.y + 1, z: p.z },
          result.blocked ? '#9fd3ff' : '#ff5a5a',
          result.blocked ? 8 : 12,
        );
      }
    }
  }

  /** Nach dem Tod des Spielers: alle Schlag- und Trefferzustände zurücksetzen. */
  reset() {
    this.swingKey = null;
    this.swingHits.clear();
    this.enemyHitIds.clear();
  }
}
