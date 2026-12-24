/**
 * Stellt aus den KayKit-Animationsdateien eine einzige GLB mit nur den Clips zusammen,
 * die das Spiel nutzt. Meshes werden weggelassen.
 *
 * Aufruf: node scripts/build-clips.js <Ordner mit Rig_Medium_*.glb> <Ziel.glb>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CLIPS = {
  General: ['Idle_A', 'Idle_B', 'Hit_A', 'Death_A'],
  MovementBasic: ['Walking_A', 'Running_A', 'Running_B', 'Jump_Start', 'Jump_Idle', 'Jump_Land'],
  MovementAdvanced: ['Dodge_Forward', 'Sneaking', 'Crouching'],
  CombatMelee: [
    'Melee_1H_Attack_Chop',
    'Melee_1H_Attack_Jump_Chop',
    'Melee_1H_Attack_Slice_Diagonal',
    'Melee_1H_Attack_Slice_Horizontal',
    'Melee_2H_Attack_Chop',
    'Melee_Blocking',
    'Melee_Unarmed_Attack_Kick',
    'Melee_Unarmed_Attack_Punch_A',
  ],
  CombatRanged: ['Ranged_Bow_Draw', 'Ranged_Bow_Release'],
  Special: ['Skeletons_Idle', 'Skeletons_Walking', 'Skeletons_Death'],
  Simulation: ['Waving'],
  Tools: ['Working_A'],
};

const COMPONENTS = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const FLOAT = 5126;

function readGlb(path) {
  const file = readFileSync(path);
  const jsonLength = file.readUInt32LE(12);
  return {
    json: JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8')),
    bin: file.subarray(20 + jsonLength + 8),
  };
}

const [sourceDir, target] = process.argv.slice(2);
if (!sourceDir || !target) {
  console.error('Aufruf: node scripts/build-clips.js <Quellordner> <Ziel.glb>');
  process.exit(1);
}

const out = {
  asset: { version: '2.0', generator: 'build-clips.js' },
  scene: 0,
  scenes: [],
  nodes: null,
  animations: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
};
const chunks = [];
let offset = 0;
let nodeIndex = null;

for (const [set, names] of Object.entries(CLIPS)) {
  const { json, bin } = readGlb(join(sourceDir, `Rig_Medium_${set}.glb`));
  if (!out.nodes) {
    out.nodes = json.nodes.map((node) => ({ ...node, mesh: undefined, skin: undefined }));
    out.scenes = json.scenes;
    nodeIndex = new Map(out.nodes.map((n, i) => [n.name, i]));
  }
  const copied = new Map();
  const copyAccessor = (index) => {
    if (copied.has(index)) return copied.get(index);
    const accessor = json.accessors[index];
    const view = json.bufferViews[accessor.bufferView];
    if (accessor.componentType !== FLOAT || view.byteStride) {
      throw new Error(`Unerwartetes Datenformat in ${set}`);
    }
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const length = accessor.count * COMPONENTS[accessor.type] * 4;
    chunks.push(bin.subarray(start, start + length));
    out.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: length });
    offset += length;
    out.accessors.push({ ...accessor, bufferView: out.bufferViews.length - 1, byteOffset: 0 });
    copied.set(index, out.accessors.length - 1);
    return out.accessors.length - 1;
  };
  for (const name of names) {
    const clip = json.animations.find((a) => a.name === name);
    if (!clip) throw new Error(`Clip ${name} fehlt in ${set}`);
    out.animations.push({
      name,
      channels: clip.channels.map((c) => {
        const node = nodeIndex.get(json.nodes[c.target.node].name);
        if (node === undefined) throw new Error(`Knochen fehlt für ${name}`);
        return { sampler: c.sampler, target: { ...c.target, node } };
      }),
      samplers: clip.samplers.map((s) => ({
        ...s,
        input: copyAccessor(s.input),
        output: copyAccessor(s.output),
      })),
    });
  }
}

out.buffers.push({ byteLength: offset });
let json = Buffer.from(JSON.stringify(out));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, ' ')]);
const header = Buffer.alloc(20);
header.write('glTF', 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + json.length + 8 + offset, 8);
header.writeUInt32LE(json.length, 12);
header.write('JSON', 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(offset, 0);
binHeader.write('BIN\0', 4);
writeFileSync(target, Buffer.concat([header, json, binHeader, ...chunks]));
console.log(`${out.animations.length} Clips, ${Math.round((28 + json.length + offset) / 1024)} KB`);
