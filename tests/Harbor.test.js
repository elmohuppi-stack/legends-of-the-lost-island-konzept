import { describe, it, expect } from 'vitest';
import { heightAt, isWaterAt, HARBOR_CENTER, HARBOR_RADIUS } from '../src/world/Terrain.js';
import world from '../src/data/world.json';
import dialogs from '../src/data/dialogs.json';
import shops from '../src/data/shops.json';

describe('Hafenstadt', () => {
  it('ist um die Mitte eben', () => {
    expect(heightAt(HARBOR_CENTER.x, HARBOR_CENTER.z)).toBeCloseTo(0, 9);
    expect(heightAt(HARBOR_CENTER.x + 5, HARBOR_CENTER.z - 3)).toBeCloseTo(0, 9);
  });

  it('liegt auf dem Land', () => {
    expect(isWaterAt(HARBOR_CENTER.x, HARBOR_CENTER.z)).toBe(false);
  });

  it('hat ihre NPCs innerhalb des ebenen Bereichs', () => {
    const harborNpcs = world.npcs.filter(
      (n) => Math.hypot(n.x - HARBOR_CENTER.x, n.z - HARBOR_CENTER.z) < HARBOR_RADIUS + 5,
    );
    expect(harborNpcs.map((n) => n.id).sort()).toEqual([
      'harbor',
      'harbor_guard',
      'harbor_smith',
      'tavern',
    ]);
  });
});

describe('Dialoge und Händler', () => {
  it('hat für jeden NPC einen Dialog', () => {
    for (const npc of world.npcs) {
      expect(dialogs[npc.id], `Dialog fehlt für ${npc.id}`).toBeDefined();
    }
  });

  it('verweist nur auf vorhandene Händler', () => {
    for (const [id, dialog] of Object.entries(dialogs)) {
      for (const node of Object.values(dialog.nodes)) {
        for (const choice of node.choices ?? []) {
          for (const action of choice.do ?? []) {
            if (action.startsWith('shop:')) {
              const shop = action.slice('shop:'.length);
              expect(shops[shop], `Händler ${shop} aus Dialog ${id} fehlt`).toBeDefined();
            }
          }
        }
      }
    }
  });
});
