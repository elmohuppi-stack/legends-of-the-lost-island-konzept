import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const WALL_HEIGHT = 2.6;
const ROOF_RISE = 1.7;

/** Alle Werkstoffe eines Dorfes; je Werkstoff entsteht am Ende genau ein Mesh. */
function createMaterials() {
  const flat = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
  return {
    plaster: flat('#eadbb8'),
    plasterWarm: flat('#e2c39a'),
    beam: flat('#5f3b22'),
    wood: flat('#8a5a33'),
    stone: flat('#8d8c88'),
    stoneDark: flat('#6c6b69'),
    roofRed: flat('#b0503a'),
    roofRedDark: flat('#8c3b2c'),
    roofBlue: flat('#4d6e8e'),
    roofBlueDark: flat('#39556f'),
    cloth: flat('#f0e6d0'),
    shutter: flat('#3f6b50'),
    leaf: flat('#4c8a38'),
    bloomRed: flat('#d9534a'),
    bloomYellow: flat('#f2c443'),
    iron: flat('#3a3d42', { metalness: 0.4, roughness: 0.6 }),
    // Fenster und Laternen: nachts leuchten sie warm.
    glow: flat('#56728a', { emissive: '#ffb347', emissiveIntensity: 0, roughness: 0.4 }),
  };
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylinder = (top, bottom, h, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);

/** Sammelt Einzelteile und verschmilzt sie je Werkstoff zu einem Mesh. */
class Builder {
  constructor() {
    /** @type {Map<THREE.Material, THREE.BufferGeometry[]>} */
    this.bins = new Map();
    this.dummy = new THREE.Object3D();
  }

  /**
   * @param {THREE.Matrix4} base Lage des Bauwerks in der Welt
   * @param {THREE.Material} material
   * @param {THREE.BufferGeometry} geometry
   * @param {[number, number, number]} position Lage im Bauwerk
   * @param {[number, number, number]} [rotation]
   */
  add(base, material, geometry, position, rotation = [0, 0, 0]) {
    this.dummy.position.set(...position);
    this.dummy.rotation.set(...rotation);
    this.dummy.updateMatrix();
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(this.dummy.matrix).applyMatrix4(base);
    if (!this.bins.has(material)) this.bins.set(material, []);
    this.bins.get(material).push(g);
  }

  /** @param {THREE.Object3D} parent */
  finish(parent) {
    for (const [material, parts] of this.bins) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}

/** Lage eines Bauwerks als Matrix. */
function placement(x, y, z, yaw = 0) {
  return new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
}

/** Giebeldreieck unter dem Dach, Spitze oben, in der y-z-Ebene. */
function gable(depth, rise) {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
  geo.translate(0, 0, -0.07);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** Fenster mit Rahmen, Sprossen, Läden und Blumenkasten, Blick nach +z. */
function addWindow(b, base, m, x, y, z, yaw, { box: flowerBox = false, bloom = m.bloomRed } = {}) {
  const at = base.clone().multiply(placement(x, y, z, yaw));
  b.add(at, m.glow, box(0.66, 0.72, 0.06), [0, 0, 0]);
  for (const sy of [-0.4, 0.4]) b.add(at, m.beam, box(0.82, 0.09, 0.14), [0, sy, 0.02]);
  for (const sx of [-0.37, 0, 0.37]) b.add(at, m.beam, box(0.07, 0.78, 0.1), [sx, 0, 0.02]);
  b.add(at, m.beam, box(0.66, 0.06, 0.1), [0, 0.02, 0.02]);
  for (const side of [-1, 1]) {
    b.add(at, m.shutter, box(0.3, 0.78, 0.07), [side * 0.57, 0, 0.03], [0, side * 0.18, 0]);
  }
  if (!flowerBox) return;
  b.add(at, m.wood, box(0.86, 0.18, 0.22), [0, -0.54, 0.12]);
  for (let i = 0; i < 6; i++) {
    const fx = -0.34 + i * 0.136;
    b.add(at, m.leaf, new THREE.IcosahedronGeometry(0.1, 0), [fx, -0.42, 0.13]);
    if (i % 2 === 0) b.add(at, bloom, new THREE.IcosahedronGeometry(0.065, 0), [fx, -0.33, 0.17]);
  }
}

function addBarrel(b, base, m, x, z) {
  b.add(base, m.wood, cylinder(0.26, 0.23, 0.36, 9), [x, 0.18, z]);
  b.add(base, m.wood, cylinder(0.23, 0.26, 0.36, 9), [x, 0.54, z]);
  for (const y of [0.1, 0.36, 0.62])
    b.add(base, m.iron, cylinder(0.265, 0.265, 0.04, 9), [x, y, z]);
}

/**
 * Fachwerkhaus mit Steinsockel, Satteldach, Schornstein, Fenstern und Tür.
 * Die Tür zeigt nach +z.
 */
function addHouse(b, base, m, { w, d, wall, roof, roofDark, bloom }) {
  b.add(base, m.stone, box(w + 0.16, 0.45, d + 0.16), [0, 0.22, 0]);
  b.add(base, wall, box(w, WALL_HEIGHT - 0.4, d), [0, 0.4 + (WALL_HEIGHT - 0.4) / 2, 0]);

  // Fachwerk: Eckpfosten, Schwellen, Riegel und Streben.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(base, m.beam, box(0.18, WALL_HEIGHT - 0.4, 0.18), [(sx * w) / 2, 1.5, (sz * d) / 2]);
    }
  }
  for (const y of [0.5, WALL_HEIGHT - 0.05])
    b.add(base, m.beam, box(w + 0.1, 0.14, d + 0.1), [0, y, 0]);
  const brace = Math.hypot(0.7, 1.9);
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      b.add(
        base,
        m.beam,
        box(0.1, brace, 0.06),
        [sx * (w / 2 - 0.42), 1.52, sz * (d / 2 + 0.01)],
        [0, 0, sx * Math.atan(0.7 / 1.9)],
      );
    }
  }

  // Giebel und Dach. Der First läuft entlang x.
  for (const sx of [-1, 1]) {
    b.add(base, wall, gable(d, ROOF_RISE), [sx * (w / 2 - 0.07), WALL_HEIGHT, 0]);
    b.add(base, m.beam, box(0.1, ROOF_RISE - 0.1, 0.1), [
      sx * (w / 2 + 0.02),
      WALL_HEIGHT + 0.75,
      0,
    ]);
    b.add(
      base,
      m.glow,
      box(0.08, 0.36, 0.36),
      [sx * (w / 2 + 0.03), WALL_HEIGHT + 0.55, 0],
      [Math.PI / 4, 0, 0],
    );
  }
  const run = d / 2 + 0.4;
  const pitch = Math.atan(ROOF_RISE / (d / 2));
  const slope = run / Math.cos(pitch);
  const ridge = WALL_HEIGHT + ROOF_RISE + 0.06;
  for (const side of [-1, 1]) {
    const tilt = [side * pitch, 0, 0];
    // Punkt auf der Dachfläche im Abstand s vom First, um lift angehoben.
    const on = (s, lift) => [
      0,
      ridge - s * Math.sin(pitch) + lift * Math.cos(pitch),
      side * (s * Math.cos(pitch) + lift * Math.sin(pitch)),
    ];
    b.add(base, roof, box(w + 0.6, 0.14, slope), on(slope / 2, 0), tilt);
    // Ziegelreihen als dunkle Leisten.
    for (let k = 1; k <= 5; k++) {
      b.add(base, roofDark, box(w + 0.62, 0.05, 0.09), on((k / 5.3) * slope, 0.085), tilt);
    }
    // Windbretter an den Giebeln.
    for (const sx of [-1, 1]) {
      const [, y, z] = on(slope / 2, 0.04);
      b.add(base, m.beam, box(0.1, 0.2, slope), [sx * (w / 2 + 0.32), y, z], tilt);
    }
  }
  b.add(base, m.beam, box(w + 0.7, 0.16, 0.2), [0, ridge + 0.08, 0]);

  // Schornstein.
  b.add(base, m.stone, box(0.46, 1.7, 0.46), [w * 0.24, 3.85, -d * 0.2]);
  b.add(base, m.stoneDark, box(0.6, 0.14, 0.6), [w * 0.24, 4.74, -d * 0.2]);

  // Tür mit Rahmen, Vordach und Stufe.
  const front = d / 2;
  b.add(base, m.wood, box(0.86, 1.55, 0.1), [0, 1.0, front + 0.04]);
  for (const sx of [-0.49, 0.49])
    b.add(base, m.beam, box(0.12, 1.7, 0.16), [sx, 1.05, front + 0.05]);
  b.add(base, m.beam, box(1.14, 0.14, 0.18), [0, 1.9, front + 0.05]);
  b.add(base, m.iron, box(0.09, 0.09, 0.08), [0.27, 1.0, front + 0.11]);
  b.add(base, roofDark, box(1.4, 0.09, 0.62), [0, 2.15, front + 0.28], [0.32, 0, 0]);
  b.add(base, m.stone, box(1.2, 0.16, 0.5), [0, 0.08, front + 0.3]);

  // Fenster vorne, hinten und an den Seiten.
  for (const sx of [-1, 1]) {
    addWindow(b, base, m, sx * (w / 2 - 0.95), 1.45, front + 0.03, 0, { box: true, bloom });
    addWindow(b, base, m, sx * (w * 0.22), 1.45, -front - 0.03, Math.PI);
    addWindow(b, base, m, sx * (w / 2 + 0.03), 1.45, sx * 0.55, (sx * Math.PI) / 2);
  }

  // Fässer auf der einen, Holzstapel auf der anderen Seite.
  addBarrel(b, base, m, w / 2 + 0.3, -0.55);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - row; i++) {
      b.add(
        base,
        m.wood,
        cylinder(0.12, 0.12, 0.7, 6),
        [-w / 2 - 0.42, 0.12 + row * 0.2, -0.9 + i * 0.25 + row * 0.12],
        [0, 0, Math.PI / 2],
      );
    }
  }
}

function addStall(b, base, m) {
  for (const sx of [-1.05, 1.05]) {
    b.add(base, m.beam, cylinder(0.06, 0.07, 2.3, 6), [sx, 1.15, -0.55]);
    b.add(base, m.beam, cylinder(0.06, 0.07, 2.0, 6), [sx, 1.0, 0.85]);
  }
  // Gestreifte Plane.
  for (let i = 0; i < 6; i++) {
    b.add(
      base,
      i % 2 ? m.cloth : m.roofRed,
      box(0.42, 0.06, 1.85),
      [-1.05 + i * 0.42, 2.18, 0.15],
      [0.21, 0, 0],
    );
  }
  b.add(base, m.wood, box(2.1, 0.12, 0.7), [0, 0.92, 0.75]);
  b.add(base, m.beam, box(1.95, 0.8, 0.08), [0, 0.46, 1.02]);
  // Auslage: Äpfel, Käse, Brot.
  for (let i = 0; i < 7; i++) {
    b.add(base, m.bloomRed, new THREE.IcosahedronGeometry(0.09, 0), [
      -0.85 + (i % 4) * 0.15,
      1.06 + (i > 3 ? 0.11 : 0),
      0.72 + (i > 3 ? 0.05 : 0),
    ]);
  }
  b.add(base, m.bloomYellow, cylinder(0.18, 0.18, 0.14, 10), [0.05, 1.05, 0.75]);
  for (const x of [0.55, 0.82])
    b.add(base, m.wood, box(0.2, 0.15, 0.42), [x, 1.05, 0.73], [0, 0.3, 0]);
}

function addWell(b, base, m) {
  b.add(base, m.stone, cylinder(0.85, 0.95, 0.75, 12), [0, 0.37, 0]);
  b.add(base, m.stoneDark, cylinder(0.92, 0.92, 0.14, 12), [0, 0.8, 0]);
  b.add(base, m.glow, cylinder(0.66, 0.66, 0.02, 12), [0, 0.88, 0]);
  for (const sx of [-0.78, 0.78]) b.add(base, m.beam, box(0.13, 1.7, 0.13), [sx, 1.5, 0]);
  b.add(base, m.wood, cylinder(0.07, 0.07, 1.6, 8), [0, 1.75, 0], [0, 0, Math.PI / 2]);
  b.add(base, m.iron, box(0.04, 0.6, 0.04), [0.05, 1.42, 0]);
  b.add(base, m.wood, cylinder(0.17, 0.13, 0.26, 8), [0.05, 1.05, 0]);
  for (const side of [-1, 1]) {
    b.add(base, m.roofRed, box(2.0, 0.09, 0.8), [0, 2.55, side * 0.31], [side * 0.62, 0, 0]);
  }
  b.add(base, m.beam, box(2.05, 0.1, 0.12), [0, 2.8, 0]);
}

/** Laterne auf einem Pfosten. */
function addLantern(b, base, m) {
  b.add(base, m.beam, cylinder(0.07, 0.1, 1.9, 6), [0, 0.95, 0]);
  b.add(base, m.glow, box(0.24, 0.28, 0.24), [0, 2.04, 0]);
  b.add(base, m.iron, new THREE.ConeGeometry(0.24, 0.18, 4), [0, 2.27, 0], [0, Math.PI / 4, 0]);
  b.add(base, m.iron, box(0.3, 0.05, 0.3), [0, 1.88, 0]);
}

/** Kurzes Zaunstück entlang x. */
function addFence(b, base, m) {
  for (const x of [-0.9, 0, 0.9]) {
    b.add(base, m.beam, box(0.13, 1.0, 0.13), [x, 0.5, 0]);
    b.add(base, m.beam, new THREE.ConeGeometry(0.1, 0.14, 4), [x, 1.07, 0], [0, Math.PI / 4, 0]);
  }
  for (const y of [0.42, 0.78]) b.add(base, m.wood, box(1.95, 0.1, 0.07), [0, y, 0.02]);
}

/**
 * Das Dorf: vier Häuser, Marktstand, Brunnen, Laternen und Zaunstücke. Reine Geometrie.
 * @param {THREE.Object3D} scene
 * @param {{ x: number, z: number }} center
 * @param {(x: number, z: number) => number} groundAt
 * @returns {{ colliders: import('../combat/Geometry.js').Collider[],
 *   chimneys: { x: number, y: number, z: number }[], setNight: (night: number) => void }}
 */
export function buildVillage(scene, center, groundAt) {
  const m = createMaterials();
  const b = new Builder();
  const colliders = [];
  const chimneys = [];
  const at = (x, z, yaw = 0) => placement(x, groundAt(x, z), z, yaw);

  const red = { roof: m.roofRed, roofDark: m.roofRedDark };
  const blue = { roof: m.roofBlue, roofDark: m.roofBlueDark };
  const house = (dx, dz, yaw, style, w = 4, d = 3.6) => {
    const x = center.x + dx;
    const z = center.z + dz;
    const base = at(x, z, yaw);
    addHouse(b, base, m, { w, d, ...style });
    const top = new THREE.Vector3(w * 0.24, 4.95, -d * 0.2).applyMatrix4(base);
    chimneys.push({ x: top.x, y: top.y, z: top.z });
    // Eckig wie das Haus. An den Traufen (hd) reicht der Rand bis unter die Dachkante,
    // sonst hängt die Kamera im Dach; an den Giebeln steht der Händler im Weg.
    colliders.push({ x, z, hw: w / 2 + 0.18, hd: d / 2 + 0.45, yaw });
  };

  house(-5, -6, 0, { ...red, wall: m.plaster, bloom: m.bloomRed });
  house(5, -6, 0, { ...blue, wall: m.plasterWarm, bloom: m.bloomYellow }, 3.6, 4);
  house(-7, 5, Math.PI / 2, { ...blue, wall: m.plaster, bloom: m.bloomRed });
  house(6, 5, -0.2, { ...red, wall: m.plasterWarm, bloom: m.bloomYellow }, 4.2, 3.4);

  // Marktstand in der Mitte.
  addStall(b, at(center.x + 0.5, center.z - 0.5, 0.3), m);
  colliders.push({ x: center.x + 0.5, z: center.z - 0.5, r: 1.2 });

  addWell(b, at(center.x - 1.5, center.z + 1.8), m);
  colliders.push({ x: center.x - 1.5, z: center.z + 1.8, r: 0.95 });

  // Rand: abwechselnd Laternen und Zaunstücke, im Osten und Westen bleibt der Weg frei.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = center.x + Math.cos(a) * 15;
    const z = center.z + Math.sin(a) * 15;
    if (i % 8 === 0) continue;
    if (i % 4 === 1 || i % 4 === 3) {
      // Quer zur Blickrichtung aus der Mitte.
      const yaw = Math.PI / 2 - a;
      addFence(b, at(x, z, yaw), m);
      for (const s of [-0.7, 0, 0.7]) {
        colliders.push({ x: x + Math.cos(yaw) * s, z: z - Math.sin(yaw) * s, r: 0.3 });
      }
    } else {
      addLantern(b, at(x, z), m);
      colliders.push({ x, z, r: 0.15 });
    }
  }

  b.finish(scene);
  const setNight = (night) => {
    m.glow.emissiveIntensity = night * 1.3;
  };
  return { colliders, chimneys, setNight };
}
