/**
 * Deterministisches Wertrauschen in 2D. Reine Funktionen ohne Zustand,
 * damit Gelände, Wälder und Wiesen bei jedem Start gleich aussehen.
 */
function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Weiches Rauschen in [0, 1). @param {number} x @param {number} z */
export function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * u;
  const b = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * u;
  return a + (b - a) * v;
}

/** Drei Oktaven Rauschen in [0, 1). @param {number} x @param {number} z */
export function fbm(x, z) {
  return (
    valueNoise(x, z) * 0.57 +
    valueNoise(x * 2.1 + 17.3, z * 2.1 + 5.1) * 0.29 +
    valueNoise(x * 4.3 + 3.7, z * 4.3 + 29.9) * 0.14
  );
}
