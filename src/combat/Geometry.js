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
 * @typedef {{ x: number, z: number, r: number }} Circle
 * @typedef {{ x: number, z: number, hw: number, hd: number, yaw?: number }} Box
 *   Halbe Maße; `yaw` dreht den Quader wie `rotation.y` in Three.js
 * @typedef {Circle | Box} Collider
 */

/**
 * Schiebt einen Punkt aus allen Kollidern (Kreise und Quader) heraus.
 * @param {{ x: number, z: number }} p wird verändert
 * @param {number} radius Radius des Körpers
 * @param {Collider[]} colliders
 * @returns {boolean} true, wenn etwas verschoben wurde
 */
export function pushOutOfColliders(p, radius, colliders) {
  let moved = false;
  for (const c of colliders) {
    if ('hw' in c) {
      moved = pushOutOfBox(p, radius, c) || moved;
      continue;
    }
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

/** Punkt in den ungedrehten Raum des Quaders, Ursprung in seiner Mitte. */
function toLocal(box, x, z) {
  const dx = x - box.x;
  const dz = z - box.z;
  if (!box.yaw) return { x: dx, z: dz };
  const c = Math.cos(box.yaw);
  const s = Math.sin(box.yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** @param {{ x: number, z: number }} p @param {number} radius @param {Box} box */
function pushOutOfBox(p, radius, box) {
  const local = toLocal(box, p.x, p.z);
  if (!pushOutLocal(local, radius, box)) return false;
  const c = Math.cos(box.yaw ?? 0);
  const s = Math.sin(box.yaw ?? 0);
  p.x = box.x + local.x * c + local.z * s;
  p.z = box.z - local.x * s + local.z * c;
  return true;
}

/** @param {{ x: number, z: number }} p @param {number} radius @param {Box} box */
function pushOutLocal(p, radius, box) {
  const dx = p.x;
  const dz = p.z;
  const overX = box.hw - Math.abs(dx);
  const overZ = box.hd - Math.abs(dz);
  if (overX > 0 && overZ > 0) {
    // Mitte liegt im Quader: über die nächste Seite hinaus.
    if (overX < overZ) p.x = (dx < 0 ? -1 : 1) * (box.hw + radius);
    else p.z = (dz < 0 ? -1 : 1) * (box.hd + radius);
    return true;
  }
  const nx = Math.min(box.hw, Math.max(-box.hw, dx));
  const nz = Math.min(box.hd, Math.max(-box.hd, dz));
  const d = Math.hypot(p.x - nx, p.z - nz);
  if (d >= radius || d < 1e-9) return false;
  p.x = nx + ((p.x - nx) / d) * radius;
  p.z = nz + ((p.z - nz) / d) * radius;
  return true;
}

/**
 * Liegt der Punkt (mit Abstand `pad`) in einem Kollider?
 * @param {Collider} c
 * @param {number} x
 * @param {number} z
 * @param {number} [pad=0]
 */
export function insideCollider(c, x, z, pad = 0) {
  if ('hw' in c) {
    const local = toLocal(c, x, z);
    return Math.abs(local.x) < c.hw + pad && Math.abs(local.z) < c.hd + pad;
  }
  return Math.hypot(x - c.x, z - c.z) < c.r + pad;
}

/**
 * Verstellt ein Quader (Wand, Tor) die gerade Linie zwischen zwei Punkten?
 * @param {{ x: number, z: number }} a
 * @param {{ x: number, z: number }} b
 * @param {Collider[]} colliders Kreise werden nicht beachtet
 */
export function lineBlocked(a, b, colliders) {
  for (const c of colliders) {
    if (!('hw' in c)) continue;
    let enter = 0;
    let leave = 1;
    const from = toLocal(c, a.x, a.z);
    const to = toLocal(c, b.x, b.z);
    for (const [start, delta, half] of [
      [from.x, to.x - from.x, c.hw],
      [from.z, to.z - from.z, c.hd],
    ]) {
      if (Math.abs(delta) < 1e-9) {
        if (Math.abs(start) >= half) leave = -1;
        continue;
      }
      const t1 = (-half - start) / delta;
      const t2 = (half - start) / delta;
      enter = Math.max(enter, Math.min(t1, t2));
      leave = Math.min(leave, Math.max(t1, t2));
    }
    if (enter < leave) return true;
  }
  return false;
}
