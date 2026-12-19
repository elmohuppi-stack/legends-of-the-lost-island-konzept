import { describe, it, expect } from 'vitest';
import { buildSave, savedTime, SAVE_FORMAT } from '../src/save/Save.js';
import { DayCycle } from '../src/world/DayCycle.js';

const fakeState = { toJSON: () => ({ version: 1 }) };
const fakePlayer = { x: 1, z: 2, yaw: 0, stats: { hp: 10 } };

describe('Spielzeit im Spielstand', () => {
  it('speichert die Spielzeit, wenn sie übergeben wird', () => {
    const data = JSON.parse(JSON.stringify(buildSave(fakeState, fakePlayer, 1000, 1234.5)));
    expect(data.format).toBe(SAVE_FORMAT);
    expect(savedTime(data)).toBe(1234.5);
  });

  it('lässt die Spielzeit weg, wenn keine übergeben wird', () => {
    const data = buildSave(fakeState, fakePlayer, 1000);
    expect('time' in data).toBe(false);
    expect(savedTime(data)).toBeNull();
  });

  it('liest ältere Stände ohne Spielzeit als null', () => {
    expect(savedTime({ format: SAVE_FORMAT, state: {} })).toBeNull();
    expect(savedTime(null)).toBeNull();
  });

  it('stellt die Uhrzeit nach dem Laden wieder her', () => {
    const before = new DayCycle({ dayLength: 900, startHour: 8 });
    before.advance(200);
    const data = JSON.parse(JSON.stringify(buildSave(fakeState, fakePlayer, 1, before.elapsed)));

    const after = new DayCycle({ dayLength: 900, startHour: 8 });
    after.restore(savedTime(data));
    expect(after.clockText()).toBe(before.clockText());
  });
});
