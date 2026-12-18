/**
 * Beute würfeln. Der Zufall wird injiziert, damit Tests deterministisch sind.
 */

/**
 * @param {{ gold?: [number, number], items?: { id: string, chance: number, count?: [number, number] }[] }} table
 * @param {() => number} [rand=Math.random] liefert Werte in [0, 1)
 * @returns {{ gold: number, items: { id: string, count: number }[] }}
 */
export function rollLoot(table, rand = Math.random) {
  const [gmin, gmax] = table.gold ?? [0, 0];
  const gold = gmin + Math.floor(rand() * (gmax - gmin + 1));
  const items = [];
  for (const entry of table.items ?? []) {
    if (rand() >= entry.chance) continue;
    const [cmin, cmax] = entry.count ?? [1, 1];
    const count = cmin + Math.floor(rand() * (cmax - cmin + 1));
    items.push({ id: entry.id, count });
  }
  return { gold, items };
}
