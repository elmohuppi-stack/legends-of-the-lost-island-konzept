import { describe, expect, it } from 'vitest';
import { dodgeKind, MOVES } from '../src/combat/Moves.js';

describe('dodgeKind', () => {
  // Blick nach +z, rechts liegt dann -x.
  const facing = { x: 0, z: 1 };

  it('richtet sich nach der Eingabe relativ zum Gegner', () => {
    expect(dodgeKind({ x: 0, z: 1 }, facing)).toBe('forward');
    expect(dodgeKind({ x: 0, z: -1 }, facing)).toBe('back');
    expect(dodgeKind({ x: -1, z: 0 }, facing)).toBe('right');
    expect(dodgeKind({ x: 1, z: 0 }, facing)).toBe('left');
  });

  it('geht ohne Eingabe zurück', () => {
    expect(dodgeKind({ x: 0, z: 0 }, facing)).toBe('back');
  });
});

describe('MOVES', () => {
  it('trifft innerhalb der eigenen Dauer', () => {
    for (const move of Object.values(MOVES)) {
      expect(move.hit[0]).toBeLessThan(move.hit[1]);
      expect(move.hit[1]).toBeLessThan(move.duration);
    }
  });
});
