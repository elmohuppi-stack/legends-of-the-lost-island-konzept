import { describe, it, expect } from 'vitest';
import { Stats } from '../src/characters/Stats.js';

const make = () => new Stats({ maxHp: 100, maxStamina: 50, staminaRegen: 10 });

describe('Stats', () => {
  it('startet mit vollen Werten', () => {
    const s = make();
    expect(s.hp).toBe(100);
    expect(s.stamina).toBe(50);
    expect(s.isDead).toBe(false);
  });

  it('zieht Schaden ab und meldet den tatsächlichen Betrag', () => {
    const s = make();
    expect(s.damage(30)).toBe(30);
    expect(s.hp).toBe(70);
    expect(s.damage(500)).toBe(70);
    expect(s.hp).toBe(0);
    expect(s.isDead).toBe(true);
  });

  it('verbraucht Ausdauer nur, wenn genug vorhanden ist', () => {
    const s = make();
    expect(s.spendStamina(40)).toBe(true);
    expect(s.stamina).toBe(10);
    expect(s.spendStamina(20)).toBe(false);
    expect(s.stamina).toBe(10);
  });

  it('regeneriert Ausdauer erst nach einer kurzen Pause', () => {
    const s = make();
    s.spendStamina(40);
    s.update(0.5);
    expect(s.stamina).toBe(10);
    s.update(1);
    expect(s.stamina).toBeGreaterThan(10);
  });

  it('regeneriert nie über das Maximum', () => {
    const s = make();
    s.update(100);
    expect(s.stamina).toBe(50);
  });

  it('heilt bis höchstens zum Maximum', () => {
    const s = make();
    s.damage(10);
    s.heal(50);
    expect(s.hp).toBe(100);
  });

  it('reset stellt alles her', () => {
    const s = make();
    s.damage(100);
    s.spendStamina(50);
    s.reset();
    expect(s.hp).toBe(100);
    expect(s.stamina).toBe(50);
  });
});
