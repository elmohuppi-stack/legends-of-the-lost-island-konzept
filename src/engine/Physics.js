import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Kapselt Rapier. Der Rest des Spiels arbeitet nur über diese Klasse,
 * damit die Physik-Engine später austauschbar bleibt.
 */
export class Physics {
  /** @param {typeof RAPIER} rapier */
  constructor(rapier) {
    this.RAPIER = rapier;
    this.world = new rapier.World({ x: 0, y: -9.81, z: 0 });
  }

  /**
   * Rapier muss vor der ersten Nutzung initialisiert (WASM geladen) werden.
   * @returns {Promise<Physics>}
   */
  static async create() {
    await RAPIER.init();
    return new Physics(RAPIER);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} hx halbe Kantenlänge
   * @param {number} hy
   * @param {number} hz
   * @param {boolean} [dynamic=true] false für statische Körper
   */
  addBox(x, y, z, hx, hy, hz, dynamic = true) {
    const desc = dynamic ? this.RAPIER.RigidBodyDesc.dynamic() : this.RAPIER.RigidBodyDesc.fixed();
    const body = this.world.createRigidBody(desc.setTranslation(x, y, z));
    this.world.createCollider(this.RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
    return body;
  }

  /** @param {number} dt Fester Schritt in Sekunden. */
  step(dt) {
    this.world.timestep = dt;
    this.world.step();
  }

  /**
   * Liefert die Linienpaare für den Debug-Renderer.
   * @returns {{ vertices: Float32Array, colors: Float32Array }}
   */
  debugBuffers() {
    const { vertices, colors } = this.world.debugRender();
    return { vertices, colors };
  }
}
