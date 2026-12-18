import { isInArc } from './Geometry.js';

/**
 * Verbindet Spieler, Gegner und Kisten: prüft Treffer pro Schlag einmal,
 * wendet Schaden an und löst Trefferwirkung aus (Hit-Stop, Partikel, Wackeln).
 */
export class CombatSystem {
  /**
   * @param {object} deps
   * @param {import('../characters/Player.js').Player} deps.player
   * @param {() => import('./Goblin.js').Goblin[]} deps.getGoblins
   * @param {import('../world/Crates.js').Crates} deps.crates
   * @param {import('../engine/EventBus.js').EventBus} deps.bus
   * @param {import('../engine/Game.js').Game} deps.game
   * @param {import('../effects/Effects.js').Effects} deps.effects
   */
  constructor({ player, getGoblins, crates, bus, game, effects }) {
    this.player = player;
    this.getGoblins = getGoblins;
    this.crates = crates;
    this.bus = bus;
    this.game = game;
    this.effects = effects;
    /** Pro Schlag: welche Gegner schon getroffen wurden. */
    this.playerSwingKey = null;
    this.playerSwingId = -1;
    this.playerSwingHits = new Set();
    /** Pro Gegner-Angriff: wurde der Spieler schon getroffen? */
    this.goblinHitIds = new Map();
  }

  /** @param {number} _dt */
  update(_dt) {
    const player = this.player;
    const goblins = this.getGoblins();

    // Spieler trifft Gegner und Kisten.
    const hb = player.activeHitbox();
    if (hb) {
      if (hb.key !== this.playerSwingKey || player.swingId !== this.playerSwingId) {
        this.playerSwingKey = hb.key;
        this.playerSwingId = player.swingId;
        this.playerSwingHits.clear();
      }
      for (const g of goblins) {
        if (!g.alive || this.playerSwingHits.has(g)) continue;
        if (!isInArc(hb, hb.facing, g.position, hb.range, hb.arc)) continue;
        this.playerSwingHits.add(g);
        const heavy = hb.key === 'heavy';
        g.takeDamage(hb.damage, player.position);
        const kill = !g.alive;
        this.effects.burst(
          { x: g.x, y: g.y + 1, z: g.z },
          heavy ? '#ffb020' : '#fff1c1',
          heavy ? 18 : 10,
        );
        this.effects.addShake(heavy ? 0.6 : 0.3);
        this.game.hitStop(heavy ? 0.11 : 0.06);
        this.bus.emit('combat:hit', { heavy, kill, damage: hb.damage, target: g.id });
      }
      this.crates.hitWithin(
        (t) => isInArc(hb, hb.facing, { x: t.x, z: t.z }, hb.range + 0.4, hb.arc),
        hb.facing,
        hb.key === 'heavy' ? 7 : 3.5,
      );
    }

    // Gegner trifft Spieler.
    for (const g of goblins) {
      const ghb = g.activeHitbox();
      if (!ghb) {
        continue;
      }
      if (this.goblinHitIds.get(g.id) === g.attackId) continue;
      if (!isInArc(ghb, ghb.facing, player.position, ghb.range, ghb.arc)) continue;
      this.goblinHitIds.set(g.id, g.attackId);
      const result = player.takeDamage(ghb.damage, g.position);
      if (result.hit) {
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
}
