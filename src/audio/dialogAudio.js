/**
 * Welche Dialogzeilen gesprochen werden und unter welchem Dateinamen.
 * Spiel, Vertonungsskript (`scripts/vertonen.mjs`) und Tests rechnen hiermit gleich.
 * Ohne Browser-APIs, damit es auch in Node läuft.
 */

/**
 * Dateiname (ohne Endung) einer Zeile. Ändert sich Text, Stimme, Stil oder Modell,
 * ändert sich der Name, und nur diese Zeile wird neu vertont.
 * @param {{ model: string, voices: Record<string, { voice: string, style: string }> }} config
 * @param {string} npcId
 * @param {string} text
 */
export function speechKey(config, npcId, text) {
  const { voice, style } = config.voices[npcId];
  const s = [config.model, voice, style, text].join('\n');
  let h = 0x811c9dc5; // FNV-1a, 32 Bit
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${npcId}-${h.toString(16).padStart(8, '0')}`;
}

/**
 * Alle Zeilen, die das Gesprächsfenster zeigen kann: der Startknoten und jeder Knoten mit
 * Antworten, zu dem eine Antwort führt. `end` und Knoten ohne Antworten schließen das Fenster
 * sofort (siehe `DialogRunner.choose`) und werden deshalb nicht vertont. Hat ein Knoten eine
 * Kurzfassung (`again`), ist sie eine eigene Zeile.
 * @param {Record<string, { start: string, nodes: Record<string, any> }>} dialogs
 * @returns {{ npcId: string, node: string, text: string }[]}
 */
export function spokenLines(dialogs) {
  return Object.entries(dialogs).flatMap(([npcId, { start, nodes }]) => {
    const shown = new Set([start]);
    for (const node of Object.values(nodes)) {
      for (const { next } of node.choices ?? []) {
        if (next && next !== 'end' && nodes[next]?.choices?.length) shown.add(next);
      }
    }
    return [...shown].flatMap((node) => {
      const { text, again } = nodes[node];
      return [text, again].filter(Boolean).map((line) => ({ npcId, node, text: line }));
    });
  });
}
