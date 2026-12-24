import * as THREE from 'three';
import { Figure } from '../characters/Figure.js';
import { lerpAngle } from '../characters/Player.js';

const GREET_RANGE = 5;
const GREET_TIME = 2.1;
const ANIMATION_RANGE = 60;

/**
 * Dorfbewohner: steht oder arbeitet, wendet sich dem Spieler zu und winkt zur Begrüßung.
 * Eine Markierung über dem Kopf zeigt, wenn es etwas zu erledigen gibt.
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
   * @param {{ model: string, head?: string, hide?: string[] }} opts.figure Teile der Figur
   * @param {'idle'|'work'} [opts.pose] Beschäftigung, wenn niemand in der Nähe ist
   * @param {THREE.Scene} opts.scene
   * @param {(x: number, z: number) => number} opts.groundAt
   */
  constructor({ id, name, role, x, z, yaw, colors, figure, pose = 'idle', scene, groundAt }) {
    this.id = id;
    this.name = name;
    this.role = role;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.homeYaw = yaw;
    this.restPose = pose;
    this.greetTimer = 0;
    this.greeted = false;

    this.figure = new Figure({ ...figure, colors, clips: { idle: 'Idle_B' } });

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

  /**
   * @param {number} dt
   * @param {{ x: number, z: number }} player
   */
  update(dt, player) {
    this.time += dt;
    this.marker.position.y = 2.25 + Math.sin(this.time * 3) * 0.08;
    this.marker.rotation.y += dt * 2;

    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist > ANIMATION_RANGE) return;

    const near = dist < GREET_RANGE;
    if (near && !this.greeted) this.greetTimer = GREET_TIME;
    // Erst wenn der Spieler deutlich weg war, wird er neu begrüßt.
    if (near) this.greeted = true;
    else if (dist > GREET_RANGE * 3) this.greeted = false;
    this.greetTimer = Math.max(0, this.greetTimer - dt);

    const goal = near ? Math.atan2(dx, dz) : this.homeYaw;
    this.yaw = lerpAngle(this.yaw, goal, 1 - Math.exp(-5 * dt));
    this.group.rotation.y = this.yaw;

    if (this.greetTimer > 0) this.figure.setPose('wave');
    else this.figure.setPose(near ? 'idle' : this.restPose);
    this.figure.update(dt);
  }
}
