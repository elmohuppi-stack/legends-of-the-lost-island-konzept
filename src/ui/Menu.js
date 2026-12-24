/**
 * Das gemeinsame Menüfenster: welche Tabs es gibt und was die Menütasten bewirken.
 * Ohne DOM, damit es sich testen lässt.
 */

/** `code` ist die Taste, die direkt zum Tab führt; `key` steht so auf dem Reiter. */
export const TABS = [
  // 'pause' hat keinen `code`: Esc öffnet den Tab, schließt aber auch jedes andere Fenster.
  { id: 'pause', label: 'Spielstände', key: 'Esc' },
  { id: 'inventory', label: 'Inventar', key: 'I', code: 'KeyI' },
  { id: 'quests', label: 'Aufgaben', key: 'J', code: 'KeyJ' },
  { id: 'map', label: 'Karte', key: 'M', code: 'KeyM' },
  { id: 'look', label: 'Aussehen' },
  { id: 'settings', label: 'Einstellungen' },
  { id: 'keys', label: 'Tasten', key: 'H', code: 'KeyH' },
];

/** Alle Tasten, die `menuKey` auswertet. */
export const MENU_CODES = ['Escape', ...TABS.flatMap((t) => (t.code ? [t.code] : []))];

/** @param {string | null} name Ist das ein Tab des Menüfensters (also kein Gespräch, kein Laden)? */
export function isTab(name) {
  return TABS.some((t) => t.id === name);
}

/**
 * Was eine Menütaste bewirkt.
 * @param {string | null} current offenes Menü oder null
 * @param {string} code z. B. 'KeyI'
 * @returns {{ type: 'open', tab: string } | { type: 'close' } | { type: 'help' } | null}
 *   `help` blendet die Tastenhilfe am Bildschirmrand ein oder aus.
 */
export function menuKey(current, code) {
  if (code === 'Escape') {
    // Im Gespräch schließt Esc nichts; die Antworten beenden es.
    if (current === 'dialog') return null;
    return current ? { type: 'close' } : { type: 'open', tab: 'pause' };
  }
  const tab = TABS.find((t) => t.code === code)?.id;
  if (!tab) return null;
  // Gespräch und Handel haben Vorrang.
  if (current && !isTab(current)) return null;
  if (tab === 'keys' && !current) return { type: 'help' };
  return current === tab ? { type: 'close' } : { type: 'open', tab };
}
