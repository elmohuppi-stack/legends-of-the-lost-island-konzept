import * as THREE from 'three';

export const CHEST_REACH = 2.2;

/**
 * Schatztruhe mit aufklappbarem Deckel. Öffnet sich per E, gibt einmalig Beute.
 */
export class Chest {
  /**
   * @param {object} opts
   * @param {THREE.Scene} opts.scene
   * @param {number} opts.x
   * @param {number} opts.z
   * @param {number} opts.y Bodenhöhe
   * @param {number} [opts.yaw=0]
   */
  constructor({ scene, x, z, y, yaw = 0 }) {
    this.x = x;
    this.z = z;
    this.y = y;
    this.opened = false;
    this.openProgress = 0;

    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;

    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.85 });
    const metal = new THREE.MeshStandardMaterial({
      color: '#c9a227',
      metalness: 0.6,
      roughness: 0.4,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), wood);
    body.position.y = 0.25;
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.62), metal);
    band.position.y = 0.25;
    this.group.add(band);

    // Deckel mit Scharnier an der Rückkante.
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.5, -0.3);
    this.group.add(this.lidPivot);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.6), wood);
    lid.position.set(0, 0.11, 0.3);
    lid.castShadow = true;
    this.lidPivot.add(lid);
    const lidBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.62), metal);
    lidBand.position.set(0, 0.11, 0.3);
    this.lidPivot.add(lidBand);

    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.05), metal);
    lock.position.set(0, 0.45, 0.33);
    this.group.add(lock);

    scene.add(this.group);
  }

  /** @param {{ x: number, z: number }} player */
  canInteract(player) {
    if (this.opened) return false;
    return Math.hypot(player.x - this.x, player.z - this.z) <= CHEST_REACH;
  }

  /**
   * Öffnet die Truhe. Gibt true zurück, wenn sie gerade geöffnet wurde.
   * @returns {boolean}
   */
  open() {
    if (this.opened) return false;
    this.opened = true;
    return true;
  }

  /** @param {number} dt */
  update(dt) {
    const target = this.opened ? 1 : 0;
    this.openProgress += (target - this.openProgress) * (1 - Math.exp(-6 * dt));
    this.lidPivot.rotation.x = -this.openProgress * 1.9;
  }

  /** Truhe zurücksetzen (nach Respawn). */
  reset() {
    this.opened = false;
    this.openProgress = 0;
    this.lidPivot.rotation.x = 0;
  }
}
