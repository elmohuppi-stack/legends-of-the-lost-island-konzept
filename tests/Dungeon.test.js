import { describe, it, expect } from 'vitest';
import { parseDungeon, CELL } from '../src/dungeons/DungeonLayout.js';
import {
  trapState,
  onTrap,
  pullLever,
  gateOpen,
  unlockDoor,
  takeKey,
} from '../src/dungeons/DungeonRules.js';
import { GameState } from '../src/gameplay/GameState.js';
import { buildSave, applySave } from '../src/save/Save.js';
import { isWaterAt } from '../src/world/Terrain.js';
import dungeons from '../src/data/dungeons.json';
import enemies from '../src/data/enemies.json';
import items from '../src/data/items.json';
import loot from '../src/data/loot.json';
import quests from '../src/data/quests.json';

const defs = dungeons.dungeons;
const newState = () => new GameState({ items, quests });

/**
 * Spielt einen Dungeon als Flutfüllung durch: erreichbare Zellen sammeln Schlüssel und Hebel ein,
 * Türen und Tore öffnen sich danach, bis sich nichts mehr ändert.
 */
function explore(layout) {
  const state = newState();
  const open = new Set();
  const used = new Set();
  const key = (c) => `${c.col},${c.row}`;
  for (;;) {
    const blocked = new Set(
      [...layout.doors, ...layout.gates]
        .filter((b) => !open.has(b.id))
        .flatMap((b) => b.cells.map(key)),
    );
    const seen = new Set([key(layout.start)]);
    const todo = [layout.start];
    while (todo.length) {
      const { col, row } = todo.pop();
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const next = { col: col + dc, row: row + dr };
        if (layout.map[next.row][next.col] === '#' || blocked.has(key(next))) continue;
        if (seen.has(key(next))) continue;
        seen.add(key(next));
        todo.push(next);
      }
    }
    let changed = false;
    for (const k of layout.keys) {
      if (used.has(k.id) || !seen.has(key(k))) continue;
      used.add(k.id);
      takeKey(k, state);
      changed = true;
    }
    for (const lever of layout.levers) {
      if (used.has(lever.id) || !seen.has(key(lever))) continue;
      used.add(lever.id);
      for (const g of pullLever(layout, lever, state.world).opened) open.add(layout.gates[g].id);
      changed = true;
    }
    for (const door of layout.doors) {
      const touched = door.cells.some((c) =>
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dc, dr]) => seen.has(key({ col: c.col + dc, row: c.row + dr }))),
      );
      if (open.has(door.id) || !touched) continue;
      if (!unlockDoor(door, layout.keys[0]?.item, state)) continue;
      open.add(door.id);
      changed = true;
    }
    if (!changed) return { seen, open, key };
  }
}

describe('Dungeons', () => {
  it('gibt es drei mit eindeutigen IDs', () => {
    expect(defs.map((d) => d.id)).toEqual(['hoehle', 'gruft', 'turm']);
  });

  describe.each(defs.map((d) => [d.id, d]))('%s', (_, def) => {
    const layout = parseDungeon(def);

    it('hat Fallen, Schlüssel, Tür, Hebel, Tor, Truhe und Mini-Boss', () => {
      for (const list of ['traps', 'keys', 'doors', 'levers', 'gates', 'chests']) {
        expect(layout[list].length, list).toBeGreaterThan(0);
      }
      expect(layout.enemies.some((e) => e.id === layout.bossId)).toBe(true);
    });

    it('lässt sich vollständig durchspielen', () => {
      const { seen, open, key } = explore(layout);
      expect(open.size).toBe(layout.doors.length + layout.gates.length);
      expect(seen.has(key(layout.bossCell))).toBe(true);
      for (const chest of layout.chests) expect(seen.has(key(chest)), chest.id).toBe(true);
    });

    it('sperrt den Weg zum Boss am Anfang ab', () => {
      const closed = { ...layout, keys: [], levers: [] };
      const { seen, key } = explore(closed);
      expect(seen.has(key(layout.bossCell))).toBe(false);
    });

    it('verweist nur auf vorhandene Daten', () => {
      for (const e of layout.enemies) expect(enemies[e.type], e.type).toBeDefined();
      for (const c of layout.chests) expect(loot[c.loot], c.loot).toBeDefined();
      for (const c of layout.chests) {
        for (const i of loot[c.loot].items) expect(items[i.id], i.id).toBeDefined();
      }
      expect(items[def.keyItem]).toBeDefined();
    });

    it('hat so viele Schlüssel wie Türen', () => {
      expect(layout.keys.length).toBe(layout.doors.length);
    });

    it('hat den Eingang an Land', () => {
      expect(isWaterAt(def.entrance.x, def.entrance.z)).toBe(false);
    });
  });
});

describe('Fallen', () => {
  const config = { period: 3, active: 1 };
  const trap = { x: 0, z: 0, offset: 0 };

  it('ruht, warnt und schlägt dann zu', () => {
    expect(trapState(0.5, trap, config).phase).toBe('down');
    expect(trapState(1.6, trap, config).phase).toBe('warn');
    expect(trapState(2.5, trap, config).phase).toBe('up');
    expect(trapState(3.5, trap, config)).toEqual({ phase: 'down', cycle: 1 });
  });

  it('trifft nur in der Zelle und nicht im Sprung', () => {
    expect(onTrap(trap, { x: 0.5, z: -0.5, y: 0 })).toBe(true);
    expect(onTrap(trap, { x: CELL, z: 0, y: 0 })).toBe(false);
    expect(onTrap(trap, { x: 0, z: 0, y: 0.6 })).toBe(false);
  });
});

describe('Hebel und Türen', () => {
  it('öffnet das Tor der Gruft erst mit beiden Hebeln', () => {
    const layout = parseDungeon(defs[1]);
    const state = newState();
    expect(pullLever(layout, layout.levers[0], state.world)).toEqual({ opened: [], missing: 1 });
    expect(gateOpen(layout, 0, state.world)).toBe(false);
    expect(pullLever(layout, layout.levers[1], state.world)).toEqual({ opened: [0], missing: 0 });
  });

  it('verbraucht beim Aufschließen den Schlüssel', () => {
    const state = newState();
    const door = { id: 'hoehle-door-1' };
    expect(unlockDoor(door, 'schluessel_hoehle', state)).toBe(false);
    state.inventory.add('schluessel_hoehle', 1);
    expect(unlockDoor(door, 'schluessel_hoehle', state)).toBe(true);
    expect(state.inventory.count('schluessel_hoehle')).toBe(0);
    expect(state.world.get('door:hoehle-door-1')).toBe(true);
  });

  it('merkt sich im Spielstand den Dungeon der Figur', () => {
    const player = { x: 1, z: 2, yaw: 0, stats: { hp: 50 } };
    const saved = buildSave(newState(), player, 1, null, 'gruft');
    expect(applySave(saved, newState()).area).toBe('gruft');
    expect(applySave(buildSave(newState(), player, 1), newState()).area).toBeUndefined();
  });
});
