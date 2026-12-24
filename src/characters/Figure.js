import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { animationClip, characterScene, tintedMaterial } from './CharacterModels.js';
import { clipTime } from './ClipTiming.js';

/**
 * Animierte Figur aus fertigen Teilen an einem gemeinsamen Skelett. Der Rest des Spiels
 * setzt nur Posen (`setPose`), die Figur wählt den Clip und blendet weich über.
 *
 * Sockets für Ausrüstung: `handR`, `handL`, `head`, `chest`.
 */

/** Gestreckt sind die Modelle rund 2,1 Einheiten hoch, im Spiel sind Menschen etwa 1,8 m groß. */
const MODEL_SCALE = 0.83;
/** Breite und Tiefe gegenüber der Höhe: die Modelle sind sonst sehr gedrungen. */
const SLIM = 0.86;
const FADE = 0.16;
const LAND_TIME = 0.28;

/**
 * `stride`: Geschwindigkeit, bei der die Füße im Clip nicht rutschen.
 * `impact`: Trefferzeitpunkt im Clip, wird auf den Treffer im Spiel gelegt.
 */
const POSES = {
  idle: { clip: 'Idle_A' },
  walk: { clip: 'Walking_A', stride: 1.9 },
  run: { clip: 'Running_A', stride: 4.7 },
  sprint: { clip: 'Running_B', stride: 5.6 },
  sneak: { clip: 'Sneaking', stride: 1.35 },
  jump: { clip: 'Jump_Start', once: true, from: 0.25, fade: 0.08 },
  fall: { clip: 'Jump_Idle' },
  land: { clip: 'Jump_Land', once: true, from: 0.12, fade: 0.06 },
  attack: {
    fade: 0.07,
    variants: [
      { clip: 'Melee_1H_Attack_Slice_Diagonal', impact: 0.42 },
      { clip: 'Melee_1H_Attack_Slice_Horizontal', impact: 0.27 },
      { clip: 'Melee_1H_Attack_Chop', impact: 0.58 },
    ],
  },
  punch: {
    fade: 0.07,
    variants: [
      { clip: 'Melee_Unarmed_Attack_Punch_A', impact: 0.43 },
      { clip: 'Melee_Unarmed_Attack_Kick', impact: 0.36 },
      { clip: 'Melee_Unarmed_Attack_Punch_A', impact: 0.43 },
    ],
  },
  heavy: { clip: 'Melee_1H_Attack_Jump_Chop', impact: 0.73, fade: 0.1 },
  smash: { clip: 'Melee_2H_Attack_Chop', impact: 0.72, fade: 0.12 },
  block: { clip: 'Melee_Blocking', fade: 0.1 },
  hurt: { clip: 'Hit_A', once: true, fade: 0.05 },
  blockhit: { clip: 'Hit_A', once: true, from: 0.1, fade: 0.04 },
  spin: { clip: 'Melee_1H_Attack_Slice_Horizontal', impact: 0.27, fade: 0.06 },
  kick: { clip: 'Melee_Unarmed_Attack_Kick', impact: 0.36, fade: 0.06 },
  dodge: { clip: 'Jump_Start', once: true, from: 0.3, fade: 0.05 },
  roll: { clip: 'Dodge_Forward', impact: 0.2, fade: 0.05 },
  draw: { clip: 'Ranged_Bow_Draw', impact: 0.6, fade: 0.1 },
  release: { clip: 'Ranged_Bow_Release', once: true, fade: 0.03 },
  dead: { clip: 'Death_A', once: true, fade: 0.08 },
  wave: { clip: 'Waving' },
  work: { clip: 'Working_A' },
};

/** @typedef {keyof typeof POSES} Pose */

export class Figure {
  /**
   * @param {object} opts
   * @param {string} opts.model Grundfigur
   * @param {string} [opts.head] Kopf einer anderen Figur
   * @param {string[]} [opts.hide] Teile der Grundfigur, die wegfallen (z. B. "Cape")
   * @param {Record<string, string>} [opts.colors] Farben je Rolle: skin, hair, tunic, pants, accent, metal
   * @param {number} [opts.scale=1]
   * @param {boolean} [opts.ears=false] Spitze Ohren (Goblin, Troll)
   * @param {Partial<Record<Pose, string>>} [opts.clips] Andere Clips für einzelne Posen
   */
  constructor({ model, head, hide = [], colors = {}, scale = 1, ears = false, clips = {} }) {
    this.colors = { ...colors };
    this.clips = clips;
    this.scale = scale * MODEL_SCALE;
    this.root = new THREE.Group();
    this.root.scale.set(this.scale * SLIM, this.scale, this.scale * SLIM);

    this.rig = cloneSkinned(characterScene(model));
    this.root.add(this.rig);
    this.bones = new Map();
    this.rig.traverse((o) => {
      if (o.isBone) this.bones.set(o.name, o);
    });
    this.head = this.bones.get('head');
    this.chest = this.bones.get('chest');
    this.handR = this.bones.get('handslotr');
    this.handL = this.bones.get('handslotl');

    /** Alle Teile: Name, Herkunft und Originalmaterial zum Umfärben. */
    this.parts = [];
    const removed = [];
    this.rig.traverse((o) => {
      if (!o.isMesh) return;
      const part = partName(o.name);
      if (hide.includes(part) || (head && part === 'Head')) removed.push(o);
      else this.#register(o, model, part, null);
    });
    for (const o of removed) o.removeFromParent();
    if (head) this.addParts(head, ['Head']);
    if (ears) this.#addEars();

    this.mixer = new THREE.AnimationMixer(this.rig);
    /** @type {THREE.AnimationAction | null} */
    this.action = null;
    this.timing = null;
    this.stride = 0;
    this.time = 0;
    this.landTimer = 0;
    this.pose = null;
    this.setPose('idle');
    // Versetzt starten, damit Gruppen nicht im Gleichtakt atmen.
    this.action.time = Math.random() * this.action.getClip().duration;
    this.mixer.update(0);
  }

  /**
   * Teile einer anderen Figur an dieses Skelett hängen (z. B. Helm oder Rüstung).
   * @param {string} model
   * @param {string[]} names
   * @param {Record<string, string>} [colors] Eigene Farben, sonst die der Figur
   * @returns {THREE.SkinnedMesh[]}
   */
  addParts(model, names, colors) {
    const added = [];
    let skeleton = null;
    characterScene(model).traverse((source) => {
      if (!source.isSkinnedMesh || !names.includes(partName(source.name))) return;
      skeleton ??= new THREE.Skeleton(
        source.skeleton.bones.map((bone) => this.bones.get(bone.name)),
        source.skeleton.boneInverses,
      );
      const mesh = new THREE.SkinnedMesh(source.geometry, source.material);
      mesh.name = source.name;
      mesh.bind(skeleton, source.bindMatrix);
      this.rig.add(mesh);
      this.#register(mesh, model, partName(source.name), colors ?? null);
      added.push(mesh);
    });
    return added;
  }

  /** Teile wieder entfernen, die mit `addParts` dazukamen. @param {THREE.Object3D[]} meshes */
  removeParts(meshes) {
    for (const mesh of meshes) mesh.removeFromParent();
    this.parts = this.parts.filter((p) => !meshes.includes(p.mesh));
  }

  /** Teile der Grundfigur ein- oder ausblenden. @param {string[]} names @param {boolean} visible */
  showParts(names, visible) {
    for (const p of this.parts) {
      if (!p.colors && names.includes(p.part)) p.mesh.visible = visible;
    }
  }

  /** @param {Record<string, string>} colors */
  recolor(colors) {
    Object.assign(this.colors, colors);
    for (const p of this.parts) this.#paint(p);
  }

  /** @param {THREE.Object3D} object */
  attachRightHand(object) {
    this.handR.add(object);
  }

  /**
   * Pose wechseln. Dieselbe Pose erneut gesetzt startet sie nicht neu.
   * @param {Pose} pose
   * @param {object} [opts]
   * @param {boolean} [opts.restart]
   * @param {number} [opts.duration] Dauer im Spiel (Schläge, Rolle, Bogen)
   * @param {number} [opts.hit] Trefferzeitpunkt im Spiel
   * @param {number} [opts.variant] Stufe einer Schlagfolge, ab 0
   */
  setPose(pose, { restart = false, duration, hit, variant = 0 } = {}) {
    if (pose === this.pose && !restart) return;
    const airborne = this.pose === 'jump' || this.pose === 'fall';
    this.pose = pose;
    this.time = 0;
    this.landTimer = airborne && pose === 'idle' ? LAND_TIME : 0;
    this.#play(this.landTimer > 0 ? 'land' : pose, { duration, hit, variant });
  }

  /**
   * Animation weiterführen. Muss pro Simulationsschritt laufen.
   * @param {number} dt
   * @param {number} [speed=0] Tatsächliche Geschwindigkeit in m/s, für das Schritttempo
   */
  update(dt, speed = 0) {
    this.time += dt;
    if (this.landTimer > 0) {
      this.landTimer -= dt;
      if (this.landTimer <= 0) this.#play(this.pose, {});
    }
    if (this.timing) this.action.time = clipTime(this.time, this.timing);
    else if (this.stride > 0) {
      this.action.timeScale = Math.min(speed / (this.stride * this.scale), 2);
    }
    this.mixer.update(dt);
  }

  #play(pose, { duration, hit, variant = 0 }) {
    const def = POSES[pose];
    const { clip: defaultClip, impact } = def.variants?.[variant % def.variants.length] ?? def;
    const clip = animationClip(this.clips[pose] ?? defaultClip);
    const next = this.mixer.clipAction(clip);
    const previous = this.action;

    next.reset();
    next.timeScale = 1;
    next.setEffectiveWeight(1);
    next.setLoop(def.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    next.time = def.from ?? 0;
    this.stride = def.stride ?? 0;
    this.timing = null;
    if (duration && impact !== undefined) {
      // Abspielposition kommt aus clipTime(), der Mixer blendet nur noch über.
      // Knapp vor dem Ende halten, sonst springt der Clip an den Anfang.
      this.timing = { duration, hit: hit ?? duration / 2, impact, length: clip.duration - 0.001 };
      next.paused = true;
    }
    next.play();
    if (previous && previous !== next) {
      const fade = def.fade ?? FADE;
      previous.fadeOut(fade);
      next.fadeIn(fade);
    }
    this.action = next;
  }

  #register(mesh, model, part, colors) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Feste, großzügige Hülle: gilt für jede Pose, auch liegend.
    if (mesh.isSkinnedMesh) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
    const entry = { mesh, model, part, colors, source: mesh.material };
    this.parts.push(entry);
    this.#paint(entry);
  }

  #paint({ mesh, model, colors, source }) {
    mesh.material = tintedMaterial(model, source, { ...this.colors, ...colors });
  }

  #addEars() {
    const material = new THREE.MeshStandardMaterial({ color: this.colors.skin, roughness: 0.6 });
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 5), material);
      ear.scale.z = 0.5;
      ear.rotation.z = side * -1.25;
      ear.position.set(side * 0.62, 0.45, 0);
      ear.castShadow = true;
      this.head.add(ear);
    }
  }
}

/** "Ranger_ArmLeft" → "ArmLeft" @param {string} meshName */
function partName(meshName) {
  return meshName.slice(meshName.lastIndexOf('_') + 1);
}
