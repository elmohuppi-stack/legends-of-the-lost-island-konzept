/**
 * Tastenhilfe: eine Liste für die Einblendung am Bildschirmrand (H) und den Tab „Tasten“.
 * Die Erklärungen folgen `characters/Player.js` und den Menütasten in `main.js`;
 * wer dort etwas ändert, führt es hier nach.
 */
export const KEY_SECTIONS = [
  {
    title: 'Laufen',
    rows: [
      ['W A S D / Pfeile', 'vor, links, zurück, rechts'],
      ['Maus', 'Kamera drehen (erst ins Spiel klicken)'],
      ['Umschalt', 'sprinten (kostet Ausdauer)'],
      ['C', 'schleichen ein / aus'],
      ['Leertaste', 'springen'],
    ],
  },
  {
    title: 'Kampf',
    rows: [
      ['1 / 2', 'Nahkampf / Bogen'],
      ['R', 'Waffe wegstecken oder ziehen (Angriff und Block ziehen sie von selbst)'],
      ['Kamera', 'wählt den Gegner (Ring), die Figur richtet sich selbst aus'],
      ['F / Linksklick', 'leichter Angriff, der vierte in Folge ist ein Drehschlag'],
      ['F / Links halten, G', 'schwerer Angriff (beim Halten: loslassen)'],
      ['Angriff im Sprung', 'Sprungschlag'],
      ['F / Links (Bogen)', 'halten spannt, loslassen schießt (braucht Pfeile)'],
      ['Q / Rechts halten', 'blocken (nur im Nahkampf, mit Schild besser)'],
      [
        'Block kurz vor dem Treffer',
        'Parade: der Gegner taumelt, dein nächster Angriff ist ein Gegenschlag',
      ],
      ['Angriff beim Blocken', 'Tritt, durchbricht die Deckung'],
      ['Leertaste', 'ausweichen, wenn ein Gegner nah ist: seitlich, zurück oder Rolle nach vorn'],
    ],
  },
  {
    title: 'Welt',
    rows: [
      ['E', 'sprechen, öffnen, aufnehmen, Hebel, Dungeon betreten'],
      ['1 – 9', 'im Gespräch antworten'],
    ],
  },
  {
    title: 'Ansicht und Hilfe',
    rows: [
      ['I', 'Inventar'],
      ['J', 'Aufgaben'],
      ['M', 'Karte'],
      ['Esc', 'Maus freigeben, Menü öffnen, Fenster schließen'],
      ['H', 'Tastenhilfe ein / aus'],
      ['F1', 'Debug ein / aus'],
    ],
  },
];

/** @returns {string} HTML der Abschnitte (feste Texte, deshalb ohne Maskierung). */
export function keyHelpHtml() {
  return KEY_SECTIONS.map(({ title, rows }) => {
    const items = rows.map(([key, text]) => `<dt>${key}</dt><dd>${text}</dd>`).join('');
    return `<section class="keys-section"><h3>${title}</h3><dl>${items}</dl></section>`;
  }).join('');
}
