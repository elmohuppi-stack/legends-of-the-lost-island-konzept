/**
 * Zeitverlauf eines Schlags: Der Clip wird so gestreckt, dass sein Trefferpunkt genau
 * dann erreicht ist, wenn der Schlag im Spiel trifft.
 *
 * @param {number} t Sekunden seit Beginn des Schlags
 * @param {object} timing
 * @param {number} timing.duration Dauer des Schlags im Spiel
 * @param {number} timing.hit Zeitpunkt des Treffers im Spiel
 * @param {number} timing.impact Zeitpunkt des Treffers im Clip
 * @param {number} timing.length Länge des Clips
 * @returns {number} Abspielposition im Clip
 */
export function clipTime(t, { duration, hit, impact, length }) {
  if (t <= 0) return 0;
  if (t < hit) return (t / hit) * impact;
  if (t >= duration) return length;
  return impact + ((t - hit) / (duration - hit)) * (length - impact);
}

/**
 * Gangart zu einer Geschwindigkeit. Kleine Figuren rennen früher als große.
 * @param {number} speed Tatsächliche Geschwindigkeit in m/s
 * @param {number} [scale=1] Größe der Figur
 * @returns {'idle' | 'walk' | 'run'}
 */
export function gaitFor(speed, scale = 1) {
  if (speed < 0.15) return 'idle';
  return speed < 1.7 * scale ? 'walk' : 'run';
}
