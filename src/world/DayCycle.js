import * as THREE from 'three';

/**
 * Stützpunkte des Tagesverlaufs. Zwischen den Stützpunkten wird linear interpoliert.
 * sun: Stärke des Sonnenlichts, hemi: Stärke des Himmelslichts, sky: Himmel- und Nebelfarbe.
 */
const KEYFRAMES = [
  { h: 0, sky: '#0b1426', sun: 0, hemi: 0.25 },
  { h: 5.5, sky: '#2a3556', sun: 0, hemi: 0.35 },
  { h: 7, sky: '#f2b58a', sun: 1.4, hemi: 0.8 },
  { h: 9, sky: '#9fd3e8', sun: 2.2, hemi: 1.1 },
  { h: 16, sky: '#9fd3e8', sun: 2.2, hemi: 1.1 },
  { h: 18, sky: '#f08a5d', sun: 1.2, hemi: 0.7 },
  { h: 19.5, sky: '#2a3556', sun: 0, hemi: 0.3 },
  { h: 24, sky: '#0b1426', sun: 0, hemi: 0.25 },
];

/**
 * Beleuchtung zur Tageszeit (0 bis 24 Uhr). Reine Funktion, daher testbar.
 * Die Sonne geht bei +x auf (6 Uhr), steht mittags über der Insel (12 Uhr) und geht bei -x unter (18 Uhr).
 * @param {number} hour
 * @returns {{ sky: THREE.Color, sun: number, hemi: number, sunPosition: {x: number, y: number, z: number} }}
 */
export function lightingAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 1;
  while (i < KEYFRAMES.length - 1 && KEYFRAMES[i].h < h) i += 1;
  const a = KEYFRAMES[i - 1];
  const b = KEYFRAMES[i];
  const t = THREE.MathUtils.clamp((h - a.h) / (b.h - a.h), 0, 1);

  const sky = new THREE.Color(a.sky).lerp(new THREE.Color(b.sky), t);
  const sun = THREE.MathUtils.lerp(a.sun, b.sun, t);
  const hemi = THREE.MathUtils.lerp(a.hemi, b.hemi, t);

  const angle = ((h - 6) / 12) * Math.PI;
  const sunPosition = {
    x: 40 * Math.cos(angle),
    y: 50 * Math.max(Math.sin(angle), 0.05),
    z: 20,
  };
  return { sky, sun, hemi, sunPosition };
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
