import { describe, it, expect } from 'vitest';
import { pickTarget, aimVelocity, MELEE_FOCUS_RANGE } from '../src/combat/AutoAim.js';

const enemy = (x, z, alive = true) => ({ x, z, alive });
const from = { x: 0, z: 0 };
const look = { x: 0, z: -1 };

describe('pickTarget', () => {
  it('erfasst auch einen Gegner im Rücken', () => {
    const behind = enemy(0, 1.5);
    expect(pickTarget({ from, look, enemies: [behind] })).toBe(behind);
  });

  it('bevorzugt bei gleichem Abstand den in Blickrichtung', () => {
    const ahead = enemy(0, -2);
    expect(pickTarget({ from, look, enemies: [enemy(0, 2), ahead] })).toBe(ahead);
  });

  it('bleibt beim bisherigen Ziel, solange ein anderer kaum näher ist', () => {
    const current = enemy(2, 0);
    const other = enemy(-1.8, 0);
    expect(pickTarget({ from, look, enemies: [current, other], current })).toBe(current);
    const close = enemy(-0.8, 0);
    expect(pickTarget({ from, look, enemies: [current, close], current })).toBe(close);
  });

  it('übergeht Tote, Ferne und Gegner hinter Wänden', () => {
    const wall = { x: 0, z: -1, hw: 2, hd: 0.2 };
    const enemies = [enemy(1, 0, false), enemy(MELEE_FOCUS_RANGE + 1, 0), enemy(0, -2)];
    expect(pickTarget({ from, look, enemies, colliders: [wall] })).toBeNull();
  });

  it('erfasst mit dem Bogen nur, was in Blickrichtung steht', () => {
    const far = enemy(1, -20);
    expect(pickTarget({ from, look, enemies: [far], ranged: true })).toBe(far);
    expect(pickTarget({ from, look, enemies: [enemy(0, 5)], ranged: true })).toBeNull();
  });
});

describe('aimVelocity', () => {
  it('trifft das Ziel trotz Schwerkraft', () => {
    const start = { x: 0, y: 1.3, z: 0 };
    const goal = { x: 12, y: 3, z: -9 };
    const v = aimVelocity(start, goal, 20, 9);
    const p = { ...start };
    const dt = 1 / 600;
    for (let i = 0; i < Math.round(15 / 20 / dt); i++) {
      v.y -= 9 * dt;
      p.x += v.x * dt;
      p.y += v.y * dt;
      p.z += v.z * dt;
    }
    expect(p.x).toBeCloseTo(goal.x, 1);
    expect(p.y).toBeCloseTo(goal.y, 1);
    expect(p.z).toBeCloseTo(goal.z, 1);
  });
});
