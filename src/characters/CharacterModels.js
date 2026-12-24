import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { stretchClip, stretchRig } from './Proportions.js';

/**
 * Lädt Figuren, Waffen und Animationen (KayKit, CC0, siehe ASSETS.md) und färbt sie um.
 * Alle Figuren teilen dasselbe Skelett, deshalb lassen sich ihre Teile mischen.
 */

const CHARACTERS = [
  'Barbarian',
  'Knight',
  'Mage',
  'Ranger',
  'Rogue',
  'Rogue_Hooded',
  'Skeleton_Warrior',
];

const PROPS = [
  'sword_1handed',
  'axe_1handed',
  'axe_2handed',
  'bow_withString',
  'dagger',
  'shield_round',
  'shield_badge_color',
  'Skeleton_Blade',
  'Skeleton_Shield_Small_A',
];

/** Jede Textur ist ein Raster aus 8 × 4 Farbfeldern mit senkrechtem Verlauf. */
const ATLAS_COLS = 8;
const ATLAS_ROWS = 4;
const ATLAS_SIZE = 256;

/** Welche Farbfelder [Spalte, Zeile] zu welcher Rolle gehören. */
const SWATCHES = {
  Barbarian: { skin: [[0, 0]], hair: [[1, 0]], tunic: [[7, 0]] },
  Knight: { skin: [[0, 0]], hair: [[1, 0]], metal: [[3, 0]], accent: [[0, 1]] },
  Mage: {
    skin: [[0, 0]],
    hair: [[1, 0]],
    tunic: [[0, 1]],
    accent: [
      [1, 1],
      [2, 1],
    ],
    pants: [[3, 2]],
  },
  Ranger: {
    skin: [[0, 0]],
    hair: [[1, 0]],
    tunic: [
      [5, 0],
      [6, 0],
    ],
    accent: [[0, 1]],
    pants: [[3, 2]],
  },
  Rogue: { skin: [[0, 0]], hair: [[1, 0]], tunic: [[0, 1]], accent: [[1, 1]], pants: [[3, 2]] },
  shield_round: { accent: [[5, 1]] },
  shield_badge_color: { accent: [[2, 2]] },
};
SWATCHES.Rogue_Hooded = SWATCHES.Rogue;

/** @type {{ characters: Map<string, THREE.Object3D>, props: Map<string, THREE.Object3D>, clips: Map<string, THREE.AnimationClip> } | null} */
let library = null;
const materials = new Map();

/** Alle Modelle laden. Muss fertig sein, bevor die erste Figur entsteht. */
export async function loadCharacterModels() {
  const loader = new GLTFLoader().setPath(`${import.meta.env.BASE_URL}models/`);
  const loadAll = async (names, toPath) =>
    new Map(
      await Promise.all(
        names.map(async (name) => [name, (await loader.loadAsync(toPath(name))).scene]),
      ),
    );
  const [characters, props, animations] = await Promise.all([
    loadAll(CHARACTERS, (name) => `characters/${name}.glb`),
    loadAll(PROPS, (name) => `props/${name}.gltf`),
    loader.loadAsync('animations.glb'),
  ]);
  for (const scene of characters.values()) stretchRig(scene);
  library = {
    characters,
    props,
    clips: new Map(
      animations.animations.map((clip) => [clip.name, stretchClip(clip, animations.scene)]),
    ),
  };
}

function entry(kind, name) {
  const found = library?.[kind].get(name);
  if (!found) throw new Error(`Modell nicht geladen: ${name}`);
  return found;
}

/** @param {string} name */
export const characterScene = (name) => entry('characters', name);

/** @param {string} name */
export const animationClip = (name) => entry('clips', name);

/**
 * Waffe oder Schild als eigene Kopie, der Griff liegt im Ursprung.
 * @param {string} name
 * @param {Record<string, string>} [colors] Farben je Rolle
 */
export function createProp(name, colors = {}) {
  const prop = entry('props', name).clone(true);
  prop.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.material = tintedMaterial(name, o.material, colors);
  });
  return prop;
}

/**
 * Material mit umgefärbten Farbfeldern. Gleiche Farben teilen sich ein Material.
 * @param {string} model
 * @param {THREE.MeshStandardMaterial} source Originalmaterial aus der Modelldatei
 * @param {Record<string, string>} colors
 */
export function tintedMaterial(model, source, colors) {
  const roles = Object.entries(SWATCHES[model] ?? {}).filter(([role]) => colors[role]);
  if (!source.map || roles.length === 0) return source;
  const key = `${source.uuid}|${roles.map(([role]) => `${role}:${colors[role]}`).join('|')}`;
  if (materials.has(key)) return materials.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source.map.image, 0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const w = ATLAS_SIZE / ATLAS_COLS;
  const h = ATLAS_SIZE / ATLAS_ROWS;
  for (const [role, cells] of roles) {
    const base = new THREE.Color(colors[role]);
    for (const [col, row] of cells) {
      const gradient = ctx.createLinearGradient(0, row * h, 0, (row + 1) * h);
      gradient.addColorStop(0, shade(base, '#ffffff', 0.22));
      gradient.addColorStop(0.45, shade(base, '#ffffff', 0));
      gradient.addColorStop(1, shade(base, '#1a1024', 0.4));
      ctx.fillStyle = gradient;
      ctx.fillRect(col * w, row * h, w, h);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const material = source.clone();
  material.map = map;
  materials.set(key, material);
  return material;
}

function shade(color, towards, amount) {
  return `#${color.clone().lerp(new THREE.Color(towards), amount).getHexString()}`;
}
