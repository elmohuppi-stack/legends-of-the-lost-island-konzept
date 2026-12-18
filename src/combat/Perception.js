/**
 * Wahrnehmung: sehen (Sichtkegel-Vereinfachung: Entfernung) und hören (Lärm in der Nähe).
 * Schleichen verkleinert die Sichtweite.
 */

/** Gegner nehmen Lärm (Sprint, Kampf) aus dieser Entfernung wahr, mal Hörfaktor des Gegners. */
export const NOISY_HEARING_BONUS = 1;

/**
 * @param {object} enemy
 * @param {number} enemy.sight Sichtweite in Metern
 * @param {number} enemy.hearing Hörweite in Metern
 * @param {number} dist Abstand zum Spieler
 * @param {object} player
 * @param {boolean} player.sneaking
 * @param {boolean} player.noisy Sprint oder Kampf in den letzten Sekunden
 * @param {number} sneakMult Sichtfaktor beim Schleichen (z. B. 0.6)
 * @returns {boolean}
 */
export function perceives(enemy, dist, player, sneakMult = 1) {
  const sight = player.sneaking ? enemy.sight * sneakMult : enemy.sight;
  if (dist <= sight) return true;
  if (player.noisy && dist <= enemy.hearing * NOISY_HEARING_BONUS) return true;
  return false;
}
