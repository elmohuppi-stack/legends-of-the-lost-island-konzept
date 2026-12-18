import { describe, it, expect } from 'vitest';
import {
  decideNext,
  SIGHT_RANGE,
  GIVE_UP_RANGE,
  ATTACK_RANGE,
  ALERT_TIME,
  ATTACK_DURATION,
} from '../src/combat/GoblinAI.js';

/** Kontext-Helfer mit sinnvollen Standardwerten. */
const ctx = (over = {}) => ({
  dist: 20,
  homeDist: 0,
  alive: true,
  playerDead: false,
  attackReady: true,
  stateTime: 0,
  staggered: false,
  ...over,
});

describe('decideNext (Goblin-Zustandsautomat)', () => {
  it('bleibt idle, solange der Spieler außer Sichtweite ist', () => {
    expect(decideNext('idle', ctx({ dist: SIGHT_RANGE + 1 }))).toBe('idle');
  });

  it('wird aufmerksam, wenn der Spieler in Sichtweite kommt', () => {
    expect(decideNext('idle', ctx({ dist: SIGHT_RANGE - 1 }))).toBe('alert');
  });

  it('verfolgt nach der Aufmerksamkeitsphase', () => {
    expect(decideNext('alert', ctx({ dist: 5, stateTime: ALERT_TIME }))).toBe('chase');
    expect(decideNext('alert', ctx({ dist: 5, stateTime: 0 }))).toBe('alert');
  });

  it('greift an, wenn der Spieler in Reichweite und der Angriff bereit ist', () => {
    expect(decideNext('chase', ctx({ dist: ATTACK_RANGE - 0.2 }))).toBe('attack');
  });

  it('greift nicht an, solange die Abklingzeit läuft', () => {
    expect(decideNext('chase', ctx({ dist: 1, attackReady: false }))).toBe('chase');
  });

  it('gibt die Verfolgung auf, wenn der Spieler zu weit weg ist', () => {
    expect(decideNext('chase', ctx({ dist: GIVE_UP_RANGE + 1 }))).toBe('return');
  });

  it('beendet den Angriff nach seiner Dauer', () => {
    expect(decideNext('attack', ctx({ dist: 1, stateTime: ATTACK_DURATION - 0.1 }))).toBe('attack');
    expect(decideNext('attack', ctx({ dist: 1, stateTime: ATTACK_DURATION }))).toBe('chase');
  });

  it('wechselt bei einem Treffer in Taumel-Zustand', () => {
    expect(decideNext('chase', ctx({ dist: 4, staggered: true }))).toBe('hurt');
  });

  it('unterbricht einen Angriff nicht durch Treffer', () => {
    expect(decideNext('attack', ctx({ dist: 1, staggered: true, stateTime: 0.2 }))).toBe('attack');
  });

  it('geht nach dem Tod des Spielers zurück zum Lager', () => {
    expect(decideNext('chase', ctx({ dist: 3, playerDead: true }))).toBe('return');
  });

  it('bleibt tot, wenn er tot ist', () => {
    expect(decideNext('chase', ctx({ alive: false }))).toBe('dead');
    expect(decideNext('dead', ctx({ alive: true }))).toBe('dead');
  });

  it('kehrt zu seinem Platz zurück und wird wieder ruhig', () => {
    expect(decideNext('return', ctx({ homeDist: 5 }))).toBe('return');
    expect(decideNext('return', ctx({ homeDist: 0.2 }))).toBe('idle');
  });
});
