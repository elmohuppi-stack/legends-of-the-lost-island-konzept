import * as THREE from 'three';

/**
 * Stützpunkte des Tagesverlaufs. Zwischen den Stützpunkten wird linear interpoliert.
 * sun: Stärke des Sonnenlichts, hemi: Stärke des Himmelslichts,
 * sky: Horizont- und Dunstfarbe, zenith: Farbe des Himmels über dem Kopf.
 */
const KEYFRAMES = [
  { h: 0, sky: '#121e36', zenith: '#050a18', sun: 0, hemi: 0.45 },
  { h: 5.5, sky: '#3a466b', zenith: '#141f45', sun: 0, hemi: 0.5 },
  { h: 7, sky: '#f6c39a', zenith: '#6c8fc4', sun: 1.4, hemi: 0.8 },
  { h: 9, sky: '#c6e0ea', zenith: '#3f82cc', sun: 2.3, hemi: 1.05 },
  { h: 16, sky: '#c6e0ea', zenith: '#3f82cc', sun: 2.3, hemi: 1.05 },
  { h: 18, sky: '#f6a570', zenith: '#5a6fae', sun: 1.5, hemi: 0.95 },
  { h: 19.5, sky: '#3a466b', zenith: '#141f45', sun: 0, hemi: 0.5 },
  { h: 24, sky: '#121e36', zenith: '#050a18', sun: 0, hemi: 0.45 },
];

/**
 * Beleuchtung zur Tageszeit (0 bis 24 Uhr). Reine Funktion, daher testbar.
 * Die Sonne geht bei +x auf (6 Uhr), steht mittags über der Insel (12 Uhr) und geht bei -x unter (18 Uhr).
 * @param {number} hour
 * night ist 0 am Tag und 1 in der Nacht, sunDir die Richtung zur sichtbaren Sonne.
 * @returns {{ sky: THREE.Color, zenith: THREE.Color, sun: number, hemi: number, night: number,
 *   sunPosition: {x: number, y: number, z: number}, sunDir: {x: number, y: number, z: number} }}
 */
export function lightingAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 1;
  while (i < KEYFRAMES.length - 1 && KEYFRAMES[i].h < h) i += 1;
  const a = KEYFRAMES[i - 1];
  const b = KEYFRAMES[i];
  const t = THREE.MathUtils.clamp((h - a.h) / (b.h - a.h), 0, 1);

  const sky = new THREE.Color(a.sky).lerp(new THREE.Color(b.sky), t);
  const zenith = new THREE.Color(a.zenith).lerp(new THREE.Color(b.zenith), t);
  const sun = THREE.MathUtils.lerp(a.sun, b.sun, t);
  const hemi = THREE.MathUtils.lerp(a.hemi, b.hemi, t);

  const angle = ((h - 6) / 12) * Math.PI;
  const sunPosition = {
    x: 40 * Math.cos(angle),
    y: 50 * Math.max(Math.sin(angle), 0.05),
    z: 20,
  };
  const elevation = Math.sin(angle);
  const len = Math.hypot(40 * Math.cos(angle), 34 * elevation, 20);
  const sunDir = {
    x: (40 * Math.cos(angle)) / len,
    y: (34 * elevation) / len,
    z: 20 / len,
  };
  const night = 1 - THREE.MathUtils.smoothstep(elevation, -0.3, 0.15);
  return { sky, zenith, sun, hemi, night, sunPosition, sunDir };
}

/**
 * Spielzeit: ein Tag dauert `dayLength` Sekunden echter Zeit.
 * Läuft nur, solange aufgerufen wird (das Spiel ruft advance() nicht im Menü auf).
 */
export class DayCycle {
  /**
   * @param {{ dayLength?: number, startHour?: number }} [opts]
   */
  constructor({ dayLength = 900, startHour = 8 } = {}) {
    this.dayLength = dayLength;
    this.elapsed = (startHour / 24) * dayLength;
  }

  /** @param {number} dt Sekunden echter Zeit. */
  advance(dt) {
    this.elapsed += dt;
  }

  /** @param {number} elapsed Gespeicherte Spielzeit in Sekunden. */
  restore(elapsed) {
    this.elapsed = elapsed;
  }

  /** Aktuelle Uhrzeit in Stunden, 0 bis 24. */
  get hour() {
    return ((this.elapsed % this.dayLength) / this.dayLength) * 24;
  }

  /** Tageszähler, beginnt bei 1. */
  get day() {
    return Math.floor(this.elapsed / this.dayLength) + 1;
  }

  /** Anzeige für das HUD, z. B. „Tag 2 · 08:15“. */
  clockText() {
    const hours = Math.floor(this.hour);
    const minutes = Math.floor((this.hour - hours) * 60);
    const pad = (n) => String(n).padStart(2, '0');
    return `Tag ${this.day} · ${pad(hours)}:${pad(minutes)}`;
  }
}
