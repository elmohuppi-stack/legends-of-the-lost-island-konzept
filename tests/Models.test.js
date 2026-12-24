import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import items from '../src/data/items.json';
import enemies from '../src/data/enemies.json';
import world from '../src/data/world.json';

const character = (name) => existsSync(`public/models/characters/${name}.glb`);
const prop = (name) => existsSync(`public/models/props/${name}.gltf`);

describe('Modelle in den Daten', () => {
  it('jeder Dorfbewohner hat vorhandene Figurenteile', () => {
    for (const { id, figure } of world.npcs) {
      expect(character(figure.model), id).toBe(true);
      if (figure.head) expect(character(figure.head), id).toBe(true);
    }
  });

  it('jeder Gegner hat Figur und Waffe', () => {
    for (const [id, e] of Object.entries(enemies)) {
      expect(character(e.figure.model), id).toBe(true);
      expect(prop(e.weapon), id).toBe(true);
      if (e.shield) expect(prop(e.shield), id).toBe(true);
    }
  });

  it('sichtbare Ausrüstung verweist auf ein Modell', () => {
    for (const [id, item] of Object.entries(items)) {
      if (['armor', 'helm', 'cape'].includes(item.slot)) {
        expect(character(item.model), id).toBe(true);
      }
      if (item.slot === 'shield') expect(prop(item.model), id).toBe(true);
    }
  });
});
