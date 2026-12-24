/** Weiter als so (in Metern) bewegt sich in einem Schritt nichts: dann ist es ein Versetzen. */
const TELEPORT = 1.5;

/**
 * Glättet das Bild zwischen den festen Simulationsschritten: Gezeichnet wird ein Stand
 * zwischen dem vorletzten und dem letzten Schritt, danach gilt wieder der letzte.
 * Ohne das ruckelt die Bewegung, sobald Schritte und Bildwiederholung nicht exakt passen.
 */
export class Interpolation {
  constructor() {
    /** @type {Map<import('three').Object3D, { position: any, rotation: any, quaternion: any }>} */
    this.previous = new Map();
    this.changed = [];
  }

  /** Vor jedem Simulationsschritt. @param {import('three').Object3D[]} objects */
  capture(objects) {
    this.previous.clear();
    for (const o of objects) {
      this.previous.set(o, {
        position: o.position.clone(),
        rotation: o.rotation.clone(),
        quaternion: o.quaternion.clone(),
      });
    }
  }

  /** Vor dem Zeichnen. @param {number} alpha 0 = vorletzter Schritt, 1 = letzter */
  apply(alpha) {
    for (const [o, before] of this.previous) {
      const moved = !o.position.equals(before.position);
      const turned = !o.quaternion.equals(before.quaternion);
      if (!moved && !turned) continue;
      if (o.position.distanceTo(before.position) > TELEPORT) continue;
      // Die Drehung als Euler merken: aus dem Quaternion zurückgerechnet kämen andere Winkel heraus.
      this.changed.push({ o, position: o.position.clone(), rotation: o.rotation.clone() });
      o.position.lerpVectors(before.position, o.position, alpha);
      if (turned) o.quaternion.slerpQuaternions(before.quaternion, o.quaternion.clone(), alpha);
    }
  }

  /** Nach dem Zeichnen: die Simulation rechnet mit ihrem eigenen Stand weiter. */
  restore() {
    for (const { o, position, rotation } of this.changed) {
      o.position.copy(position);
      o.rotation.copy(rotation);
    }
    this.changed.length = 0;
  }
}
