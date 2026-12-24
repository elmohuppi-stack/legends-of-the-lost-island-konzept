/**
 * So weit darf der Boden in einem Schritt unter den Füßen wegsinken, ohne dass die Figur
 * als fallend gilt. Deckt steile Hänge im Sprint ab, echte Stufen und Sprünge nicht.
 */
export const GROUND_SNAP = 0.3;

/**
 * Schwerkraft und Bodenkontakt für einen Simulationsschritt.
 * @param {{ y: number, vy: number, onGround: boolean }} body
 * @param {number} ground Geländehöhe unter der Figur
 * @param {number} gravity
 * @param {number} dt
 * @returns {{ y: number, vy: number, onGround: boolean }}
 */
export function stepVertical(body, ground, gravity, dt) {
  const vy = body.vy - gravity * dt;
  const y = body.y + vy * dt;
  // Wer am Boden war und nicht abspringt, bleibt auch bergab am Boden.
  const sticks = body.onGround && body.vy <= 0 && y - ground <= GROUND_SNAP;
  if (y <= ground || sticks) return { y: ground, vy: 0, onGround: true };
  return { y, vy, onGround: false };
}
