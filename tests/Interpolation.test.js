import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Interpolation } from '../src/engine/Interpolation.js';

describe('Bildglättung', () => {
  const step = (move) => {
    const o = new THREE.Object3D();
    const smooth = new Interpolation();
    smooth.capture([o]);
    move(o);
    return { o, smooth };
  };

  it('zeichnet zwischen zwei Schritten und stellt danach den Stand wieder her', () => {
    const { o, smooth } = step((obj) => {
      obj.position.x = 1;
      obj.rotation.y = 3;
    });
    smooth.apply(0.25);
    expect(o.position.x).toBeCloseTo(0.25);
    expect(o.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0.75);
    smooth.restore();
    expect(o.position.x).toBe(1);
    expect([o.rotation.x, o.rotation.y, o.rotation.z]).toEqual([0, 3, 0]);
  });

  it('gleitet beim Versetzen nicht quer durch die Welt', () => {
    const { o, smooth } = step((obj) => (obj.position.x = 40));
    smooth.apply(0.5);
    expect(o.position.x).toBe(40);
  });
});
