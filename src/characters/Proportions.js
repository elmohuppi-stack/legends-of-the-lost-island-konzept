import * as THREE from 'three';

/**
 * Streckt die KayKit-Figuren: kleinerer Kopf, längere Beine und Arme. Das passiert einmal
 * beim Laden, an der Ruhepose der Knochen und an den Clips. Netze, Texturen und
 * Animationsdateien bleiben unverändert.
 */

const HEAD_SCALE = 0.65;

/** Abstand zum Elternknochen: Faktor > 1 verlängert das Glied darüber. */
const BONE_LENGTH = {
  lowerlegl: 1.6,
  lowerlegr: 1.6,
  footl: 1.6,
  footr: 1.6,
  lowerarml: 1.2,
  lowerarmr: 1.2,
  wristl: 1.2,
  wristr: 1.2,
  chest: 1.1,
};

const LEG = ['lowerlegl', 'footl'];

const point = new THREE.Vector3();
const turn = new THREE.Quaternion();

/**
 * Ruhepose einer geladenen Figur anpassen (verändert `rig`).
 * @param {THREE.Object3D} rig
 */
export function stretchRig(rig) {
  const before = lowestJoint(rig);
  for (const [name, factor] of Object.entries(BONE_LENGTH)) {
    rig.getObjectByName(name).position.multiplyScalar(factor);
  }
  rig.getObjectByName('head').scale.multiplyScalar(HEAD_SCALE);
  raiseHips(rig, before - lowestJoint(rig));
}

/**
 * Clip passend zur gestreckten Figur. Die Hüfte wandert so mit, dass der tiefste Punkt
 * des Körpers auf seiner Höhe bleibt: Füße stehen auf dem Boden, Liegende liegen auf.
 * @param {THREE.AnimationClip} clip
 * @param {THREE.Object3D} rig Skelett in der ursprünglichen Ruhepose
 * @returns {THREE.AnimationClip}
 */
export function stretchClip(clip, rig) {
  const stretched = clip.clone();
  for (const track of stretched.tracks) {
    const [bone, property] = track.name.split('.');
    if (property === 'position' && BONE_LENGTH[bone]) scaleValues(track, BONE_LENGTH[bone]);
    if (property === 'scale' && bone === 'head') scaleValues(track, HEAD_SCALE);
  }

  const original = rig.clone(true);
  const target = rig.clone(true);
  stretchRig(target);
  // Längere Beine machen größere Schritte, die Hüfte legt entsprechend mehr Weg zurück.
  const reach = legLength(target) / legLength(original);

  const showOriginal = poser(original, clip);
  const showTarget = poser(target, stretched);
  const times = stretched.tracks.reduce((a, b) => (b.times.length > a.times.length ? b : a)).times;
  const hipsFrom = original.getObjectByName('hips');
  const hipsTo = target.getObjectByName('hips');
  const values = [];
  for (const time of times) {
    showOriginal(time);
    showTarget(time);
    const { x, y, z } = hipsFrom.position;
    hipsTo.position.set(x * reach, y, z * reach);
    raiseHips(target, lowestJoint(original) - lowestJoint(target));
    values.push(...hipsTo.position.toArray());
  }
  stretched.tracks = stretched.tracks.filter((track) => track.name !== 'hips.position');
  stretched.tracks.push(new THREE.VectorKeyframeTrack('hips.position', times.slice(), values));
  return stretched;
}

/** Höhe des tiefsten Gelenks. @param {THREE.Object3D} rig */
export function lowestJoint(rig) {
  rig.updateMatrixWorld(true);
  let lowest = Infinity;
  rig.getObjectByName('hips').traverse((o) => {
    // Waffengriffe sind keine Körperteile, Netze hängen nicht an der Hüfte.
    if (o.name.startsWith('handslot')) return;
    lowest = Math.min(lowest, point.setFromMatrixPosition(o.matrixWorld).y);
  });
  return lowest;
}

/** Hüfte um eine Höhe in Weltrichtung verschieben, auch wenn die Wurzel gedreht ist. */
function raiseHips(rig, height) {
  const hips = rig.getObjectByName('hips');
  hips.parent.getWorldQuaternion(turn).invert();
  hips.position.add(point.set(0, height, 0).applyQuaternion(turn));
}

function legLength(rig) {
  return LEG.reduce((sum, name) => sum + rig.getObjectByName(name).position.length(), 0);
}

function scaleValues(track, factor) {
  track.values = track.values.map((v) => v * factor);
}

/** @returns {(time: number) => void} Stellt `rig` in die Pose zum Zeitpunkt `time` */
function poser(rig, clip) {
  const mixer = new THREE.AnimationMixer(rig);
  const action = mixer.clipAction(clip).play();
  return (time) => {
    action.time = time;
    mixer.update(0);
  };
}
