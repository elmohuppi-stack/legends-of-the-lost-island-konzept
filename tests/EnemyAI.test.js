import { describe, it, expect } from 'vitest';
import { decideNext, ALERT_TIME, FLEE_TIME } from '../src/combat/EnemyAI.js';
import { perceives } from '../src/combat/Perception.js';
import { AttackTokens } from '../src/combat/AttackTokens.js';

const base = (over = {}) => ({
  dist: 20,
  homeDist: 0,
  alive: true,
  playerDead: false,
  aware: false,
  attackReady: true,
  hasToken: true,
  stateTime: 0,
  staggered: false,
  hpRatio: 1,
  canFlee: false,
  attackRange: 1.7,
  attackDuration: 1,
  sightRange: 9,
  ...over,
});

describe('decideNext (Gegner-Zustandsautomat)', () => {
  it('bleibt ruhig ohne Wahrnehmung', () => {
    expect(decideNext('idle', base())).toBe('idle');
  });

  it('wird aufmerksam, sobald der Spieler wahrgenommen wird', () => {
    expect(decideNext('idle', base({ aware: true, dist: 5 }))).toBe('alert');
  });

  it('verfolgt nach der Aufmerksamkeitsphase', () => {
    expect(decideNext('alert', base({ aware: true, stateTime: ALERT_TIME }))).toBe('chase');
    expect(decideNext('alert', base({ aware: true, stateTime: 0 }))).toBe('alert');
  });

  it('greift an, wenn in Reichweite, bereit und mit Token', () => {
    expect(decideNext('chase', base({ aware: true, dist: 1 }))).toBe('attack');
  });

  it('wartet ohne Token', () => {
    expect(decideNext('chase', base({ aware: true, dist: 1, hasToken: false }))).toBe('chase');
  });

  it('flieht bei wenig Leben, wenn die Art fliehen kann', () => {
    expect(decideNext('chase', base({ aware: true, dist: 5, canFlee: true, hpRatio: 0.2 }))).toBe(
      'flee',
    );
    expect(decideNext('chase', base({ aware: true, dist: 5, canFlee: false, hpRatio: 0.2 }))).toBe(
      'chase',
    );
  });

  it('flieht eine feste Zeit, dann zurück zum Platz', () => {
    expect(decideNext('flee', base({ stateTime: FLEE_TIME - 1 }))).toBe('flee');
    expect(decideNext('flee', base({ stateTime: FLEE_TIME }))).toBe('return');
  });

  it('wechselt bei Treffer in den Taumel-Zustand, nicht im Angriff', () => {
    expect(decideNext('chase', base({ staggered: true }))).toBe('hurt');
    expect(decideNext('attack', base({ staggered: true, stateTime: 0.2 }))).toBe('attack');
  });

  it('beendet den Angriff nach seiner Dauer', () => {
    expect(decideNext('attack', base({ aware: true, attackDuration: 1, stateTime: 0.9 }))).toBe(
      'attack',
    );
    expect(decideNext('attack', base({ aware: true, attackDuration: 1, stateTime: 1 }))).toBe(
      'chase',
    );
  });

  it('geht nach dem Tod des Spielers zurück und bleibt im Zustand', () => {
    expect(decideNext('chase', base({ aware: true, dist: 3, playerDead: true }))).toBe('return');
    expect(decideNext('chase', base({ alive: false }))).toBe('dead');
    expect(decideNext('dead', base({ alive: true }))).toBe('dead');
  });

  it('kehrt zurück und wird wieder ruhig, oder erneut aufmerksam', () => {
    expect(decideNext('return', base({ homeDist: 5 }))).toBe('return');
    expect(decideNext('return', base({ homeDist: 0.2 }))).toBe('idle');
    expect(decideNext('return', base({ aware: true, homeDist: 5 }))).toBe('alert');
  });
});

describe('perceives (Sicht und Gehör)', () => {
  const goblin = { sight: 9, hearing: 6 };
  it('sieht in Sichtweite', () => {
    expect(perceives(goblin, 8, { sneaking: false, noisy: false })).toBe(true);
    expect(perceives(goblin, 10, { sneaking: false, noisy: false })).toBe(false);
  });

  it('hört Lärm in Hörweite, auch ohne Sicht', () => {
    const shy = { sight: 3, hearing: 6 };
    expect(perceives(shy, 5, { sneaking: false, noisy: true })).toBe(true);
    expect(perceives(shy, 7, { sneaking: false, noisy: true })).toBe(false);
    expect(perceives(shy, 5, { sneaking: false, noisy: false })).toBe(false);
  });

  it('Schleichen verringert die Sichtweite', () => {
    expect(perceives(goblin, 8, { sneaking: true, noisy: false }, 0.5)).toBe(false);
    expect(perceives(goblin, 3, { sneaking: true, noisy: false }, 0.5)).toBe(true);
  });
});

describe('AttackTokens', () => {
  it('lässt höchstens zwei Gegner gleichzeitig angreifen', () => {
    const t = new AttackTokens(2);
    expect(t.request('a')).toBe(true);
    expect(t.request('b')).toBe(true);
    expect(t.request('c')).toBe(false);
    t.release('a');
    expect(t.request('c')).toBe(true);
  });

  it('gibt einem bereits berechtigten Gegner den Token erneut', () => {
    const t = new AttackTokens(1);
    expect(t.request('a')).toBe(true);
    expect(t.request('a')).toBe(true);
  });
});
