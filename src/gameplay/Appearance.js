/**
 * Aussehen der Spielfigur: Paletten für Haut, Haare, Kleidung und Hose.
 * Gespeichert wird nur der Index in die jeweilige Palette.
 */
export const PALETTES = {
  skin: ['#f2c49b', '#d9a57a', '#a86f48', '#7a4b2c', '#f5d6b8'],
  hair: ['#6b3f1d', '#2a2a2a', '#c9c9c9', '#d4a03a', '#8c2f2f'],
  tunic: ['#2f6fb3', '#b33a3a', '#3a8f4f', '#7a4aa3', '#c9902f'],
  pants: ['#3b3a4a', '#4a3b2a', '#2e4a5c', '#5a5a5a'],
};

export const PALETTE_LABELS = { skin: 'Haut', hair: 'Haare', tunic: 'Kleidung', pants: 'Hose' };

/**
 * Farben für die Figur aus den gespeicherten Indizes.
 * @param {Record<string, number>} appearance
 * @returns {Record<string, string>}
 */
export function resolveColors(appearance) {
  return Object.fromEntries(
    Object.keys(PALETTES).map((key) => {
      const palette = PALETTES[key];
      const index = appearance[key] ?? 0;
      return [key, palette[index] ?? palette[0]];
    }),
  );
}

/**
 * Nächste oder vorherige Farbe einer Palette, mit Umlauf.
 * @param {Record<string, number>} appearance
 * @param {string} key
 * @param {number} step +1 oder -1
 */
export function cycleLook(appearance, key, step) {
  const n = PALETTES[key].length;
  const current = appearance[key] ?? 0;
  return { ...appearance, [key]: (((current + step) % n) + n) % n };
}
