/**
 * Spielstand als reine Daten. Ohne Browser-API, damit er testbar ist.
 * Enthält den Spielzustand (GameState) und die Position der Figur.
 */
export const SAVE_FORMAT = 1;

/**
 * @param {{ toJSON: () => object }} state GameState
 * @param {{ x: number, z: number, yaw: number, stats: { hp: number } }} player
 * @param {number} [now=Date.now()]
 * @param {number | null} [timeElapsed=null] Spielzeit in Sekunden (DayCycle.elapsed).
 * @param {string | null} [area=null] ID des Dungeons, in dem die Figur steht; null = Insel.
 */
export function buildSave(state, player, now = Date.now(), timeElapsed = null, area = null) {
  return {
    format: SAVE_FORMAT,
    savedAt: now,
    state: state.toJSON(),
    player: {
      x: player.x,
      z: player.z,
      yaw: player.yaw,
      hp: player.stats.hp,
      ...(area === null ? {} : { area }),
    },
    // Ältere Stände ohne „time“ bleiben gültig, siehe savedTime().
    ...(timeElapsed === null ? {} : { time: { elapsed: timeElapsed } }),
  };
}

/**
 * Gespeicherte Spielzeit eines Standes oder null, wenn der Stand keine enthält.
 * @param {any} data
 * @returns {number | null}
 */
export function savedTime(data) {
  return typeof data?.time?.elapsed === 'number' ? data.time.elapsed : null;
}

/**
 * Der zuletzt gespeicherte Stand aus einer Liste.
 * @param {{ id: string, savedAt: number }[]} saves
 * @returns {{ id: string, savedAt: number } | null}
 */
export function latestSave(saves) {
  let best = null;
  for (const s of saves) if (!best || s.savedAt > best.savedAt) best = s;
  return best;
}

/**
 * Spielzustand aus einem Speicherstand wiederherstellen.
 * @param {any} data
 * @param {{ restore: (d: object) => void }} state GameState
 * @returns {{ x: number, z: number, yaw: number, hp: number, area?: string }} gespeicherte Figur
 */
export function applySave(data, state) {
  if (!data || data.format !== SAVE_FORMAT) throw new Error('Unbekanntes Speicherformat');
  state.restore(data.state);
  return data.player;
}
