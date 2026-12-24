import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, isWaterAt, isPathAt, HALF_SIZE, WATER_LEVEL } from './Terrain.js';
import { fbm, valueNoise } from './noise.js';
import { addWind } from './Wind.js';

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

/** Mehrere einfache Formen zu einer Geometrie verschmelzen. */
function merge(parts) {
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function cylinder(top, bottom, height, x, y, z, tilt = 0) {
  const g = new THREE.CylinderGeometry(top, bottom, height, 6);
  g.rotateZ(tilt);
  g.translate(x, y, z);
  return g;
}

function cone(radius, height, y, turn = 0) {
  const g = new THREE.ConeGeometry(radius, height, 7);
  g.rotateY(turn);
  g.translate(0, y, 0);
  return g;
}

function blob(radius, x, y, z, squash = 0.85) {
  const g = new THREE.IcosahedronGeometry(radius, 0);
  g.scale(1, squash, 1);
  g.translate(x, y, z);
  return g;
}

/** Die Baumarten: Stamm, Krone, Farben und Kollisionsradius. */
function treeKinds() {
  return {
    fir: {
      trunk: cylinder(0.16, 0.24, 1.4, 0, 0.7, 0),
      crown: merge([cone(1.25, 1.6, 1.75), cone(1.0, 1.45, 2.6, 0.4), cone(0.7, 1.3, 3.4, 0.9)]),
      colors: ['#2c6b45', '#35784a', '#235c41', '#3f7d3e'],
      bark: '#6b4527',
      radius: 0.45,
    },
    oak: {
      trunk: merge([
        cylinder(0.2, 0.32, 2, 0, 1, 0),
        cylinder(0.08, 0.12, 1, 0.35, 2, 0, -0.7),
        cylinder(0.08, 0.12, 0.9, -0.32, 1.85, 0.05, 0.75),
      ]),
      crown: merge([
        blob(1.25, 0, 3.05, 0),
        blob(0.85, 0.95, 2.6, 0.2),
        blob(0.9, -0.85, 2.7, -0.25),
        blob(0.75, 0.1, 3.8, 0.35),
        blob(0.7, -0.1, 2.5, 0.85),
      ]),
      colors: ['#5c9438', '#6fa23f', '#4b8434', '#8aa83c'],
      bark: '#73502f',
      radius: 0.55,
    },
    birch: {
      trunk: cylinder(0.09, 0.15, 2.7, 0, 1.35, 0),
      crown: merge([
        blob(0.7, 0, 3.0, 0, 1.15),
        blob(0.5, 0.35, 2.45, 0.1),
        blob(0.45, -0.3, 2.75, -0.2),
        blob(0.4, 0.05, 3.75, 0.05, 1.2),
      ]),
      colors: ['#94bd4a', '#a9c454', '#7fb044', '#c9b64a'],
      bark: '#e6e2d6',
      radius: 0.3,
    },
    dead: {
      trunk: merge([
        cylinder(0.07, 0.24, 2.8, 0, 1.4, 0),
        cylinder(0.03, 0.08, 1.1, 0.4, 2.1, 0, -0.85),
        cylinder(0.02, 0.07, 0.9, -0.3, 2.55, 0, 0.8),
      ]),
      crown: null,
      colors: [],
      bark: '#8d7f70',
      radius: 0.3,
    },
  };
}

/** Baumart je nach Lage: oben nur Nadelwald, sonst Haine aus Laubbäumen und Birken. */
function pickKind(x, z, h, roll) {
  if (roll < 0.035) return 'dead';
  if (h > 4) return 'fir';
  const grove = valueNoise(x * 0.035 + 50, z * 0.035 + 80);
  if (grove > 0.6) return roll < 0.8 ? 'oak' : 'birch';
  if (grove > 0.45) return roll < 0.6 ? 'birch' : 'fir';
  return roll < 0.88 ? 'fir' : 'oak';
}

/**
 * Baut Bäume, Felsen und Unterwuchs im Toy-Stil (klare Formen, flache Farben) als InstancedMesh:
 * pro Art ein Draw-Call statt eines Meshes je Pflanze. Die Platzierung ist seed-basiert,
 * gleicher Seed ergibt dieselbe Welt. Bäume stehen in Wäldchen mit Lichtungen dazwischen.
 * Liefert zusätzlich Kreis-Kollider in der XZ-Ebene (nur Bäume und Felsen).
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
  const kinds = treeKinds();

  const isClear = (x, z, margin) =>
    keepClear.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + margin);
  const isFree = (x, z, gap) => !colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + gap);
  const spot = () => [(rand() * 2 - 1) * (HALF_SIZE - 3), (rand() * 2 - 1) * (HALF_SIZE - 3)];
  const forestAt = (x, z) => fbm(x * 0.04 + 3, z * 0.04 + 11);

  /** @type {Record<string, any[]>} */
  const trees = { fir: [], oak: [], birch: [], dead: [] };
  const rocks = [];

  // Platzierung: Die Reihenfolge der Zufallsaufrufe bestimmt die Welt und bleibt fest.
  let treeCount = 0;
  for (let attempts = 0; treeCount < 460 && attempts < 20000; attempts++) {
    const [x, z] = spot();
    const roll = rand();
    const size = rand();
    const turn = rand() * Math.PI * 2;
    const tone = rand();
    // Dichter Wald, sonst nur einzelne Bäume.
    if (forestAt(x, z) < 0.55 && rand() > 0.07) continue;
    if (isClear(x, z, 1.2) || isWaterAt(x, z) || isPathAt(x, z, 1.5)) continue;
    const y = heightAt(x, z);
    // Nicht am Strand, nicht über der Baumgrenze, nicht an Steilhängen.
    if (y < WATER_LEVEL + 1 || y > 13) continue;
    if (Math.abs(heightAt(x + 1, z) - heightAt(x - 1, z)) > 0.8) continue;
    if (!isFree(x, z, 1.3)) continue;
    const name = pickKind(x, z, y, roll);
    const kind = kinds[name];
    const s = 0.75 + size * 0.6;
    trees[name].push({ x, y: y - 0.05, z, s, turn, color: kind.colors[Math.floor(tone * 4)] });
    colliders.push({ x, z, r: kind.radius * s });
    treeCount += 1;
  }

  for (let attempts = 0; rocks.length < 130 && attempts < 8000; attempts++) {
    const [x, z] = spot();
    const s = 0.5 + rand() * 0.9;
    const turn = rand() * Math.PI * 2;
    const tilt = rand() * 0.4;
    const tone = rand();
    if (isClear(x, z, 1) || isWaterAt(x, z) || isPathAt(x, z, 1) || !isFree(x, z, 0.5)) continue;
    rocks.push({
      x,
      y: heightAt(x, z) + 0.12 * s,
      z,
      s,
      turn,
      tilt,
      color: ['#8a8f99', '#97948c', '#7c838c', '#8b9385'][Math.floor(tone * 4)],
    });
    colliders.push({ x, z, r: 0.7 * s });
  }

  // Unterwuchs ohne Kollision: Büsche und Farne am Waldrand, Schilf am Ufer.
  const scatter = (count, accept) => {
    const list = [];
    for (let attempts = 0; list.length < count && attempts < count * 40; attempts++) {
      const [x, z] = spot();
      const s = 0.6 + rand() * 0.8;
      const turn = rand() * Math.PI * 2;
      const tone = rand();
      const y = heightAt(x, z);
      if (isClear(x, z, -1) || isPathAt(x, z, 0.6) || !accept(x, z, y)) continue;
      list.push({ x, y: y - 0.04, z, s, turn, tone });
    }
    return list;
  };
  const dry = (y) => y > WATER_LEVEL + 1 && y < 11;
  const bushes = scatter(550, (x, z, y) => dry(y) && forestAt(x, z) > 0.48);
  const ferns = scatter(800, (x, z, y) => dry(y) && forestAt(x, z) > 0.55);
  const reeds = scatter(900, (x, z, y) => y > WATER_LEVEL - 0.35 && y < WATER_LEVEL + 0.45);

  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();
  const color = new THREE.Color();

  /** Alle Instanzen einer Form; Farbe je Instanz, daher Material in Weiß oder fest. */
  const add = (geometry, items, { base = '#ffffff', colorOf, wind, shadow = true } = {}) => {
    if (!items.length) return;
    const material = new THREE.MeshStandardMaterial({
      color: base,
      roughness: 0.85,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    if (wind) addWind(material, wind);
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((it, i) => {
      pos.set(it.x, it.y, it.z);
      quat.setFromEuler(euler.set(it.tilt ?? 0, it.turn, it.tilt ?? 0));
      scale.setScalar(it.s);
      mesh.setMatrixAt(i, matrix.compose(pos, quat, scale));
      if (colorOf) mesh.setColorAt(i, color.set(colorOf(it)));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  for (const [name, kind] of Object.entries(kinds)) {
    add(kind.trunk, trees[name], { base: kind.bark });
    if (kind.crown) {
      add(kind.crown, trees[name], {
        colorOf: (t) => t.color,
        wind: { strength: 0.022, base: 1.2 },
      });
    }
  }

  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  rockGeo.scale(1, 0.7, 1);
  add(rockGeo, rocks, { colorOf: (r) => r.color });

  const bushGeo = merge([
    blob(0.45, 0, 0.3, 0),
    blob(0.32, 0.4, 0.2, 0.1),
    blob(0.3, -0.35, 0.22, -0.15),
    blob(0.25, 0.05, 0.2, 0.38),
  ]);
  const bushColors = ['#3f7a35', '#558c38', '#2f6b3c', '#6d8f34'];
  add(bushGeo, bushes, {
    colorOf: (b) => bushColors[Math.floor(b.tone * 4)],
    wind: { strength: 0.05, base: 0.15 },
  });

  // Farn: sieben flache Wedel im Kreis.
  const frond = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0, 0.35, 0.34, 0.13, 0.7, 0.14, 0, 0, 0, 0, 0.7, 0.14, 0, 0.35, 0.34, -0.13],
        3,
      ),
    );
    g.computeVertexNormals();
    return g;
  };
  const fernGeo = mergeGeometries(
    Array.from({ length: 7 }, (_, i) => frond().rotateY((i / 7) * Math.PI * 2)),
  );
  add(fernGeo, ferns, {
    colorOf: (f) => (f.tone < 0.5 ? '#4f8f36' : '#67a23c'),
    wind: { strength: 0.12 },
    shadow: false,
  });

  // Schilf: schlanke Halme.
  const reedGeo = merge(
    Array.from({ length: 7 }, (_, i) => {
      const g = new THREE.ConeGeometry(0.03, 0.9 + (i % 3) * 0.25, 3);
      const a = i * 2.4;
      const r = 0.06 + i * 0.035;
      g.translate(Math.cos(a) * r, 0.45 + (i % 3) * 0.12, Math.sin(a) * r);
      return g;
    }),
  );
  add(reedGeo, reeds, {
    colorOf: (r) => (r.tone < 0.5 ? '#8f9a45' : '#a8a055'),
    wind: { strength: 0.12 },
    shadow: false,
  });

  return { group, colliders };
}
