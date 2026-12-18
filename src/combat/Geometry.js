/**
 * Geometrie für Treffererkennung in der XZ-Ebene. Reine Funktionen, testbar.
 */

/**
 * Liegt `target` im Kreisbogen (Sektor) vor `origin`?
 * @param {{ x: number, z: number }} origin
 * @param {{ x: number, z: number }} facing Blickrichtung (muss nicht normiert sein)
 * @param {{ x: number, z: number }} target
 * @param {number} range Reichweite in Metern
 * @param {number} arcDegrees Öffnungswinkel des Sektors (gesamt)
 */
export function isInArc(origin, facing, target, range, arcDegrees) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < 1e-6) return true;
  const fl = Math.hypot(facing.x, facing.z);
  if (fl < 1e-6) return false;
  const cos = (dx * facing.x + dz * facing.z) / (dist * fl);
  const halfArc = ((arcDegrees / 2) * Math.PI) / 180;
  return Math.acos(Math.min(1, Math.max(-1, cos))) <= halfArc;
}

/**
 * Schiebt einen Punkt aus allen Kreis-Kollidern heraus.
 * @param {{ x: number, z: number }} p wird verändert
 * @param {number} radius Radius des Körpers
 * @param {{ x: number, z: number, r: number }[]} circles
 * @returns {boolean} true, wenn etwas verschoben wurde
 */
export function pushOutOfCircles(p, radius, circles) {
  let moved = false;
  for (const c of circles) {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const min = c.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    if (d < 1e-6) {
      p.x = c.x + min;
    } else {
      p.x = c.x + (dx / d) * min;
      p.z = c.z + (dz / d) * min;
    }
    moved = true;
  }
  return moved;
}
