import * as THREE from 'three';
import { heightAt, groundColorAt, isPathAt, WATER_LEVEL } from './Terrain.js';
import { fbm } from './noise.js';
import { seededRandom } from './Props.js';
import { addWind } from './Wind.js';
import { insideCollider } from '../combat/Geometry.js';

const CHUNK = 16;
const SPACING = 0.62;
/** Bis hierhin steht Gras in voller Größe, danach schrumpft es weg. */
const FADE = /** @type {[number, number]} */ ([28, 42]);
const VIEW = FADE[1] + CHUNK * 0.75;
/** Je Aufruf höchstens so viele neue Kacheln, damit nichts ruckelt. */
const BUILD_PER_FRAME = 2;

/** Büschel aus fünf Halmen. Beide Seiten als eigene Dreiecke, Normalen nach oben. */
function tuftGeometry() {
  const rand = seededRandom(3);
  const positions = [];
  const colors = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand();
    const r = 0.03 + rand() * 0.14;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const w = 0.035;
    const wx = -Math.sin(a) * w;
    const wz = Math.cos(a) * w;
    const h = 0.22 + rand() * 0.2;
    const lean = 0.05 + rand() * 0.1;
    const tip = [x + Math.cos(a) * lean, h, z + Math.sin(a) * lean];
    const left = [x - wx, 0, z - wz];
    const right = [x + wx, 0, z + wz];
    for (const [p, q] of [
      [left, right],
      [right, left],
    ]) {
      positions.push(...p, ...q, ...tip);
      colors.push(0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1.45, 1.45, 1.2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      Array.from({ length: positions.length }, (_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  return geo;
}

/** Blütenkopf auf Grashöhe: flacher sechseckiger Stern. */
function flowerGeometry() {
  const geo = new THREE.CircleGeometry(0.055, 6);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.4, 0);
  return geo;
}

const FLOWER_COLORS = ['#fff7e6', '#ffd23f', '#b58cf0', '#ef6a5b', '#7fb4f5'].map(
  (c) => new THREE.Color(c),
);

/**
 * Wiese aus Grasbüscheln und Blumen. Die Kacheln entstehen erst, wenn die Figur
 * in die Nähe kommt, und bleiben dann liegen.
 */
export class Grass {
  /**
   * @param {import('../combat/Geometry.js').Collider[]} blocked Stellen ohne Gras (Häuser, Brunnen)
   */
  constructor(blocked = []) {
    this.group = new THREE.Group();
    // Dünne Pfosten lassen das Gras stehen.
    this.blocked = blocked.filter((c) => 'hw' in c || c.r > 0.5);
    /** @type {Map<string, THREE.Group>} */
    this.chunks = new Map();
    this.tuft = tuftGeometry();
    this.flower = flowerGeometry();
    this.grassMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
    addWind(this.grassMaterial, { strength: 0.22, fade: FADE });
    this.flowerMaterial = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    addWind(this.flowerMaterial, { strength: 0.2, fade: FADE });
  }

  /**
   * Kacheln rund um die Figur anzeigen und fehlende nachbauen.
   * @param {{ x: number, z: number }} focus
   */
  update(focus) {
    const reach = Math.ceil(VIEW / CHUNK);
    const cx = Math.floor(focus.x / CHUNK);
    const cz = Math.floor(focus.z / CHUNK);
    // Beim ersten Aufruf alles auf einmal, sonst portionsweise.
    let budget = this.chunks.size === 0 ? Infinity : BUILD_PER_FRAME;
    for (const chunk of this.chunks.values()) chunk.visible = false;
    for (let ix = cx - reach; ix <= cx + reach; ix++) {
      for (let iz = cz - reach; iz <= cz + reach; iz++) {
        const d = Math.hypot((ix + 0.5) * CHUNK - focus.x, (iz + 0.5) * CHUNK - focus.z);
        if (d > VIEW) continue;
        const key = `${ix},${iz}`;
        let chunk = this.chunks.get(key);
        if (!chunk) {
          if (budget <= 0) continue;
          budget -= 1;
          chunk = this.#build(ix, iz);
          this.chunks.set(key, chunk);
          this.group.add(chunk);
        }
        chunk.visible = true;
      }
    }
  }

  #build(ix, iz) {
    const rand = seededRandom(Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663));
    const tufts = [];
    const flowers = [];
    const cells = Math.floor(CHUNK / SPACING);
    const step = CHUNK / cells;
    for (let a = 0; a < cells; a++) {
      for (let b = 0; b < cells; b++) {
        const x = ix * CHUNK + (a + rand()) * step;
        const z = iz * CHUNK + (b + rand()) * step;
        const size = rand();
        const turn = rand() * Math.PI * 2;
        const bloom = rand();
        const h = heightAt(x, z);
        // Kein Gras im Wasser, am Strand, auf dem Weg, im Fels und in Häusern.
        if (h < WATER_LEVEL + 1 || h > 9 || isPathAt(x, z, 0.3)) continue;
        if (this.blocked.some((c) => insideCollider(c, x, z, 0.15))) continue;
        const lush = fbm(x * 0.11 + 7, z * 0.11 + 13);
        if (lush < 0.34 && size < 0.6) continue;
        const color = groundColorAt(x, z, h, new THREE.Color());
        tufts.push({ x, y: h, z, turn, s: 0.55 + size * 0.5 + lush * 0.55, color });
        // Blumen wachsen in Nestern, je Nest meist in einer Farbe.
        if (fbm(x * 0.13 + 61, z * 0.13 + 2) > 0.52 && bloom < 0.3) {
          const pick = Math.floor(fbm(x * 0.05 + 5, z * 0.05 + 71) * 11) % FLOWER_COLORS.length;
          flowers.push({ x, y: h, z, turn, s: 0.7 + size * 0.7, color: FLOWER_COLORS[pick] });
        }
      }
    }
    const group = new THREE.Group();
    if (tufts.length) group.add(this.#instances(this.tuft, this.grassMaterial, tufts));
    if (flowers.length) group.add(this.#instances(this.flower, this.flowerMaterial, flowers));
    return group;
  }

  #instances(geometry, material, items) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const matrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    items.forEach((it, i) => {
      pos.set(it.x, it.y - 0.02, it.z);
      quat.setFromAxisAngle(up, it.turn);
      scale.setScalar(it.s);
      mesh.setMatrixAt(i, matrix.compose(pos, quat, scale));
      mesh.setColorAt(i, it.color);
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
}
