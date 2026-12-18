import * as THREE from 'three';

/** Halbe Kantenlänge der spielbaren Insel-Fläche in Metern (100 × 100 m). */
export const HALF_SIZE = 50;

/** Radius um den Startpunkt, in dem das Gelände völlig eben ist. */
export const FLAT_RADIUS = 14;
/** Mitte und Radius des Dorfes (ebenes Gelände). */
export const VILLAGE_CENTER = { x: -22, z: 0 };
export const VILLAGE_RADIUS = 13;

/**
 * Höhe des Geländes an Position (x, z). Rein analytisch und deterministisch:
 * gleiche Eingabe, gleiche Höhe. Dadurch kann Kollision ohne Raycasts auskommen.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function heightAt(x, z) {
  const raw =
    2.4 * Math.sin(x * 0.05) * Math.cos(z * 0.06) +
    1.1 * Math.sin(x * 0.13 + z * 0.07 + 1.3) +
    0.35 * Math.sin(x * 0.31) * Math.cos(z * 0.27);
  // Weicher Übergang von eben (Start und Dorf) zum Gelände.
  const toStart = THREE.MathUtils.smoothstep(Math.hypot(x, z), FLAT_RADIUS, FLAT_RADIUS + 10);
  const toVillage = THREE.MathUtils.smoothstep(
    Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z),
    VILLAGE_RADIUS,
    VILLAGE_RADIUS + 10,
  );
  return raw * Math.min(toStart, toVillage);
}

/**
 * Baut das sichtbare Gelände als Mesh mit Vertex-Farben (Gras, Weg, Erde).
 * @param {number} [segments=100]
 * @returns {THREE.Mesh}
 */
export function createTerrainMesh(segments = 100) {
  const size = HALF_SIZE * 2;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color('#7fb35a');
  const grassDark = new THREE.Color('#5d9444');
  const dirt = new THREE.Color('#9c7a4e');
  const path = new THREE.Color('#c9a66b');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    // Gras mit leichter Helligkeitsvariation, Erde an steilen oder hohen Stellen.
    const variation = 0.5 + 0.5 * Math.sin(x * 0.7) * Math.cos(z * 0.9);
    tmp.copy(grassDark).lerp(grass, variation);
    if (h > 2.2) tmp.lerp(dirt, Math.min((h - 2.2) / 1.5, 1));
    // Weg vom Start nach Osten (entlang z = 0).
    if (x > FLAT_RADIUS && Math.abs(z) < 1.4) tmp.lerp(path, 0.85);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
