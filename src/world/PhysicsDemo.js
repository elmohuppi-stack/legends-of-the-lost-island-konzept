import * as THREE from 'three';

/**
 * Phase-0-Testszene: ein Stapel Boxen, die auf den Boden fallen,
 * und eine Taste (Leertaste), die eine neue Box aus der Blickrichtung wirft.
 * Dient dem Nachweis, dass Rendering, Schleife, Eingabe und Physik zusammenarbeiten.
 */
export class PhysicsDemo {
  /**
   * @param {object} opts
   * @param {THREE.Scene} opts.scene
   * @param {import('../engine/Physics.js').Physics} opts.physics
   * @param {import('../engine/Input.js').Input} opts.input
   * @param {THREE.Camera} opts.camera
   */
  constructor({ scene, physics, input, camera }) {
    this.scene = scene;
    this.physics = physics;
    this.input = input;
    this.camera = camera;
    /** @type {{ mesh: THREE.Mesh, body: any }[]} */
    this.boxes = [];

    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.palette = ['#e4572e', '#29335c', '#f3a712', '#76b041', '#a8dadc', '#8e5572'];
    this.colorIndex = 0;
    this.forward = new THREE.Vector3();

    for (let i = 0; i < 5; i++) {
      this.spawn(new THREE.Vector3(0, 3 + i * 1.1, -6), new THREE.Vector3());
    }
  }

  /**
   * @param {THREE.Vector3} position
   * @param {THREE.Vector3} velocity
   */
  spawn(position, velocity) {
    const color = this.palette[this.colorIndex % this.palette.length];
    this.colorIndex += 1;
    const mesh = new THREE.Mesh(
      this.geometry,
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const body = this.physics.addBox(position.x, position.y, position.z, 0.5, 0.5, 0.5, true);
    body.setLinvel({ x: velocity.x, y: velocity.y, z: velocity.z }, true);
    this.boxes.push({ mesh, body });
  }

  /** @param {number} _dt */
  update(_dt) {
    if (this.input.wasPressed('Space')) {
      this.camera.getWorldDirection(this.forward);
      const start = this.camera.position.clone().addScaledVector(this.forward, 1.5);
      this.spawn(start, this.forward.clone().multiplyScalar(14));
    }
  }

  /** @param {number} _alpha */
  render(_alpha) {
    for (const { mesh, body } of this.boxes) {
      const t = body.translation();
      const r = body.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  dispose() {
    for (const { mesh } of this.boxes) {
      this.scene.remove(mesh);
      mesh.material.dispose();
    }
    this.geometry.dispose();
    this.boxes = [];
  }
}
