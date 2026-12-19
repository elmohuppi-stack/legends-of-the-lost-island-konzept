import { describe, it, expect } from 'vitest';
import { heightAt, isWaterAt, REGIONS, WATER_LEVEL } from '../src/world/Terrain.js';
import world from '../src/data/world.json';

describe('Küste und Wasser', () => {
  it('ist am Start trocken', () => {
    expect(isWaterAt(0, 0)).toBe(false);
    expect(heightAt(0, 0)).toBe(0);
  });

  it('ist am Inselrand unter Wasser', () => {
    expect(isWaterAt(110, 0)).toBe(true);
    expect(isWaterAt(0, 110)).toBe(true);
    expect(heightAt(110, 0)).toBeLessThan(WATER_LEVEL);
  });

  it('hat im Inland kein Wasser, auch nicht in Senken', () => {
    for (let x = -70; x <= 70; x += 5) {
      for (let z = -70; z <= 70; z += 5) {
        if (Math.hypot(x, z) < 70) expect(isWaterAt(x, z)).toBe(false);
      }
    }
  });

  it('hat einen Rand, der zum Meer hin abfällt', () => {
    expect(heightAt(60, 0)).toBeGreaterThan(heightAt(90, 0));
  });
});

describe('Platzierungen liegen auf dem Land', () => {
  const points = [
    ...world.npcs,
    ...world.pickups,
    ...world.chests,
    ...world.enemies,
    { x: world.camp.x, z: world.camp.z },
    { x: world.village.x, z: world.village.z },
  ];

  it.each(points.map((p) => [p.id ?? `${p.x},${p.z}`, p]))('%s ist kein Wasser', (_, p) => {
    expect(isWaterAt(p.x, p.z)).toBe(false);
  });

  it.each(REGIONS.map((r) => [r.id, r]))('Region %s hat Land im Kern', (_, r) => {
    expect(isWaterAt(r.x, r.z)).toBe(false);
  });
});
