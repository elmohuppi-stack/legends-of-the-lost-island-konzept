import { describe, it, expect } from 'vitest';
import items from '../src/data/items.json';
import quests from '../src/data/quests.json';
import { GameState } from '../src/gameplay/GameState.js';
import { buildSave, applySave, latestSave, SAVE_FORMAT } from '../src/save/Save.js';
import { cycleLook, resolveColors, PALETTES } from '../src/gameplay/Appearance.js';

const freshState = () => new GameState({ items, quests });

describe('Speicherstand', () => {
  it('stellt Inventar, Gold, Flags, Quests und Fertigkeiten wieder her', () => {
    const state = freshState();
    state.inventory.add('eisenschwert', 1);
    state.inventory.equip('eisenschwert');
    state.inventory.add('pfeil', 12);
    state.inventory.gold = 140;
    state.skills.addXp('oneHanded', 300);
    state.world.set('chest:chest_village', true);
    state.quests.start('goblin_threat');
    state.appearance = cycleLook(state.appearance, 'tunic', 1);

    const player = { x: -20, z: 3, yaw: 1.2, stats: { hp: 55 } };
    const data = JSON.parse(JSON.stringify(buildSave(state, player, 1000)));

    const loaded = freshState();
    const pos = applySave(data, loaded);

    expect(loaded.inventory.equipped.melee).toBe('eisenschwert');
    expect(loaded.inventory.count('pfeil')).toBe(12);
    expect(loaded.inventory.gold).toBe(140);
    expect(loaded.skills.level('oneHanded')).toBe(state.skills.level('oneHanded'));
    expect(loaded.world.get('chest:chest_village')).toBe(true);
    expect(loaded.quests.stageOf('goblin_threat')).toBe('start');
    expect(loaded.appearance.tunic).toBe(1);
    expect(pos).toEqual({ x: -20, z: 3, yaw: 1.2, hp: 55 });
  });

  it('lehnt unbekanntes Format ab', () => {
    expect(() => applySave({ format: SAVE_FORMAT + 1 }, freshState())).toThrow();
    expect(() => applySave(null, freshState())).toThrow();
  });
});

describe('Aussehen', () => {
  it('wechselt mit Umlauf in beide Richtungen', () => {
    const last = PALETTES.skin.length - 1;
    expect(cycleLook({ skin: last }, 'skin', 1).skin).toBe(0);
    expect(cycleLook({ skin: 0 }, 'skin', -1).skin).toBe(last);
  });

  it('liefert Farben aus den Paletten', () => {
    const colors = resolveColors({ skin: 1, hair: 0, tunic: 2, pants: 3 });
    expect(colors.skin).toBe(PALETTES.skin[1]);
    expect(colors.tunic).toBe(PALETTES.tunic[2]);
    expect(colors.pants).toBe(PALETTES.pants[3]);
  });
});

describe('latestSave', () => {
  it('wählt den jüngsten Stand', () => {
    const saves = [
      { id: 'slot-1', savedAt: 100 },
      { id: 'auto', savedAt: 300 },
      { id: 'slot-2', savedAt: 200 },
    ];
    expect(latestSave(saves)).toEqual({ id: 'auto', savedAt: 300 });
  });

  it('ist ohne Stände leer', () => {
    expect(latestSave([])).toBeNull();
  });
});
