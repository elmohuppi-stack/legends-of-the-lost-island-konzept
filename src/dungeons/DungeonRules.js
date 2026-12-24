/**
 * Regeln in den Dungeons: Fallen, Hebel, Türen, Schlüssel. Ohne Three.js, damit testbar.
 * Was dauerhaft gilt, steht in den Weltflags des GameState.
 */
import { CELL } from './DungeonLayout.js';

/** So lange vor dem Zuschlagen kündigt sich eine Falle an (Sekunden). */
export const TRAP_WARNING = 0.6;
/** Ab dieser Höhe über dem Boden springt man über eine Falle hinweg. */
export const TRAP_CLEARANCE = 0.3;

export const flagFor = {
  key: (id) => `key:${id}`,
  lever: (id) => `lever:${id}`,
  door: (id) => `door:${id}`,
  chest: (id) => `chest:${id}`,
  enemy: (id) => `defeated:${id}`,
};

/**
 * Zustand einer Falle zur Zeit `time`.
 * @param {number} time Sekunden
 * @param {{ offset: number }} trap
 * @param {{ period: number, active: number }} config
 * @returns {{ phase: 'down'|'warn'|'up', cycle: number }} cycle zählt die Durchläufe
 */
export function trapState(time, trap, { period, active }) {
  const t = time + trap.offset;
  const cycle = Math.floor(t / period);
  const inCycle = t - cycle * period;
  // Ein Durchlauf: ruhig, Vorwarnung, oben.
  let phase = 'down';
  if (inCycle >= period - active) phase = 'up';
  else if (inCycle >= period - active - TRAP_WARNING) phase = 'warn';
  return { phase, cycle };
}

/**
 * Steht die Figur so in der Falle, dass sie getroffen wird?
 * @param {{ x: number, z: number }} trap Mitte der Zelle
 * @param {{ x: number, z: number, y: number }} player y = Höhe über dem Boden
 */
export function onTrap(trap, player) {
  if (player.y > TRAP_CLEARANCE) return false;
  const half = CELL / 2;
  return Math.abs(player.x - trap.x) <= half && Math.abs(player.z - trap.z) <= half;
}

/**
 * Ein Tor ist offen, wenn alle Hebel, die zu ihm gehören, umgelegt sind.
 * @param {{ levers: { id: string, opens: number[] }[] }} layout
 * @param {number} gateIndex
 * @param {{ get: (flag: string) => any }} world
 */
export function gateOpen(layout, gateIndex, world) {
  const needed = layout.levers.filter((l) => l.opens.includes(gateIndex));
  return needed.length > 0 && needed.every((l) => Boolean(world.get(flagFor.lever(l.id))));
}

/**
 * Hebel umlegen.
 * @returns {{ opened: number[], missing: number }} neu geöffnete Tore und noch fehlende Hebel
 */
export function pullLever(layout, lever, world) {
  if (world.get(flagFor.lever(lever.id))) return { opened: [], missing: 0 };
  world.set(flagFor.lever(lever.id), true);
  const opened = lever.opens.filter((g) => gateOpen(layout, g, world));
  const missing = layout.levers.filter(
    (l) => l.opens.some((g) => lever.opens.includes(g)) && !world.get(flagFor.lever(l.id)),
  ).length;
  return { opened, missing };
}

/**
 * Tür aufschließen. Verbraucht einen Schlüssel.
 * @param {{ id: string }} door
 * @param {string} keyItem
 * @param {{ inventory: { remove: (id: string, n: number) => boolean }, world: { set: (k: string, v: any) => void } }} state
 * @returns {boolean} false, wenn kein Schlüssel da ist
 */
export function unlockDoor(door, keyItem, state) {
  if (!state.inventory.remove(keyItem, 1)) return false;
  state.world.set(flagFor.door(door.id), true);
  return true;
}

/**
 * Schlüssel aufheben.
 * @param {{ id: string, item: string }} key
 * @param {{ inventory: { add: (id: string, n: number) => void }, world: { set: (k: string, v: any) => void } }} state
 */
export function takeKey(key, state) {
  state.inventory.add(key.item, 1);
  state.world.set(flagFor.key(key.id), true);
}
