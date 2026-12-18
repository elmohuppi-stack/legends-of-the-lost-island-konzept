import * as THREE from 'three';
import { ToyFigure } from '../characters/ToyFigure.js';

/**
 * Dorfbewohner: Figur mit ruhiger Idle-Pose, Name und einer Markierung über dem Kopf,
 * wenn es etwas zu erledigen gibt.
 */
export class Npc {
  /**
   * @param {object} opts
   * @param {string} opts.id
   * @param {string} opts.name
   * @param {string} opts.role
   * @param {number} opts.x
   * @param {number} opts.z
   * @param {number} opts.yaw
   * @param {Record<string, string>} opts.colors
   * @param {boolean} [opts.beard]
   * @param {THREE.Scene} opts.scene
   * @param {(x: number, z: number) => number} opts.groundAt
   */
  constructor({ id, name, role, x, z, yaw, colors, beard, scene, groundAt }) {
    this.id = id;
    this.name = name;
    this.role = role;
    this.x = x;
    this.z = z;
    this.yaw = yaw;

    this.figure = new ToyFigure(colors, { scale: 1 });
    if (beard) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.12, 0.08),
        new THREE.MeshStandardMaterial({ color: colors.hair, roughness: 0.9 }),
      );
      b.position.set(0, 0.08, 0.2);
      this.figure.head.add(b);
    }

    this.marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: '#ffd54a', emissive: '#7a5a00', roughness: 0.4 }),
    );
    this.marker.visible = false;

    this.group = new THREE.Group();
    this.group.add(this.figure.root);
    this.group.add(this.marker);
    this.group.position.set(x, groundAt(x, z), z);
    this.group.rotation.y = yaw;
    scene.add(this.group);
    this.groundAt = groundAt;
    this.time = Math.random() * 10;
  }

  /** @returns {{ x: number, y: number, z: number }} */
  get position() {
    return { x: this.x, y: this.group.position.y, z: this.z };
  }

  /** @param {'none'|'offer'|'ready'} mark */
  setMark(mark) {
    this.marker.visible = mark !== 'none';
    this.marker.material.color.set(mark === 'ready' ? '#7fe07a' : '#ffd54a');
  }

  /** @param {number} dt */
  update(dt) {
    this.time += dt;
    this.figure.setPose('idle');
    this.figure.update(dt);
    this.marker.position.y = 2.25 + Math.sin(this.time * 3) * 0.08;
    this.marker.rotation.y += dt * 2;
  }
}
