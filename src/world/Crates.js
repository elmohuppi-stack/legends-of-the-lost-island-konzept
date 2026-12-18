import * as THREE from 'three';

/**
 * Kisten mit echter Physik (Rapier). Mit dem Schwert wegstoßbar.
 * Rapier liefert Position und Drehung, die Meshes folgen dem Körper.
 */
export class Crates {
  /**
   * @param {object} opts
   * @param {THREE.Scene} opts.scene
   * @param {import('../engine/Physics.js').Physics} opts.physics
   * @param {{ x: number, z: number }[]} opts.positions
   * @param {(x: number, z: number) => number} opts.groundAt
   */
  constructor({ scene, physics, positions, groundAt }) {
    this.scene = scene;
    this.physics = physics;
    this.groundAt = groundAt;
    this.home = positions.map((p) => ({ x: p.x, z: p.z }));
    /** @type {{ mesh: THREE.Mesh, body: any, home: { x: number, z: number } }[]} */
    this.items = [];

    this.geometry = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    this.material = new THREE.MeshStandardMaterial({ color: '#b07a3c', roughness: 0.8 });
    for (const home of this.home) {
      const mesh = new THREE.Mesh(this.geometry, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      const body = physics.addBox(
        home.x,
        groundAt(home.x, home.z) + 0.45,
        home.z,
        0.4,
        0.4,
        0.4,
        true,
      );
      this.items.push({ mesh, body, home });
    }
    this.#sync();
  }

  /**
   * Stößt Kisten im Bereich eines Schlags an.
   * @param {(p: { x: number, y: number, z: number }) => boolean} inArc Prüffunktion für die Kiste
   * @param {{ x: number, z: number }} dir Schlagrichtung
   * @param {number} strength
   * @returns {number} Anzahl der getroffenen Kisten
   */
  hitWithin(inArc, dir, strength) {
    let n = 0;
    for (const item of this.items) {
      const t = item.body.translation();
      if (!inArc(t)) continue;
      const len = Math.hypot(dir.x, dir.z) || 1;
      item.body.applyImpulse(
        { x: (dir.x / len) * strength, y: strength * 0.35, z: (dir.z / len) * strength },
        true,
      );
      n += 1;
    }
    return n;
  }

  /** Kisten zurück an ihre Startpunkte setzen (nach Respawn). */
  reset() {
    for (const item of this.items) {
      const y = this.groundAt(item.home.x, item.home.z) + 0.45;
      item.body.setTranslation({ x: item.home.x, y, z: item.home.z }, true);
      item.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      item.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      item.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  /**
   * Physik-Zustand auf die Meshes übertragen. Nach jedem Physikschritt aufrufen.
   */
  sync() {
    this.#sync();
  }

  #sync() {
    for (const { mesh, body } of this.items) {
      const t = body.translation();
      const r = body.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  dispose() {
    for (const { mesh } of this.items) this.scene.remove(mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
