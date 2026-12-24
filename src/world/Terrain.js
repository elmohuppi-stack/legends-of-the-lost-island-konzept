import * as THREE from 'three';
import regionsData from '../data/regions.json';
import { fbm } from './noise.js';

/** Halbe Kantenlänge der spielbaren Insel in Metern (240 × 240 m). */
export const HALF_SIZE = 120;

/** Radius um den Startpunkt, in dem das Gelände völlig eben ist. */
export const FLAT_RADIUS = 14;
/** Mitte und Radius des Dorfes (ebenes Gelände). */
export const VILLAGE_CENTER = { x: -22, z: 0 };
export const VILLAGE_RADIUS = 13;

/** Ab diesem Abstand zur Mitte sinkt das Gelände zum Meer hin. */
export const SHORE_START = 80;
/** Ab diesem Abstand liegt der Meeresboden ganz unter Wasser (Inselrand). */
export const ISLAND_RADIUS = 100;
/** Tiefe des Meeresbodens am Inselrand in Metern. */
export const SEA_DEPTH = 5;
/**
 * Höhe des Meeresspiegels. Alles darunter ist Wasser und unbegehbar.
 * Liegt tiefer als jede Senke im Inland (die Geländeamplitude ist höchstens 3,85 m),
 * damit nur der Küstenrand unter Wasser liegt.
 */
export const WATER_LEVEL = -3.9;

/** Mitte und Radius der Hafenstadt (ebenes Gelände, entspricht der Region „hafenstadt“). */
export const HARBOR_CENTER = { x: 72, z: 10 };
export const HARBOR_RADIUS = 13;

/** Regionen der Insel (Daten in data/regions.json). */
export const REGIONS = regionsData.regions;

/**
 * Gewicht einer Region an (x, z): 1 im Kern, 0 am Rand, weicher Übergang dazwischen.
 * @param {{x: number, z: number, radius: number}} region
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
function regionWeight(region, x, z) {
  const d = Math.hypot(x - region.x, z - region.z);
  return 1 - THREE.MathUtils.smoothstep(d, region.radius * 0.4, region.radius);
}

/**
 * Region an Position (x, z) oder null, wenn außerhalb aller Regionen (Wildnis).
 * Bei Überlappung gewinnt die Region mit dem größeren Gewicht.
 * @param {number} x
 * @param {number} z
 * @returns {(typeof REGIONS)[number] | null}
 */
export function regionAt(x, z) {
  let best = null;
  let bestWeight = 0;
  for (const region of REGIONS) {
    const w = regionWeight(region, x, z);
    if (w > bestWeight) {
      best = region;
      bestWeight = w;
    }
  }
  return best;
}

/** Zusätzliche Höhe durch Gebirgsregionen (Nordgebirge). */
function regionRise(x, z) {
  let rise = 0;
  for (const region of REGIONS) {
    if (region.rise) rise += region.rise * regionWeight(region, x, z);
  }
  return rise;
}

/**
 * Anteil Land an (x, z): 1 in der Inselmitte, 0 am Inselrand.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
function landFactor(x, z) {
  return 1 - THREE.MathUtils.smoothstep(Math.hypot(x, z), SHORE_START, ISLAND_RADIUS);
}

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
  // Weicher Übergang von eben (Start, Dorf, Hafen) zum Gelände.
  const toStart = THREE.MathUtils.smoothstep(Math.hypot(x, z), FLAT_RADIUS, FLAT_RADIUS + 10);
  const toVillage = THREE.MathUtils.smoothstep(
    Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z),
    VILLAGE_RADIUS,
    VILLAGE_RADIUS + 10,
  );
  const toHarbor = THREE.MathUtils.smoothstep(
    Math.hypot(x - HARBOR_CENTER.x, z - HARBOR_CENTER.z),
    HARBOR_RADIUS,
    HARBOR_RADIUS + 10,
  );
  const flat = Math.min(toStart, toVillage, toHarbor);
  const land = landFactor(x, z);
  return raw * flat * land - (1 - land) * SEA_DEPTH + regionRise(x, z);
}

/**
 * Liegt an (x, z) Wasser (Meer oder Senke unter dem Meeresspiegel)?
 * @param {number} x
 * @param {number} z
 * @returns {boolean}
 */
export function isWaterAt(x, z) {
  return heightAt(x, z) < WATER_LEVEL;
}

/**
 * Wasserfläche des Meeres. Reicht über die Insel hinaus, damit der Horizont nicht endet.
 * @returns {THREE.Mesh}
 */
export function createWaterMesh() {
  const geo = new THREE.PlaneGeometry(600, 600);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: '#2f7fa8',
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  return mesh;
}

const GRASS = new THREE.Color('#78ad4c');
const GRASS_DARK = new THREE.Color('#4c8238');
const GRASS_DRY = new THREE.Color('#a9b255');
const DIRT = new THREE.Color('#8f7047');
const PATH = new THREE.Color('#bf9c66');
const SAND = new THREE.Color('#d8c48a');
const SNOW = new THREE.Color('#eef2f5');
const ROCK = new THREE.Color('#7d7a74');
const ROCK_DARK = new THREE.Color('#5f5d5b');
const REGION_COLORS = REGIONS.map((r) => new THREE.Color(r.tint));

/** Liegt (x, z) auf dem Weg vom Start nach Osten? Die Ränder sind leicht ausgefranst. */
export function isPathAt(x, z, margin = 0) {
  const wobble = (fbm(x * 0.25, z * 0.25) - 0.5) * 1.2;
  return x > FLAT_RADIUS && Math.abs(z + wobble * 0.6) < 1.4 + wobble + margin;
}

/**
 * Bodenfarbe an (x, z). Gelände und Grasbüschel benutzen dieselbe, damit sie zusammenpassen.
 * @param {number} x
 * @param {number} z
 * @param {number} h Geländehöhe an der Stelle
 * @param {THREE.Color} out
 * @returns {THREE.Color}
 */
export function groundColorAt(x, z, h, out) {
  const patch = THREE.MathUtils.smoothstep(fbm(x * 0.09, z * 0.09), 0.3, 0.7);
  out.copy(GRASS_DARK).lerp(GRASS, patch);
  out.lerp(GRASS_DRY, THREE.MathUtils.smoothstep(fbm(x * 0.045 + 40, z * 0.045 + 9), 0.55, 0.78));
  // Vereinzelte erdige Stellen und Erde an hohen Lagen.
  out.lerp(DIRT, 0.6 * THREE.MathUtils.smoothstep(fbm(x * 0.17 + 90, z * 0.17), 0.68, 0.82));
  if (h > 2.2) out.lerp(DIRT, Math.min((h - 2.2) / 1.5, 1) * (0.55 + 0.45 * patch));
  // Felsbänder und Geröll am Berg, damit der Hang nicht wie eine glatte Kuppel wirkt.
  if (h > 4.5) {
    const band = fbm(x * 0.12 + h * 0.35, z * 0.12);
    out.lerp(ROCK, THREE.MathUtils.smoothstep(h, 4.5, 10) * 0.75);
    out.lerp(ROCK_DARK, THREE.MathUtils.smoothstep(band, 0.45, 0.7) * Math.min((h - 4.5) / 4, 1));
  }
  // Sandstrand unmittelbar über dem Meeresspiegel.
  out.lerp(SAND, THREE.MathUtils.clamp((WATER_LEVEL + 0.9 - h) / 0.6, 0, 1));
  // Regionsfarbe: Hafenstadt sandig, Zauberwald moosig, Nordgebirge felsig.
  REGIONS.forEach((region, idx) => {
    const w = regionWeight(region, x, z);
    if (w > 0) out.lerp(REGION_COLORS[idx], w * region.tintStrength);
    if (region.snowLine !== undefined && h > region.snowLine) {
      out.lerp(SNOW, Math.min((h - region.snowLine) / 4, 1) * w);
    }
  });
  if (isPathAt(x, z)) out.lerp(PATH, 0.85);
  return out;
}

/**
 * Baut das sichtbare Gelände als Mesh mit Vertex-Farben (Gras, Weg, Erde, Regionsfarben).
 * @param {number} [segments=100]
 * @returns {THREE.Mesh}
 */
export function createTerrainMesh(segments = 100) {
  const size = HALF_SIZE * 2;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    groundColorAt(x, z, h, tmp);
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
