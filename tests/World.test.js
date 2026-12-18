import { describe, it, expect } from 'vitest';
import { heightAt, FLAT_RADIUS } from '../src/world/Terrain.js';
import { seededRandom } from '../src/world/Props.js';

describe('heightAt', () => {
  it('ist am Startpunkt völlig eben', () => {
    expect(heightAt(0, 0)).toBe(0);
    expect(heightAt(FLAT_RADIUS * 0.5, 0)).toBe(0);
  });

  it('ist deterministisch', () => {
    expect(heightAt(20, -15)).toBe(heightAt(20, -15));
  });

  it('erzeugt in der Ferne echtes Gelände', () => {
    const values = [];
    for (let x = -40; x <= 40; x += 5) values.push(heightAt(x, 30));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(1);
  });
});

describe('seededRandom', () => {
  it('liefert bei gleichem Seed dieselbe Folge', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });

  it('liefert Werte in [0, 1)', () => {
    const r = seededRandom(7);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
