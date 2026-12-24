/**
 * Automatische Ausrichtung auf den aktuellen Gegner. Reine Funktionen, testbar.
 * Den Gegner wählt man über die Kamera: Wer in Blickrichtung steht, hat Vorrang.
 */
import { lineBlocked } from './Geometry.js';

/** So nah muss ein Gegner sein, damit Schläge und Block sich auf ihn richten. */
export const MELEE_FOCUS_RANGE = 3.8;
export const BOW_FOCUS_RANGE = 28;
/** Der Bogen erfasst nur Gegner innerhalb dieses Winkels zur Blickrichtung (je Seite, Grad). */
export const BOW_CONE = 30;
/** Vorsprung des bisherigen Ziels, damit die Ausrichtung nicht hin und her springt. */
const MELEE_STICK = 0.7;
const BOW_STICK = (6 * Math.PI) / 180;

/**
 * Das Ziel unter den Gegnern: lebend, in Reichweite, nicht hinter einer Wand.
 * @template {{ x: number, z: number, alive: boolean }} T
 * @param {object} opts
 * @param {{ x: number, z: number }} opts.from Position der Figur
 * @param {{ x: number, z: number }} opts.look Blickrichtung der Kamera (normiert)
 * @param {T[]} opts.enemies
 * @param {import('./Geometry.js').Collider[]} [opts.colliders]
 * @param {T | null} [opts.current] bisheriges Ziel
 * @param {boolean} [opts.ranged] Bogen statt Nahkampf
 * @returns {T | null}
 */
export function pickTarget({
  from,
  look,
  enemies,
  colliders = [],
  current = null,
  ranged = false,
}) {
  const range = ranged ? BOW_FOCUS_RANGE : MELEE_FOCUS_RANGE;
  const cone = (BOW_CONE * Math.PI) / 180;
  let best = null;
  let bestScore = Infinity;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - from.x;
    const dz = enemy.z - from.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) continue;
    const cos = dist < 1e-6 ? 1 : (dx * look.x + dz * look.z) / dist;
    const angle = Math.acos(Math.min(1, Math.max(-1, cos)));
    if (ranged && angle > cone) continue;
    if (lineBlocked(from, enemy, colliders)) continue;
    // Nahkampf: nah geht vor, Blickrichtung zählt mit. Bogen: was am mittigsten steht.
    let score = ranged ? angle + dist * 0.002 : dist * (1 + angle / Math.PI);
    if (enemy === current) score -= ranged ? BOW_STICK : MELEE_STICK;
    if (score < bestScore) {
      best = enemy;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Abschussgeschwindigkeit, mit der ein Pfeil trotz Schwerkraft am Ziel ankommt.
 * @param {{ x: number, y: number, z: number }} from
 * @param {{ x: number, y: number, z: number }} to
 * @param {number} speed Geschwindigkeit über dem Boden
 * @param {number} gravity
 * @returns {{ x: number, y: number, z: number }}
 */
export function aimVelocity(from, to, speed, gravity) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const time = Math.max(Math.hypot(dx, dz), 0.5) / speed;
  return { x: dx / time, y: (to.y - from.y) / time + 0.5 * gravity * time, z: dz / time };
}
