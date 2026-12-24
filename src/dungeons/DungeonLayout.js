/**
 * Liest die Zeichenkarte eines Dungeons (data/dungeons.json) in Weltpositionen.
 * Reine Funktionen ohne Three.js, damit Aufbau und Lösbarkeit testbar sind.
 */

/** Kantenlänge einer Kartenzelle in Metern. */
export const CELL = 2.5;

const ENEMY_TYPES = { g: 'goblin', s: 'skelett', o: 'troll' };
const KNOWN = new Set([...'#.E*^CkDGLBgso']);
/** Zeitversatz der Fallen je Kartenzeile, damit Fallenreihen nacheinander zünden. */
const TRAP_STAGGER = 0.7;

/**
 * @typedef {{ x: number, z: number, hw: number, hd: number }} Box
 * @typedef {{ col: number, row: number }} Cell
 */

/**
 * @param {Record<string, any>} def Eintrag aus dungeons.json
 */
export function parseDungeon(def) {
  const map = def.map;
  const rows = map.length;
  const cols = map[0].length;
  const toWorld = (col, row) => ({
    x: (col + 0.5 - cols / 2) * CELL,
    z: (row + 0.5 - rows / 2) * CELL,
  });

  /** @type {Record<string, Cell[]>} */
  const found = {};
  map.forEach((line, row) => {
    if (line.length !== cols) throw new Error(`${def.id}: Zeile ${row} hat die falsche Länge`);
    [...line].forEach((ch, col) => {
      if (!KNOWN.has(ch)) throw new Error(`${def.id}: unbekanntes Zeichen „${ch}“`);
      const onEdge = row === 0 || col === 0 || row === rows - 1 || col === cols - 1;
      if (onEdge && ch !== '#') throw new Error(`${def.id}: der Rand muss aus Wand bestehen`);
      (found[ch] ??= []).push({ col, row });
    });
  });
  const cellsOf = (ch) => found[ch] ?? [];

  /** Gleich viele Zeichen auf der Karte wie Einträge in den Daten. */
  const paired = (ch, entries, what) => {
    const cells = cellsOf(ch);
    if (cells.length !== entries.length) {
      throw new Error(`${def.id}: ${cells.length} ${what} auf der Karte, ${entries.length} Daten`);
    }
    return cells;
  };

  if (cellsOf('E').length !== 1) throw new Error(`${def.id}: genau ein Eingang nötig`);
  if (cellsOf('B').length !== 1) throw new Error(`${def.id}: genau ein Mini-Boss nötig`);
  const startCell = cellsOf('E')[0];

  const chests = paired('C', def.chests, 'Truhen').map((c, i) => ({
    id: `${def.id}-chest-${i + 1}`,
    ...toWorld(c.col, c.row),
    ...c,
    loot: def.chests[i].loot,
    afterBoss: Boolean(def.chests[i].afterBoss),
  }));

  const keys = cellsOf('k').map((c, i) => ({
    id: `${def.id}-key-${i + 1}`,
    ...toWorld(c.col, c.row),
    ...c,
    item: def.keyItem,
  }));

  const levers = paired('L', def.levers, 'Hebel').map((c, i) => ({
    id: `${def.id}-lever-${i + 1}`,
    ...toWorld(c.col, c.row),
    ...c,
    opens: def.levers[i].opens,
  }));

  const group = (ch, kind) =>
    connected(cellsOf(ch)).map((cells, i) => ({
      id: `${def.id}-${kind}-${i + 1}`,
      cells,
      box: boundingBox(cells, toWorld),
    }));
  const doors = group('D', 'door');
  const gates = group('G', 'gate');
  for (const lever of levers) {
    if (lever.opens.some((g) => !gates[g])) throw new Error(`${def.id}: Hebel ohne Gittertor`);
  }
  gates.forEach((gate, i) => {
    if (!levers.some((l) => l.opens.includes(i))) throw new Error(`${def.id}: Tor ohne Hebel`);
  });

  const enemies = [];
  const counts = {};
  for (const [ch, type] of Object.entries(ENEMY_TYPES)) {
    for (const c of cellsOf(ch)) {
      counts[type] = (counts[type] ?? 0) + 1;
      enemies.push({ id: `${def.id}-${type}-${counts[type]}`, type, ...toWorld(c.col, c.row) });
    }
  }
  const bossCell = cellsOf('B')[0];
  const bossId = `${def.id}-boss`;
  enemies.push({ id: bossId, type: def.boss, ...toWorld(bossCell.col, bossCell.row) });

  return {
    id: def.id,
    cols,
    rows,
    map,
    start: { ...toWorld(startCell.col, startCell.row), ...startCell },
    walls: wallBoxes(map, toWorld),
    torches: cellsOf('*').map((c) => toWorld(c.col, c.row)),
    traps: cellsOf('^').map((c) => ({
      ...toWorld(c.col, c.row),
      offset: c.row * TRAP_STAGGER,
    })),
    chests,
    keys,
    levers,
    doors,
    gates,
    enemies,
    bossId,
    bossCell,
  };
}

/**
 * Zusammenhängende Zellen (waagrecht oder senkrecht benachbart) zu Gruppen fassen.
 * @param {Cell[]} cells
 * @returns {Cell[][]}
 */
function connected(cells) {
  const open = [...cells];
  const groups = [];
  while (open.length) {
    const group = [open.shift()];
    for (let i = 0; i < group.length; i++) {
      for (let j = open.length - 1; j >= 0; j--) {
        if (Math.abs(open[j].col - group[i].col) + Math.abs(open[j].row - group[i].row) === 1) {
          group.push(...open.splice(j, 1));
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/** @returns {Box} */
function boundingBox(cells, toWorld) {
  const cs = cells.map((c) => c.col);
  const rs = cells.map((c) => c.row);
  const a = toWorld(Math.min(...cs), Math.min(...rs));
  const b = toWorld(Math.max(...cs), Math.max(...rs));
  return {
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    hw: (b.x - a.x + CELL) / 2,
    hd: (b.z - a.z + CELL) / 2,
  };
}

/**
 * Wandzellen zu möglichst wenigen Quadern fassen: erst Läufe je Zeile,
 * dann gleiche Läufe aufeinanderfolgender Zeilen.
 * @returns {Box[]}
 */
function wallBoxes(map, toWorld) {
  /** @type {{ from: number, to: number, top: number, bottom: number }[]} */
  const rects = [];
  map.forEach((line, row) => {
    for (const run of line.matchAll(/#+/g)) {
      const from = run.index;
      const to = from + run[0].length - 1;
      const above = rects.find((r) => r.from === from && r.to === to && r.bottom === row - 1);
      if (above) above.bottom = row;
      else rects.push({ from, to, top: row, bottom: row });
    }
  });
  return rects.map((r) =>
    boundingBox(
      [
        { col: r.from, row: r.top },
        { col: r.to, row: r.bottom },
      ],
      toWorld,
    ),
  );
}
