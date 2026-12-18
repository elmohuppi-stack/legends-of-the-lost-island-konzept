/**
 * Spielstand als reine Daten. Ohne Browser-API, damit er testbar ist.
 * Enthält den Spielzustand (GameState) und die Position der Figur.
 */
export const SAVE_FORMAT = 1;

/**
 * @param {{ toJSON: () => object }} state GameState
 * @param {{ x: number, z: number, yaw: number, stats: { hp: number } }} player
 * @param {number} [now=Date.now()]
 */
export function buildSave(state, player, now = Date.now()) {
  return {
    format: SAVE_FORMAT,
    savedAt: now,
    state: state.toJSON(),
    player: { x: player.x, z: player.z, yaw: player.yaw, hp: player.stats.hp },
  };
}

/**
 * Spielzustand aus einem Speicherstand wiederherstellen.
 * @param {any} data
 * @param {{ restore: (d: object) => void }} state GameState
 * @returns {{ x: number, z: number, yaw: number, hp: number }} gespeicherte Figur
 */
export function applySave(data, state) {
  if (!data || data.format !== SAVE_FORMAT) throw new Error('Unbekanntes Speicherformat');
  state.restore(data.state);
  return data.player;
}
