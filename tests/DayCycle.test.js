import { describe, it, expect } from 'vitest';
import { DayCycle, lightingAt } from '../src/world/DayCycle.js';

describe('lightingAt', () => {
  it('hat mittags mehr Sonne als nachts', () => {
    expect(lightingAt(12).sun).toBeGreaterThan(lightingAt(1).sun);
    expect(lightingAt(1).sun).toBe(0);
  });

  it('ist um Mitternacht und Mittag stetig (0 und 24 Uhr gleich)', () => {
    expect(lightingAt(0).sun).toBe(lightingAt(24).sun);
    expect(lightingAt(0).sky.getHex()).toBe(lightingAt(24).sky.getHex());
  });

  it('bewegt die Sonne vom Aufgang (+x) über den Mittag (x = 0) zum Untergang (-x)', () => {
    expect(lightingAt(6).sunPosition.x).toBeCloseTo(40, 5);
    expect(lightingAt(12).sunPosition.x).toBeCloseTo(0, 5);
    expect(lightingAt(18).sunPosition.x).toBeCloseTo(-40, 5);
    expect(lightingAt(12).sunPosition.y).toBeGreaterThan(lightingAt(7).sunPosition.y);
  });

  it('bleibt bei Stunden außerhalb von 0–24 gültig', () => {
    expect(lightingAt(-1).sun).toBe(lightingAt(23).sun);
    expect(lightingAt(25).sun).toBe(lightingAt(1).sun);
  });
});

describe('DayCycle', () => {
  it('startet um 8 Uhr am ersten Tag', () => {
    const c = new DayCycle({ dayLength: 900, startHour: 8 });
    expect(c.hour).toBeCloseTo(8, 5);
    expect(c.day).toBe(1);
    expect(c.clockText()).toBe('Tag 1 · 08:00');
  });

  it('zählt nach einem vollen Tag den Tag hoch und springt auf 0 Uhr', () => {
    const c = new DayCycle({ dayLength: 900, startHour: 8 });
    c.advance(900 - 8 * (900 / 24));
    expect(c.day).toBe(2);
    expect(c.hour).toBeCloseTo(0, 5);
  });

  it('zeigt Minuten mit zwei Stellen', () => {
    const c = new DayCycle({ dayLength: 2400, startHour: 0 });
    c.advance(2400 / 24 / 2 + (2400 / 24 / 60) * 5); // 0:30 + 5 Minuten
    expect(c.clockText()).toBe('Tag 1 · 00:35');
  });
});
