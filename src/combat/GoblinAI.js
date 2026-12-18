/**
 * Zustandsautomat des Goblins. Die Entscheidung ist eine reine Funktion:
 * aus Zustand und Umgebung wird der nächste Zustand berechnet. So ist sie testbar.
 *
 * Zustände: idle → alert → chase → attack → (chase) …, hurt, dead, return.
 */

export const SIGHT_RANGE = 9;
export const GIVE_UP_RANGE = 18;
export const ATTACK_RANGE = 1.5;
export const ALERT_TIME = 0.5;

/**
 * @typedef {'idle'|'alert'|'chase'|'attack'|'hurt'|'dead'|'return'} GoblinState
 * @typedef {object} GoblinContext
 * @property {number} dist Abstand zum Spieler
 * @property {number} homeDist Abstand zum Heimatpunkt
 * @property {boolean} alive
 * @property {boolean} playerDead
 * @property {boolean} attackReady Angriffs-Abklingzeit vorbei
 * @property {number} stateTime Sekunden seit Zustandswechsel
 * @property {boolean} staggered Hat gerade einen Treffer abbekommen
 */

/**
 * @param {GoblinState} state
 * @param {GoblinContext} c
 * @returns {GoblinState}
 */
export function decideNext(state, c) {
  if (!c.alive) return 'dead';
  if (state === 'dead') return 'dead';
  if (c.staggered && state !== 'attack') return 'hurt';

  switch (state) {
    case 'hurt':
      if (c.stateTime < 0.35) return 'hurt';
      return c.playerDead ? 'return' : 'chase';

    case 'idle':
      if (!c.playerDead && c.dist < SIGHT_RANGE) return 'alert';
      return 'idle';

    case 'alert':
      if (c.playerDead) return 'return';
      if (c.stateTime < ALERT_TIME) return 'alert';
      return 'chase';

    case 'chase':
      if (c.playerDead || c.dist > GIVE_UP_RANGE) return 'return';
      if (c.dist <= ATTACK_RANGE && c.attackReady) return 'attack';
      return 'chase';

    case 'attack':
      if (c.stateTime < ATTACK_DURATION) return 'attack';
      return c.playerDead ? 'return' : 'chase';

    case 'return':
      if (!c.playerDead && c.dist < SIGHT_RANGE) return 'alert';
      if (c.homeDist < 0.6) return 'idle';
      return 'return';

    default:
      return 'idle';
  }
}

/** Dauer des Angriffs (Ausholen + Schlag + Erholung) in Sekunden. */
export const ATTACK_DURATION = 1.0;
/** Zeitpunkt im Angriff, ab dem der Schlag trifft. */
export const ATTACK_HIT_START = 0.45;
export const ATTACK_HIT_END = 0.6;
