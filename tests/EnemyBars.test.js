import { describe, expect, it } from 'vitest';
import { showsBar } from '../src/ui/EnemyBars.js';

const player = { x: 0, z: 0 };
const enemy = (extra) => ({ x: 3, z: 0, alive: true, hpRatio: 1, state: 'idle', ...extra });

describe('showsBar', () => {
  it('zeigt das Ziel, Verletzte und Kämpfende', () => {
    const target = enemy();
    expect(showsBar(target, player, target)).toBe(true);
    expect(showsBar(enemy({ hpRatio: 0.5 }), player, null)).toBe(true);
    expect(showsBar(enemy({ state: 'chase' }), player, null)).toBe(true);
  });

  it('blendet Unbeteiligte, Besiegte und Ferne aus', () => {
    expect(showsBar(enemy(), player, null)).toBe(false);
    expect(showsBar(enemy({ alive: false, hpRatio: 0 }), player, null)).toBe(false);
    expect(showsBar(enemy({ x: 40, hpRatio: 0.5 }), player, null)).toBe(false);
  });
});
