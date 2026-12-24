/**
 * Kampfaktionen als Daten und reine Regeln dazu, testbar.
 * `hit`: Zeitfenster des Treffers, `speed`: Vorwärtsbewegung währenddessen,
 * `mult`: Faktor auf den Waffenschaden, `stagger`: so lange taumelt der Getroffene.
 */
export const MOVES = {
  heavy: {
    duration: 1.0,
    hit: [0.6, 0.78],
    mult: 2.2,
    reach: 0.3,
    arc: 140,
    speed: 0.3,
    cost: 26,
    pose: 'heavy',
    heavy: true,
  },
  /** Vierter Schlag der Folge: Drehschlag rundum. */
  spin: {
    duration: 0.7,
    hit: [0.24, 0.48],
    mult: 1.6,
    reach: 0.2,
    arc: 360,
    speed: 1.2,
    cost: 14,
    pose: 'spin',
    heavy: true,
  },
  /** Angriff aus dem Block: Tritt, durchbricht die Deckung. */
  kick: {
    duration: 0.6,
    hit: [0.2, 0.34],
    mult: 0.5,
    reach: -0.2,
    arc: 90,
    speed: 0.8,
    cost: 12,
    pose: 'kick',
    stagger: 0.9,
    unblockable: true,
  },
  /** Angriff im Sprung. */
  leap: {
    duration: 0.8,
    hit: [0.36, 0.56],
    mult: 1.8,
    reach: 0.3,
    arc: 140,
    speed: 3,
    cost: 18,
    pose: 'heavy',
    heavy: true,
  },
  /** Gegenschlag nach einer Parade. */
  riposte: {
    duration: 0.55,
    hit: [0.2, 0.34],
    mult: 2.4,
    reach: 0.3,
    arc: 120,
    speed: 2,
    cost: 0,
    pose: 'heavy',
    heavy: true,
    unblockable: true,
  },
};

/** Faktor der drei leichten Schläge einer Folge auf den Waffenschaden. */
export const COMBO_MULT = [0.8, 0.9, 1.4];

/** So kurz vor dem Treffer gedrückt wird aus dem Block eine Parade. */
export const PARRY_WINDOW = 0.25;
/** Schadensminderung beim Blocken ohne Schild. */
export const WEAPON_BLOCK = 0.35;

/**
 * Richtung eines Ausweichschritts, von der Figur aus gesehen. Ohne Eingabe geht es zurück.
 * @param {{ x: number, z: number }} move Laufrichtung (normiert oder null-lang)
 * @param {{ x: number, z: number }} facing Blickrichtung zum Gegner (normiert)
 * @returns {'forward' | 'back' | 'left' | 'right'}
 */
export function dodgeKind(move, facing) {
  if (move.x === 0 && move.z === 0) return 'back';
  const ahead = move.x * facing.x + move.z * facing.z;
  // Rechts von der Blickrichtung ist (-fz, fx).
  const side = -move.x * facing.z + move.z * facing.x;
  if (Math.abs(ahead) >= Math.abs(side)) return ahead > 0 ? 'forward' : 'back';
  return side > 0 ? 'right' : 'left';
}
