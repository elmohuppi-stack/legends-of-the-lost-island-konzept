import { describe, it, expect } from 'vitest';
import { isInArc, pushOutOfCircles } from '../src/combat/Geometry.js';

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

describe('pushOutOfCircles', () => {
  it('lässt Punkte außerhalb unverändert', () => {
    const p = { x: 5, z: 5 };
    const moved = pushOutOfCircles(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(moved).toBe(false);
    expect(p).toEqual({ x: 5, z: 5 });
  });

  it('schiebt Punkte aus einem Kreis heraus', () => {
    const p = { x: 0.5, z: 0 };
    pushOutOfCircles(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35, 5);
    expect(p.z).toBeCloseTo(0, 5);
  });

  it('behandelt den Mittelpunkt ohne Division durch null', () => {
    const p = { x: 0, z: 0 };
    pushOutOfCircles(p, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35, 5);
  });
});
