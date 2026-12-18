import * as THREE from 'three';

const MAX_PARTICLES = 200;
const GRAVITY = 9;

/**
 * Trefferpartikel und Kamera-Wackeln. Partikel werden in einem Pool wiederverwendet.
 */
export class Effects {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.geometry = new THREE.SphereGeometry(0.07, 6, 4);
    /** @type {{ mesh: THREE.Mesh, vel: THREE.Vector3, life: number, maxLife: number, active: boolean }[]} */
    this.pool = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true });
      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1, active: false });
    }
    this.shake = 0;
    this.shakeOffset = new THREE.Vector3();
  }

  /**
   * @param {{ x: number, y: number, z: number }} pos
   * @param {string} color
   * @param {number} [count=10]
   * @param {number} [speed=4]
   */
  burst(pos, color, count = 10, speed = 4) {
    for (let i = 0; i < count; i++) {
      const p = this.pool.find((q) => !q.active);
      if (!p) return;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.3;
      p.mesh.visible = true;
      p.mesh.material.color.set(color);
      p.mesh.material.opacity = 1;
      p.mesh.position.set(pos.x, pos.y, pos.z);
      p.mesh.scale.setScalar(0.6 + Math.random() * 0.8);
      p.vel.set(
        (Math.random() * 2 - 1) * speed,
        Math.random() * speed * 0.9 + 1,
        (Math.random() * 2 - 1) * speed,
      );
    }
  }

  /** @param {number} amount 0..1 */
  addShake(amount) {
    this.shake = Math.min(1, this.shake + amount);
  }

  /** @param {number} dt */
  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= GRAVITY * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = 1 - p.life / p.maxLife;
    }

    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * this.shake * 0.25;
    this.shakeOffset.set((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s, 0);
  }
}
