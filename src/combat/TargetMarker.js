import * as THREE from 'three';

/** Heller Ring unter dem aktuellen Gegner. */
export class TargetMarker {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 32),
      new THREE.MeshBasicMaterial({
        color: '#ffe27a',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    scene.add(this.ring);
  }

  /** @param {{ x: number, y: number, z: number, config: { scale: number } } | null} target */
  update(target) {
    this.ring.visible = Boolean(target);
    if (!target) return;
    // Knapp über dem Boden, damit der Ring nicht mit dem Gelände flimmert.
    this.ring.position.set(target.x, target.y + 0.08, target.z);
    this.ring.scale.setScalar(target.config.scale);
  }
}
