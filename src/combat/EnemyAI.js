/**
 * Zustandsautomat für alle Gegner. Die Entscheidung ist eine reine Funktion:
 * aus Zustand und Umgebung wird der nächste Zustand berechnet. So ist sie testbar.
 *
 * Zustände: idle → alert → chase → attack → chase …; hurt; flee (Goblins bei wenig Leben);
 * return (zurück zum Platz); dead.
 */

export const ALERT_TIME = 0.5;
export const GIVE_UP_RANGE = 18;
export const FLEE_HP_RATIO = 0.25;
export const FLEE_TIME = 6;
export const STAGGER_TIME = 0.35;

/**
 * @typedef {'idle'|'alert'|'chase'|'attack'|'hurt'|'flee'|'return'|'dead'} EnemyState
 * @typedef {object} EnemyContext
 * @property {number} dist Abstand zum Spieler
 * @property {number} homeDist Abstand zum Platz
 * @property {boolean} alive
 * @property {boolean} playerDead
 * @property {boolean} aware Gegner hat den Spieler wahrgenommen
 * @property {boolean} attackReady Abklingzeit vorbei
 * @property {boolean} hasToken Darf gerade angreifen (Angriffs-Token)
 * @property {number} stateTime Sekunden seit dem letzten Zustandswechsel
 * @property {boolean} staggered Hat gerade einen Treffer abbekommen
 * @property {number} hpRatio Lebensanteil 0..1
 * @property {boolean} canFlee Diese Art flieht bei wenig Leben
 * @property {number} attackRange
 * @property {number} attackDuration
 * @property {number} sightRange
 */

/**
 * @param {EnemyState} state
 * @param {EnemyContext} c
 * @returns {EnemyState}
 */
export function decideNext(state, c) {
  if (!c.alive || state === 'dead') return 'dead';
  if (c.staggered && state !== 'attack' && state !== 'flee') return 'hurt';

  switch (state) {
    case 'hurt':
      if (c.stateTime < STAGGER_TIME) return 'hurt';
      return c.playerDead ? 'return' : 'chase';

    case 'idle':
      return !c.playerDead && c.aware ? 'alert' : 'idle';

    case 'alert':
      if (c.playerDead) return 'return';
      if (c.stateTime < ALERT_TIME) return 'alert';
      return 'chase';

    case 'chase':
      if (c.playerDead || c.dist > GIVE_UP_RANGE) return 'return';
      if (c.canFlee && c.hpRatio < FLEE_HP_RATIO) return 'flee';
      if (c.dist <= c.attackRange && c.attackReady && c.hasToken) return 'attack';
      return 'chase';

    case 'attack':
      if (c.stateTime < c.attackDuration) return 'attack';
      return c.playerDead ? 'return' : 'chase';

    case 'flee':
      if (c.stateTime < FLEE_TIME) return 'flee';
      return 'return';

    case 'return':
      if (!c.playerDead && c.aware) return 'alert';
      return c.homeDist < 0.6 ? 'idle' : 'return';

    default:
      return 'idle';
  }
}
