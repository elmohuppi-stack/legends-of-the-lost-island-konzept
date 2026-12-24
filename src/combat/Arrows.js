import * as THREE from 'three';
import { insideCollider } from './Geometry.js';

export const ARROW_GRAVITY = 9;
const LIFE = 4;
const MAX_ARROWS = 40;
const HIT_RADIUS = 0.45;

/**
 * Pfeile: einfache Flugbahnen mit Schwerkraft. Treffer werden über Kreise geprüft,
 * wie beim restlichen Kampf. Pfeile bleiben nach einem Treffer nicht liegen.
 */
export class Arrows {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.7, 4);
    shaftGeo.rotateX(Math.PI / 2);
    const tipGeo = new THREE.ConeGeometry(0.03, 0.1, 5);
    tipGeo.rotateX(Math.PI / 2);
    tipGeo.translate(0, 0, 0.4);
    const mat = new THREE.MeshStandardMaterial({ color: '#c9b08a' });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', metalness: 0.5 });
    /** @type {{ mesh: THREE.Group, vel: THREE.Vector3, life: number, active: boolean, damage: number, hit: Set<any> }[]} */
    this.pool = [];
    for (let i = 0; i < MAX_ARROWS; i++) {
      const mesh = new THREE.Group();
      mesh.add(new THREE.Mesh(shaftGeo, mat));
      mesh.add(new THREE.Mesh(tipGeo, tipMat));
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        active: false,
        damage: 0,
        hit: new Set(),
      });
    }
  }

  /**
   * @param {{ x: number, y: number, z: number }} origin
   * @param {THREE.Vector3} velocity
   * @param {number} damage
   */
  shoot(origin, velocity, damage) {
    const a = this.pool.find((p) => !p.active);
    if (!a) return false;
    a.active = true;
    a.life = 0;
    a.damage = damage;
    a.hit.clear();
    a.vel.copy(velocity);
    a.mesh.position.set(origin.x, origin.y, origin.z);
    a.mesh.visible = true;
    a.mesh.lookAt(origin.x + velocity.x, origin.y + velocity.y, origin.z + velocity.z);
    return true;
  }

  /**
   * @param {number} dt
   * @param {object} ctx
   * @param {() => { x: number, y: number, z: number, alive: boolean, id: string }[]} ctx.targets
   * @param {(x: number, z: number) => number} ctx.groundAt
   * @param {import('./Geometry.js').Collider[]} ctx.colliders
   * @param {(target: any, damage: number) => void} ctx.onHit Treffer auf einen Gegner
   */
  update(dt, ctx) {
    for (const a of this.pool) {
      if (!a.active) continue;
      a.life += dt;
      a.vel.y -= ARROW_GRAVITY * dt;
      a.mesh.position.addScaledVector(a.vel, dt);
      a.mesh.lookAt(
        a.mesh.position.x + a.vel.x,
        a.mesh.position.y + a.vel.y,
        a.mesh.position.z + a.vel.z,
      );

      const p = a.mesh.position;
      let done = a.life > LIFE || p.y < ctx.groundAt(p.x, p.z);
      if (!done) {
        for (const c of ctx.colliders) {
          if (insideCollider(c, p.x, p.z)) {
            done = true;
            break;
          }
        }
      }
      if (!done) {
        for (const t of ctx.targets()) {
          if (!t.alive || a.hit.has(t.id)) continue;
          const dx = p.x - t.x;
          const dz = p.z - t.z;
          const dy = p.y - (t.y + 1);
          if (Math.hypot(dx, dz) < HIT_RADIUS && Math.abs(dy) < 1.1) {
            a.hit.add(t.id);
            ctx.onHit(t, a.damage);
            done = true;
            break;
          }
        }
      }
      if (done) {
        a.active = false;
        a.mesh.visible = false;
      }
    }
  }

  clear() {
    for (const a of this.pool) {
      a.active = false;
      a.mesh.visible = false;
    }
  }
}
