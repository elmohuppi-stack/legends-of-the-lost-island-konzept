import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { lowestJoint, stretchClip, stretchRig } from '../src/characters/Proportions.js';

let source;
let stretched;

beforeAll(async () => {
  const file = readFileSync('public/models/animations.glb');
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
  source = await new GLTFLoader().parseAsync(buffer, '');
  stretched = source.scene.clone(true);
  stretchRig(stretched);
});

function pose(rig, clip, time) {
  const copy = rig.clone(true);
  const mixer = new THREE.AnimationMixer(copy);
  mixer.clipAction(clip).play().time = time;
  mixer.update(0);
  return copy;
}

describe('Gestreckte Proportionen', () => {
  it('Kopf kleiner, Beine länger, Füße auf derselben Höhe', () => {
    const part = (rig, name) => rig.getObjectByName(name);
    expect(part(stretched, 'head').scale.x).toBeLessThan(part(source.scene, 'head').scale.x);
    expect(part(stretched, 'footl').position.length()).toBeGreaterThan(
      part(source.scene, 'footl').position.length(),
    );
    expect(lowestJoint(stretched)).toBeCloseTo(lowestJoint(source.scene), 5);
  });

  it('kein Clip schwebt oder sinkt ein', () => {
    for (const clip of source.animations) {
      const result = stretchClip(clip, source.scene);
      expect(result.duration, clip.name).toBeCloseTo(clip.duration, 5);
      for (const share of [0, 0.25, 0.5, 0.75, 1]) {
        const time = share * clip.duration;
        const before = lowestJoint(pose(source.scene, clip, time));
        const after = lowestJoint(pose(stretched, result, time));
        expect(Math.abs(after - before), `${clip.name} bei ${share}`).toBeLessThan(0.03);
      }
    }
  });

  it('lässt den Ausgangsclip unverändert', () => {
    const clip = source.animations[0];
    const before = clip.tracks.map((t) => [...t.values]);
    stretchClip(clip, source.scene);
    expect(clip.tracks.map((t) => [...t.values])).toEqual(before);
  });
});
