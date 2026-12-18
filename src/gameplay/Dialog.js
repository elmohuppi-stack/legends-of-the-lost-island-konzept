import { evaluate, applyEffects } from './Conditions.js';

/**
 * Dialoglauf mit einem NPC. Zeigt nur Antworten, deren Bedingung erfüllt ist.
 * Die Oberfläche bekommt Text und Antworten und schickt die gewählte Nummer zurück.
 */
export class DialogRunner {
  /**
   * @param {{ start: string, nodes: Record<string, any> }} dialog
   * @param {object} state GameState
   */
  constructor(dialog, state) {
    this.dialog = dialog;
    this.state = state;
    this.node = dialog.start;
    this.done = false;
  }

  /** Aktueller Knoten mit gefilterten Antworten. */
  current() {
    const node = this.dialog.nodes[this.node];
    const choices = (node.choices ?? [])
      .map((choice, index) => ({ index, text: choice.text, choice }))
      .filter((c) => !c.choice.if || evaluate(c.choice.if, this.state.ctx()));
    return { text: node.text, choices: choices.map(({ index, text }) => ({ index, text })) };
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
      this.node = choice.next;
      if (!this.dialog.nodes[this.node]) throw new Error(`Knoten fehlt: ${this.node}`);
      const nextNode = this.dialog.nodes[this.node];
      if (!nextNode.choices?.length) this.done = true;
    }
    return { actions, done: this.done };
  }
}
