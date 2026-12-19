import * as THREE from 'three';
import { heightAt, isWaterAt, HALF_SIZE } from './Terrain.js';

/**
 * Kleine, deterministische Zufallszahlen (mulberry32). Gleicher Seed, gleiche Welt.
 * @param {number} seed
 * @returns {() => number} Funktion, die Werte in [0, 1) liefert
 */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @typedef {{ x: number, z: number, r: number }} Circle
 */

/**
 * Baut Bäume und Felsen im Toy-Stil (klare Formen, flache Farben) als InstancedMesh:
 * pro Art ein Draw-Call statt eines Meshes je Baum. Die Platzierung ist seed-basiert,
 * gleicher Seed ergibt dieselbe Welt. Liefert zusätzlich Kreis-Kollider in der XZ-Ebene.
 * @param {object} opts
 * @param {number} [opts.seed=1]
 * @param {{ x: number, z: number, radius: number }[]} [opts.keepClear] Bereiche ohne Props
 * @returns {{ group: THREE.Group, colliders: Circle[] }}
 */
export function createProps({ seed = 1, keepClear = [] } = {}) {
  const rand = seededRandom(seed);
  const group = new THREE.Group();
  /** @type {Circle[]} */
  const colliders = [];

  const crownColors = ['#2f7d4a', '#3c8f4f', '#2a6e44'].map((c) => new THREE.Color(c));
  const isClear = (x, z, margin) =>
    keepClear.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + margin);

  // Platzierung: Die Reihenfolge der Zufallsaufrufe bestimmt die Welt und bleibt fest.
  /** @type {{ x: number, y: number, z: number, rotY: number, s: number, crown: THREE.Color }[]} */
  const trees = [];
  /** @type {{ x: number, y: number, z: number, s: number, rot: THREE.Euler }[]} */
  const rocks = [];

  // Anzahl skaliert mit der Inselfläche (240 × 240 m statt 100 × 100 m).
  const placeCount = { trees: 220, rocks: 110 };
  let attempts = 0;

  while ((trees.length < placeCount.trees || rocks.length < placeCount.rocks) && attempts < 20000) {
    attempts += 1;
    const x = (rand() * 2 - 1) * (HALF_SIZE - 3);
    const z = (rand() * 2 - 1) * (HALF_SIZE - 3);
    const wantTree =
      trees.length < placeCount.trees && (rocks.length >= placeCount.rocks || rand() < 0.66);
    const margin = wantTree ? 1.2 : 1.0;
    if (isClear(x, z, margin)) continue;
    if (isWaterAt(x, z)) continue;
    // Bäume nicht auf Hänge setzen, Felsen dürfen überall liegen.
    if (wantTree && Math.abs(heightAt(x + 1, z) - heightAt(x - 1, z)) > 0.8) continue;
    // Zu dichte Props vermeiden.
    if (colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + (wantTree ? 0.8 : 0.5)))
      continue;

    const y = heightAt(x, z);
    if (wantTree) {
      const crown = crownColors[Math.floor(rand() * crownColors.length)];
      const rotY = rand() * Math.PI * 2;
      const s = 0.8 + rand() * 0.5;
      trees.push({ x, y, z, rotY, s, crown });
      colliders.push({ x, z, r: 0.45 * s });
    } else {
      const s = 0.6 + rand() * 0.8;
      const rot = new THREE.Euler(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      rocks.push({ x, y: y + 0.15 * s, z, s, rot });
      colliders.push({ x, z, r: 0.7 * s });
    }
  }

  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  // Bäume: Stamm und Krone als je ein InstancedMesh.
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6);
  trunkGeo.translate(0, 0.8, 0);
  const crownGeo = new THREE.ConeGeometry(1.1, 2.2, 7);
  crownGeo.translate(0, 2.6, 0);

  const trunkMesh = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.9 }),
    trees.length,
  );
  // Kronenfarbe pro Instanz über instanceColor, daher Material in Weiß.
  const crownMesh = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, flatShading: true }),
    trees.length,
  );
  trees.forEach((t, i) => {
    pos.set(t.x, t.y, t.z);
    quat.setFromEuler(new THREE.Euler(0, t.rotY, 0));
    scale.setScalar(t.s);
    matrix.compose(pos, quat, scale);
    trunkMesh.setMatrixAt(i, matrix);
    crownMesh.setMatrixAt(i, matrix);
    crownMesh.setColorAt(i, t.crown);
  });
  trunkMesh.castShadow = true;
  crownMesh.castShadow = true;
  group.add(trunkMesh, crownMesh);

  // Felsen: ein InstancedMesh.
  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  rockGeo.scale(1, 0.7, 1);
  const rockMesh = new THREE.InstancedMesh(
    rockGeo,
    new THREE.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.85, flatShading: true }),
    rocks.length,
  );
  rocks.forEach((r, i) => {
    pos.set(r.x, r.y, r.z);
    quat.setFromEuler(r.rot);
    scale.setScalar(r.s);
    matrix.compose(pos, quat, scale);
    rockMesh.setMatrixAt(i, matrix);
  });
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  return { group, colliders };
}
