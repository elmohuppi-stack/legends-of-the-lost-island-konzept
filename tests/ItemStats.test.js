import { describe, expect, it } from 'vitest';
import items from '../src/data/items.json';
import { Inventory } from '../src/gameplay/Inventory.js';
import { Skills } from '../src/gameplay/Skills.js';
import { combatTotals, compareToEquipped, statText } from '../src/gameplay/ItemStats.js';

function inventory(...equipped) {
  const inv = new Inventory(items);
  for (const id of equipped) {
    inv.add(id);
    inv.equip(id);
  }
  return inv;
}

describe('Werte der Ausrüstung', () => {
  it('rechnet die Gesamtwerte wie der Kampf', () => {
    const t = combatTotals(inventory('rostiges_schwert', 'kettenhemd', 'eisenhelm'), new Skills());
    expect(t.combo).toEqual([6, 7, 11]);
    expect(t.heavy).toBe(18);
    expect(t.ranged).toBeNull();
    expect(t.armor).toBe(8);
    expect(t.armorPercent).toBe(32);
    expect(t.blockPercent).toBe(35);
    expect(t.hasShield).toBe(false);
  });

  it('vergleicht mit dem angelegten Gegenstand', () => {
    const inv = inventory('rostiges_schwert', 'eisenhelm');
    expect(compareToEquipped('eisenschwert', inv)).toEqual({ diff: 4, unit: 'Schaden' });
    expect(compareToEquipped('lederkappe', inv)).toEqual({ diff: -2, unit: 'Rüstung' });
    expect(compareToEquipped('wappenschild', inv)).toEqual({ diff: 15, unit: '% Block' });
    expect(compareToEquipped('heiltrank', inv)).toBeNull();
  });

  it('beschreibt die Werte kurz', () => {
    expect(statText(items.streitaxt)).toBe('Schaden 14 · langsam');
    expect(statText(items.holzschild)).toBe('Block 35 %');
    expect(statText(items.pilz)).toBe('');
  });
});
