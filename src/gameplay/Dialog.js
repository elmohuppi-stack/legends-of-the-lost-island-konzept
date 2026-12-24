import { evaluate, applyEffects } from './Conditions.js';

/**
 * Dialoglauf mit einem NPC. Zeigt nur Antworten, deren Bedingung erfüllt ist.
 * Die Oberfläche bekommt Text und Antworten und schickt die gewählte Nummer zurück.
 * Hat ein Knoten eine Kurzfassung (`again`), kommt der lange Text nur beim ersten Mal.
 */
export class DialogRunner {
  /**
   * @param {{ start: string, nodes: Record<string, any> }} dialog
   * @param {object} state GameState
   * @param {string} npcId
   */
  constructor(dialog, state, npcId) {
    this.dialog = dialog;
    this.state = state;
    this.npcId = npcId;
    this.done = false;
    this.enter(dialog.start);
  }

  /** Knoten betreten: Fassung wählen und merken, dass der Spieler ihn gehört hat. */
  enter(name) {
    const node = this.dialog.nodes[name];
    if (!node) throw new Error(`Knoten fehlt: ${name}`);
    const key = `${this.npcId}/${name}`;
    this.node = name;
    this.text = node.again && this.state.heard.has(key) ? node.again : node.text;
    if (node.again) this.state.heard.add(key);
  }

  /** Aktueller Knoten mit gefilterten Antworten. */
  current() {
    const node = this.dialog.nodes[this.node];
    const choices = (node.choices ?? [])
      .map((choice, index) => ({ index, text: choice.text, choice }))
      .filter((c) => !c.choice.if || evaluate(c.choice.if, this.state.ctx()));
    return { text: this.text, choices: choices.map(({ index, text }) => ({ index, text })) };
  }

  /**
   * Antwort wählen: Effekte ausführen und zum nächsten Knoten wechseln.
   * @param {number} index Index aus `current().choices`
   * @returns {{ actions: { type: string, name: string }[], done: boolean }}
   */
  choose(index) {
    const node = this.dialog.nodes[this.node];
    const choice = (node.choices ?? [])[index];
    if (!choice) throw new Error(`Antwort ${index} gibt es nicht`);
    const actions = applyEffects(choice.do ?? [], this.state);
    if (!choice.next || choice.next === 'end') {
      this.done = true;
    } else {
      this.enter(choice.next);
      if (!this.dialog.nodes[this.node].choices?.length) this.done = true;
    }
    return { actions, done: this.done };
  }
}
