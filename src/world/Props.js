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
 * Baut Bäume und Felsen im Toy-Stil (klare Formen, flache Farben).
 * Liefert zusätzlich Kreis-Kollider in der XZ-Ebene.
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

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6);
  trunkGeo.translate(0, 0.8, 0);
  const crownGeo = new THREE.ConeGeometry(1.1, 2.2, 7);
  crownGeo.translate(0, 2.6, 0);
  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  rockGeo.scale(1, 0.7, 1);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.9 });
  const crownColors = ['#2f7d4a', '#3c8f4f', '#2a6e44'];
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#8a8f99',
    roughness: 0.85,
    flatShading: true,
  });

  const isClear = (x, z, margin) =>
    keepClear.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + margin);

  // Anzahl skaliert mit der Inselfläche (240 × 240 m statt 100 × 100 m).
  const placeCount = { trees: 220, rocks: 110 };
  let attempts = 0;
  let trees = 0;
  let rocks = 0;

  while ((trees < placeCount.trees || rocks < placeCount.rocks) && attempts < 20000) {
    attempts += 1;
    const x = (rand() * 2 - 1) * (HALF_SIZE - 3);
    const z = (rand() * 2 - 1) * (HALF_SIZE - 3);
    const wantTree = trees < placeCount.trees && (rocks >= placeCount.rocks || rand() < 0.66);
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
      const tree = new THREE.Group();
      tree.add(new THREE.Mesh(trunkGeo, trunkMat));
      const crown = new THREE.Mesh(
        crownGeo,
        new THREE.MeshStandardMaterial({
          color: crownColors[Math.floor(rand() * crownColors.length)],
          roughness: 0.8,
          flatShading: true,
        }),
      );
      crown.castShadow = true;
      tree.add(crown);
      tree.position.set(x, y, z);
      tree.rotation.y = rand() * Math.PI * 2;
      const s = 0.8 + rand() * 0.5;
      tree.scale.setScalar(s);
      tree.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      group.add(tree);
      colliders.push({ x, z, r: 0.45 * s });
      trees += 1;
    } else {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const s = 0.6 + rand() * 0.8;
      rock.scale.multiplyScalar(s);
      rock.position.set(x, y + 0.15 * s, z);
      rock.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
      colliders.push({ x, z, r: 0.7 * s });
      rocks += 1;
    }
  }

  return { group, colliders };
}
