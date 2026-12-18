import * as THREE from 'three';

const DISTANCE = 4.6;
const MIN_DISTANCE = 0.9;
const SHOULDER = 1.25;
export const MOUSE_SENSITIVITY = 0.0022;
const CAMERA_RADIUS = 0.3;

/**
 * Third-Person-Kamera: hinter der Figur, mit Mausdrehung und Kollision
 * gegen Bäume, Felsen und das Gelände.
 */
export class ThirdPersonCamera {
  /**
   * @param {THREE.PerspectiveCamera} camera
   */
  constructor(camera) {
    /** Radiant pro Pixel Mausbewegung; im Menü einstellbar. */
    this.sensitivity = MOUSE_SENSITIVITY;
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0.18;
    this.distance = DISTANCE;
    this.target = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.smoothed = new THREE.Vector3();
    this.initialized = false;
  }

  /**
   * @param {number} dt
   * @param {object} ctx
   * @param {{ x: number, y: number, z: number }} ctx.focus Punkt, auf den die Kamera schaut
   * @param {{ x: number, z: number, r: number }[]} ctx.colliders
   * @param {(x: number, z: number) => number} ctx.groundAt
   * @param {{ x: number, y: number, z: number }} [ctx.shake]
   * @param {{ dx: number, dy: number, locked: boolean }} ctx.mouse
   */
  update(dt, ctx) {
    if (ctx.mouse.locked) {
      this.yaw -= ctx.mouse.dx * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch + ctx.mouse.dy * this.sensitivity, -0.2, 0.9);
    }

    const f = ctx.focus;
    this.target.set(f.x, f.y + SHOULDER, f.z);

    // Richtung vom Ziel zur Kamera (Kamera blickt entgegengesetzt).
    const cp = Math.cos(this.pitch);
    const dirX = Math.sin(this.yaw) * cp;
    const dirY = Math.sin(this.pitch);
    const dirZ = Math.cos(this.yaw) * cp;

    // Kollision: größten freien Abstand auf dem Strahl suchen.
    let dist = DISTANCE;
    for (let d = DISTANCE; d >= MIN_DISTANCE; d -= 0.15) {
      const px = this.target.x + dirX * d;
      const py = this.target.y + dirY * d;
      const pz = this.target.z + dirZ * d;
      if (py < ctx.groundAt(px, pz) + 0.25) continue;
      let blocked = false;
      for (const c of ctx.colliders) {
        if (Math.hypot(px - c.x, pz - c.z) < c.r + CAMERA_RADIUS) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        dist = d;
        break;
      }
      dist = d - 0.15;
    }
    this.distance = THREE.MathUtils.lerp(this.distance, dist, 1 - Math.exp(-10 * dt));

    this.desired.set(
      this.target.x + dirX * this.distance,
      this.target.y + dirY * this.distance,
      this.target.z + dirZ * this.distance,
    );

    if (!this.initialized) {
      this.smoothed.copy(this.desired);
      this.initialized = true;
    } else {
      this.smoothed.lerp(this.desired, 1 - Math.exp(-14 * dt));
    }

    this.camera.position.copy(this.smoothed);
    if (ctx.shake) this.camera.position.add(ctx.shake);
    this.camera.lookAt(this.target);
  }

  /** Blickrichtung der Kamera als Winkel, für Bewegung relativ zur Kamera. */
  get yawAngle() {
    return this.yaw;
  }
}
