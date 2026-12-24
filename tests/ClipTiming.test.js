import { describe, it, expect } from 'vitest';
import { clipTime, gaitFor } from '../src/characters/ClipTiming.js';

describe('clipTime', () => {
  const timing = { duration: 0.45, hit: 0.22, impact: 0.42, length: 1 };

  it('erreicht den Trefferpunkt des Clips genau beim Treffer im Spiel', () => {
    expect(clipTime(0.22, timing)).toBeCloseTo(0.42);
  });

  it('läuft vom Anfang bis zum Ende und bleibt dort stehen', () => {
    expect(clipTime(0, timing)).toBe(0);
    expect(clipTime(0.45, timing)).toBe(1);
    expect(clipTime(2, timing)).toBe(1);
  });

  it('läuft nie rückwärts', () => {
    let last = 0;
    for (let t = 0; t <= 0.5; t += 0.01) {
      const now = clipTime(t, timing);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });
});

describe('gaitFor', () => {
  it('steht, geht und rennt je nach Geschwindigkeit', () => {
    expect(gaitFor(0)).toBe('idle');
    expect(gaitFor(0.8)).toBe('walk');
    expect(gaitFor(3)).toBe('run');
  });

  it('lässt große Figuren bei gleichem Tempo gehen, wo kleine schon rennen', () => {
    expect(gaitFor(1.6, 1.5)).toBe('walk');
    expect(gaitFor(1.6, 0.85)).toBe('run');
  });
});
