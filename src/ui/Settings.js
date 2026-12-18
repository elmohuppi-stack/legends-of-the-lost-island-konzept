/**
 * Einstellungen (Mausempfindlichkeit, Lautstärke) im localStorage.
 */
const KEY = 'lotli.settings';
const DEFAULTS = { sensitivity: 1, volume: 0.7 };

/** @returns {{ sensitivity: number, volume: number }} */
export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

/** @param {{ sensitivity: number, volume: number }} settings */
export function saveSettings(settings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
