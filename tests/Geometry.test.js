import { describe, it, expect } from 'vitest';
import {
  isInArc,
  pushOutOfColliders,
  lineBlocked,
  insideCollider,
} from '../src/combat/Geometry.js';

describe('isInArc', () => {
  const origin = { x: 0, z: 0 };
  const facing = { x: 0, z: 1 }; // blickt in +z

  it('trifft ein Ziel direkt vor dem Spieler', () => {
    expect(isInArc(origin, facing, { x: 0, z: 1 }, 2, 110)).toBe(true);
  });

  it('trifft nicht hinter dem Spieler', () => {
    expect(isInArc(origin, facing, { x: 0, z: -1 }, 2, 110)).toBe(false);
  });

  it('trifft nicht außerhalb der Reichweite', () => {
    expect(isInArc(origin, facing, { x: 0, z: 3 }, 2, 110)).toBe(false);
  });

  it('berücksichtigt den Öffnungswinkel', () => {
    // 45° seitlich: innerhalb eines 110°-Bogens (±55°), außerhalb eines 60°-Bogens (±30°).
    const side = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
    expect(isInArc(origin, facing, side, 2, 110)).toBe(true);
    expect(isInArc(origin, facing, side, 2, 60)).toBe(false);
  });

  it('nimmt Ziele direkt am Ursprung immer an', () => {
    expect(isInArc(origin, facing, { x: 0, z: 0 }, 2, 110)).toBe(true);
  });
});

describe('pushOutOfColliders', () => {
  it('lässt Punkte außerhalb unverändert', () => {
    const p = { x: 5, z: 5 };
    const moved = pushOutOfColliders(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(moved).toBe(false);
    expect(p).toEqual({ x: 5, z: 5 });
  });

  it('schiebt Punkte aus einem Kreis heraus', () => {
    const p = { x: 0.5, z: 0 };
    pushOutOfColliders(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35, 5);
    expect(p.z).toBeCloseTo(0, 5);
  });

  it('behandelt den Mittelpunkt ohne Division durch null', () => {
    const p = { x: 0, z: 0 };
    pushOutOfColliders(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35, 5);
  });
});

describe('Quader (Wände)', () => {
  const wall = { x: 0, z: 0, hw: 2, hd: 1 };

  it('schiebt an der nächsten Seite hinaus', () => {
    const p = { x: 0.5, z: 0.8 };
    expect(pushOutOfColliders(p, 0.35, [wall])).toBe(true);
    expect(p).toEqual({ x: 0.5, z: 1.35 });
  });

  it('hält den Körperradius zur Wand ein', () => {
    const p = { x: -2.1, z: 0 };
    pushOutOfColliders(p, 0.35, [wall]);
    expect(p.x).toBeCloseTo(-2.35);
  });

  it('lässt freie Punkte in Ruhe', () => {
    const p = { x: 0, z: 2 };
    expect(pushOutOfColliders(p, 0.35, [wall])).toBe(false);
  });

  it('verstellt die Sicht nur, wenn die Wand dazwischen liegt', () => {
    expect(lineBlocked({ x: 0, z: -3 }, { x: 0, z: 3 }, [wall])).toBe(true);
    expect(lineBlocked({ x: 3, z: -3 }, { x: 3, z: 3 }, [wall])).toBe(false);
    expect(lineBlocked({ x: 0, z: -3 }, { x: 0, z: -1.5 }, [wall])).toBe(false);
  });
});

describe('gedrehte Quader', () => {
  // Um 90 Grad gedreht: die lange Seite (hw) läuft entlang z.
  const box = { x: 10, z: 5, hw: 3, hd: 1, yaw: Math.PI / 2 };

  it('erkennt Punkte im gedrehten Umriss', () => {
    expect(insideCollider(box, 10, 7.5)).toBe(true);
    expect(insideCollider(box, 12.5, 5)).toBe(false);
  });

  it('schiebt zur nächsten Seite hinaus', () => {
    const p = { x: 10.8, z: 5 };
    expect(pushOutOfColliders(p, 0.5, [box])).toBe(true);
    expect(p.x).toBeCloseTo(11.5, 5);
    expect(p.z).toBeCloseTo(5, 5);
  });

  it('dreht in dieselbe Richtung wie Three.js', () => {
    // rotation.y = 45 Grad legt die lokale x-Achse nach (+x, -z).
    const tilted = { x: 0, z: 0, hw: 3, hd: 0.5, yaw: Math.PI / 4 };
    expect(insideCollider(tilted, 1.5, -1.5)).toBe(true);
    expect(insideCollider(tilted, 1.5, 1.5)).toBe(false);
  });

  it('verstellt die Sichtlinie', () => {
    expect(lineBlocked({ x: 5, z: 7 }, { x: 15, z: 7 }, [box])).toBe(true);
    expect(lineBlocked({ x: 5, z: 9 }, { x: 15, z: 9 }, [box])).toBe(false);
  });
});
