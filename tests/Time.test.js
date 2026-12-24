import { describe, it, expect } from 'vitest';
import { FixedTimestep, FIXED_STEP, MAX_FRAME_TIME } from '../src/engine/Time.js';

describe('FixedTimestep', () => {
  it('führt bei 60 FPS genau einen Schritt pro Frame aus', () => {
    const t = new FixedTimestep(FIXED_STEP);
    expect(t.consume(1 / 60)).toBe(1);
  });

  it('sammelt kurze Frames, bis ein ganzer Schritt erreicht ist', () => {
    const t = new FixedTimestep(FIXED_STEP);
    expect(t.consume(1 / 120)).toBe(0);
    expect(t.consume(1 / 120)).toBe(1);
  });

  it('begrenzt sehr lange Frames, damit keine Schritt-Lawine entsteht', () => {
    const t = new FixedTimestep(FIXED_STEP);
    const steps = t.consume(10);
    expect(steps).toBe(Math.floor(MAX_FRAME_TIME / FIXED_STEP));
  });

  it('macht bei schwankenden Bildzeiten um 60 Hz keine Leer- und Doppelschritte', () => {
    const t = new FixedTimestep(FIXED_STEP);
    const steps = Array.from({ length: 600 }, (_, i) =>
      t.consume(1 / 60 + (i % 3 === 0 ? 0.0004 : -0.0002)),
    );
    expect(new Set(steps)).toEqual(new Set([1]));
  });

  it('ignoriert negative Zeit', () => {
    const t = new FixedTimestep(FIXED_STEP);
    expect(t.consume(-1)).toBe(0);
  });
});
