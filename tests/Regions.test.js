import { describe, it, expect } from 'vitest';
import { heightAt, regionAt, REGIONS } from '../src/world/Terrain.js';

describe('regionAt', () => {
  it('liefert im Startbereich keine Sonderregion', () => {
    expect(regionAt(0, 0)).toBeNull();
  });

  it('erkennt die Mitte jeder Region', () => {
    for (const r of REGIONS) {
      expect(regionAt(r.x, r.z)?.id).toBe(r.id);
    }
  });
});

describe('Gebirge', () => {
  it('ist im Nordgebirge deutlich höher als am Start', () => {
    const north = REGIONS.find((r) => r.id === 'nordgebirge');
    expect(heightAt(north.x, north.z)).toBeGreaterThan(15);
  });

  it('bleibt am Start weiterhin eben', () => {
    expect(heightAt(0, 0)).toBe(0);
  });
});
