/** Feste Simulationsschrittweite: 60 Hz. */
export const FIXED_STEP = 1 / 60;

/** Obergrenze für einen Frame, damit nach Pausen keine Schritt-Lawine entsteht. */
export const MAX_FRAME_TIME = 0.25;

/**
 * Fixed-Timestep-Akkumulator. Reine Logik ohne Browser-Abhängigkeit, daher testbar.
 */
export class FixedTimestep {
  /**
   * @param {number} [step]
   */
  constructor(step = FIXED_STEP) {
    this.step = step;
    this.accumulator = 0;
  }

  /**
   * Gibt an, wie viele feste Schritte für die vergangene Zeit ausgeführt werden sollen.
   * @param {number} frameSeconds Vergangene Zeit seit dem letzten Frame in Sekunden.
   * @returns {number} Anzahl der Simulationsschritte.
   */
  consume(frameSeconds) {
    const clamped = Math.min(Math.max(frameSeconds, 0), MAX_FRAME_TIME);
    this.accumulator += clamped;
    let steps = 0;
    while (this.accumulator >= this.step) {
      this.accumulator -= this.step;
      steps += 1;
    }
    return steps;
  }

  /** Anteil des nächsten, noch nicht ausgeführten Schritts (0..1) für Interpolation. */
  get alpha() {
    return this.accumulator / this.step;
  }
}
