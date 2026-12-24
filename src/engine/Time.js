/** Feste Simulationsschrittweite: 60 Hz. */
export const FIXED_STEP = 1 / 60;

/** Obergrenze für einen Frame, damit nach Pausen keine Schritt-Lawine entsteht. */
export const MAX_FRAME_TIME = 0.25;

/** So weit (Sekunden) darf ein Bild vom Takt abweichen und gilt trotzdem als genau im Takt. */
const SNAP = 0.001;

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
    let clamped = Math.min(Math.max(frameSeconds, 0), MAX_FRAME_TIME);
    // Messrauschen der Bildzeiten glätten (60 und 120 Hz), sonst gibt es Leer- und Doppelschritte.
    const half = this.step / 2;
    const halves = Math.round(clamped / half);
    if (Math.abs(clamped - halves * half) < SNAP) clamped = halves * half;
    this.accumulator += clamped;
    let steps = 0;
    while (this.accumulator >= this.step - 1e-9) {
      this.accumulator -= this.step;
      steps += 1;
    }
    return steps;
  }

  /** Anteil des nächsten, noch nicht ausgeführten Schritts (0..1) für Interpolation. */
  get alpha() {
    return Math.max(0, this.accumulator / this.step);
  }
}
