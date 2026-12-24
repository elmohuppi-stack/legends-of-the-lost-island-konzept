import { AttackTokens } from './AttackTokens.js';
import { perceives } from './Perception.js';

const ALARM_RANGE = 14;
const MIN_GAP = 0.7;

/**
 * Die Gegner eines Ortes (Insel oder Dungeon): Wahrnehmung, Angriffs-Token, Abstand halten.
 */
export class EnemyGroup {
  /**
   * @param {import('./Enemy.js').Enemy[]} enemies
   * @param {object} [opts]
   * @param {(enemy: { x: number, z: number }, player: { x: number, z: number }) => boolean} [opts.canSee]
   *   In Dungeons verdecken Wände die Sicht.
   */
  constructor(enemies, { canSee = () => true } = {}) {
    this.enemies = enemies;
    this.canSee = canSee;
    this.tokens = new AttackTokens(2);
  }

  /**
   * Gegner wahrnehmen lassen, Angriffe takten und sie ticken lassen.
   * @param {number} dt
   * @param {object} ctx
   * @param {{ x: number, z: number }} ctx.player
   * @param {boolean} ctx.playerDead
   * @param {{ sneaking: boolean, noisy: boolean }} ctx.stealth
   * @param {number} ctx.sneakMult
   */
  update(dt, ctx) {
    const releaseToken = (id) => this.tokens.release(id);
    for (const enemy of this.enemies) {
      let seen = false;
      let hasToken = false;
      if (enemy.alive) {
        const dist = Math.hypot(ctx.player.x - enemy.x, ctx.player.z - enemy.z);
        seen =
          !ctx.playerDead &&
          perceives(enemy.config, dist, ctx.stealth, ctx.sneakMult) &&
          this.canSee(enemy, ctx.player);
        if (seen && dist < enemy.config.range + 2) hasToken = this.tokens.request(enemy.id);
      }
      enemy.update(dt, {
        player: ctx.player,
        playerDead: ctx.playerDead,
        perceives: seen,
        hasToken,
        releaseToken,
      });
    }
    this.#separate();
  }

  /** Gegner schieben sich gegenseitig auseinander, damit sie nicht ineinander stehen. */
  #separate() {
    const live = this.enemies.filter((e) => e.alive && e.group.visible);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d === 0) {
          dx = 0.01;
          dz = 0;
          d = 0.01;
        }
        if (d >= MIN_GAP) continue;
        const push = (MIN_GAP - d) / 2;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
  }

  /** Gegner im Umkreis eines fliehenden Gegners alarmieren. @param {import('./Enemy.js').Enemy} source */
  alarm(source) {
    for (const other of this.enemies) {
      if (other === source || !other.alive) continue;
      if (Math.hypot(other.x - source.x, other.z - source.z) < ALARM_RANGE) other.alarm();
    }
  }

  /** Lebende Gegner kehren an ihren Platz zurück, besiegte bleiben besiegt. */
  reset() {
    for (const enemy of this.enemies) {
      if (enemy.alive) enemy.reset();
    }
    this.tokens.clear();
  }
}
