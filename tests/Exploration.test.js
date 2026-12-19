import { describe, it, expect } from 'vitest';
import { Exploration } from '../src/gameplay/Exploration.js';
import { GameState } from '../src/gameplay/GameState.js';
import items from '../src/data/items.json';
import quests from '../src/data/quests.json';

const fresh = () => new Exploration({ half: 120, cell: 4 });

describe('Exploration', () => {
  it('ist am Anfang unentdeckt', () => {
    const e = fresh();
    expect(e.isKnown(0, 0)).toBe(false);
    expect(e.toJSON()).toEqual([]);
  });

  it('deckt die Umgebung auf und lässt die Ferne im Nebel', () => {
    const e = fresh();
    const added = e.reveal(0, 0, 12);
    expect(added).toBeGreaterThan(0);
    expect(e.isKnown(0, 0)).toBe(true);
    expect(e.isKnown(10, 0)).toBe(true);
    expect(e.isKnown(60, 0)).toBe(false);
  });

  it('zählt neu entdeckte Zellen nur einmal', () => {
    const e = fresh();
    const first = e.reveal(5, 5, 12);
    expect(e.reveal(5, 5, 12)).toBe(0);
    expect(first).toBeGreaterThan(0);
  });

  it('ignoriert Positionen außerhalb der Insel', () => {
    const e = fresh();
    expect(e.indexAt(500, 500)).toBe(-1);
    expect(e.reveal(500, 500, 12)).toBe(0);
  });

  it('speichert und lädt den Stand unverändert', () => {
    const e = fresh();
    e.reveal(-40, 30, 12);
    const saved = JSON.parse(JSON.stringify(e.toJSON()));
    const loaded = fresh();
    loaded.restore(saved);
    expect(loaded.toJSON()).toEqual(e.toJSON());
    expect(loaded.isKnown(-40, 30)).toBe(true);
  });

  it('übergeht defekte Einträge beim Laden', () => {
    const e = fresh();
    e.restore([-1, 3.5, 999999, 'x', 7]);
    expect(e.toJSON()).toEqual([7]);
  });

  it('gehört zum Spielstand des Zustands', () => {
    const state = new GameState({ items, quests });
    state.exploration.reveal(20, -15, 12);
    const data = JSON.parse(JSON.stringify(state.toJSON()));
    const loaded = new GameState({ items, quests });
    loaded.restore(data);
    expect(loaded.exploration.isKnown(20, -15)).toBe(true);
  });
});
