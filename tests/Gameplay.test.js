import { describe, it, expect } from 'vitest';
import items from '../src/data/items.json';
import quests from '../src/data/quests.json';
import dialogs from '../src/data/dialogs.json';
import { GameState } from '../src/gameplay/GameState.js';
import { DialogRunner } from '../src/gameplay/Dialog.js';
import { rollLoot } from '../src/gameplay/Loot.js';
import { levelFromXp, Skills } from '../src/gameplay/Skills.js';
import { evaluate } from '../src/gameplay/Conditions.js';

const newState = () => new GameState({ items, quests });

describe('Inventar und Ausrüstung', () => {
  it('legt Waffen in den richtigen Platz und gibt den alten zurück', () => {
    const s = newState();
    s.inventory.add('rostiges_schwert');
    s.inventory.add('eisenschwert');
    s.inventory.equip('rostiges_schwert');
    expect(s.inventory.meleeDamage()).toBe(8);
    const r = s.inventory.equip('eisenschwert');
    expect(r.previous).toBe('rostiges_schwert');
    expect(s.inventory.count('rostiges_schwert')).toBe(1);
    expect(s.inventory.meleeDamage()).toBe(12);
  });

  it('Bogen geht in den Fernkampf-Platz, nicht in den Nahkampf', () => {
    const s = newState();
    s.inventory.add('jagdbogen');
    s.inventory.equip('jagdbogen');
    expect(s.inventory.equipped.ranged).toBe('jagdbogen');
    expect(s.inventory.equipped.melee).toBeNull();
  });

  it('summiert Rüstungswerte aus Körper, Kopf und Umhang', () => {
    const s = newState();
    for (const id of ['lederwams', 'lederkappe', 'umhang_des_waldes']) {
      s.inventory.add(id);
      s.inventory.equip(id);
    }
    expect(s.inventory.armorValue()).toBe(2 + 1 + 1);
  });

  it('wirft nicht vorhandene Gegenstände nicht aus dem Beutel', () => {
    const s = newState();
    expect(s.inventory.remove('pfeil', 1)).toBe(false);
    s.inventory.add('pfeil', 2);
    expect(s.inventory.remove('pfeil', 3)).toBe(false);
    expect(s.inventory.count('pfeil')).toBe(2);
  });

  it('wirft bei unbekanntem Gegenstand einen Fehler', () => {
    const s = newState();
    expect(() => s.inventory.add('gibt_es_nicht')).toThrow();
  });
});

describe('Fertigkeiten', () => {
  it('steigt mit Erfahrung in Stufen auf', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(25)).toBe(2);
    expect(levelFromXp(100)).toBe(3);
    expect(levelFromXp(1e9)).toBe(20);
  });

  it('meldet Stufenaufstieg beim Erreichen', () => {
    const sk = new Skills();
    expect(sk.addXp('oneHanded', 10)).toBe(false);
    expect(sk.addXp('oneHanded', 20)).toBe(true);
  });

  it('erhöht die maximalen Lebenspunkte mit der Gesamtstufe', () => {
    const sk = new Skills();
    expect(sk.maxHp()).toBe(100);
    sk.addXp('oneHanded', 25);
    expect(sk.maxHp()).toBe(104);
  });
});

describe('Bedingungen', () => {
  it('prüft Beutel, Flags und Quest-Stufen', () => {
    const s = newState();
    s.inventory.add('pilz', 3);
    expect(s.evaluate('item:pilz>=3')).toBe(true);
    expect(s.evaluate('item:pilz>=4')).toBe(false);
    expect(s.evaluate('!flag:x')).toBe(true);
    s.world.set('x', true);
    expect(s.evaluate('flag:x')).toBe(true);
    expect(s.evaluate('!quest:goblin_threat')).toBe(true);
    s.quests.start('goblin_threat');
    expect(s.evaluate('quest:goblin_threat=start')).toBe(true);
  });

  it('wirft bei kaputtem Ausdruck einen Fehler', () => {
    const s = newState();
    expect(() => evaluate('blödsinn', s.ctx())).toThrow();
  });
});

describe('Quests', () => {
  it('startet, wechselt über Bedingungen die Stufe und schließt ab', () => {
    const s = newState();
    s.apply(['quest:start:ore_for_smith']);
    expect(s.quests.stageOf('ore_for_smith')).toBe('start');
    s.inventory.add('eisenerz', 3);
    s.refresh();
    expect(s.quests.stageOf('ore_for_smith')).toBe('ready');
    s.apply(['quest:complete:ore_for_smith']);
    expect(s.quests.stageOf('ore_for_smith')).toBe('done');
  });

  it('Goblin-Bedrohung: beide Lösungswege führen zu einer Stufe', () => {
    const kampf = newState();
    kampf.apply(['quest:start:goblin_threat']);
    kampf.world.set('goblin_camp_cleared', true);
    kampf.refresh();
    expect(kampf.quests.stageOf('goblin_threat')).toBe('cleared');

    const schleichen = newState();
    schleichen.apply(['quest:start:goblin_threat']);
    schleichen.inventory.add('landbrief');
    schleichen.refresh();
    expect(schleichen.quests.stageOf('goblin_threat')).toBe('deed');
  });

  it('startet eine Quest nicht zweimal', () => {
    const s = newState();
    expect(s.quests.start('mushroom_stew')).toBe(true);
    expect(s.quests.start('mushroom_stew')).toBe(false);
  });

  it('übersteht Speichern und Laden', () => {
    const a = newState();
    a.apply(['quest:start:goblin_threat']);
    a.inventory.add('pfeil', 5);
    a.world.set('chest_camp', true);
    a.registerKill('goblin');
    const data = JSON.parse(JSON.stringify(a.toJSON()));
    const b = newState();
    b.restore(data);
    expect(b.quests.stageOf('goblin_threat')).toBe('start');
    expect(b.inventory.count('pfeil')).toBe(5);
    expect(b.world.get('chest_camp')).toBe(true);
    expect(b.kills.goblin).toBe(1);
  });
});

/** Index einer Antwort anhand ihres Textes (Original-Index, wie in der Oberfläche). */
const pick = (run, text) => run.current().choices.find((c) => c.text.includes(text)).index;

describe('Dialog', () => {
  it('filtert Antworten nach Bedingung', () => {
    const s = newState();
    const run = new DialogRunner(dialogs.elder, s);
    const labels = run.current().choices.map((c) => c.text);
    expect(labels).toContain('Ich kümmere mich darum.');
    s.apply(['quest:start:goblin_threat']);
    const after = new DialogRunner(dialogs.elder, s).current().choices.map((c) => c.text);
    expect(after).not.toContain('Ich kümmere mich darum.');
  });

  it('führt Effekte der Antwort aus und endet an "end"', () => {
    const s = newState();
    const run = new DialogRunner(dialogs.elder, s);
    run.choose(pick(run, 'Ich kümmere mich darum.'));
    expect(s.quests.has('goblin_threat')).toBe(true);
    expect(run.done).toBe(false);
  });

  it('Entscheidungsweg: Landbrief zurückgeben gibt Frieden', () => {
    const s = newState();
    s.apply(['quest:start:goblin_threat']);
    s.inventory.add('landbrief');
    s.refresh();
    const run = new DialogRunner(dialogs.elder, s);
    run.choose(pick(run, 'Ich habe den alten Landbrief gefunden.'));
    const r = run.choose(pick(run, 'zurück'));
    expect(s.world.get('goblins_peace')).toBe(true);
    expect(s.quests.stageOf('goblin_threat')).toBe('done');
    expect(s.inventory.gold).toBe(60);
    // Der Dialog läuft noch bis zum Abschiedssatz "peace" weiter.
    expect(r.done).toBe(false);
    expect(run.node).toBe('peace');
  });

  it('Händler-Antwort öffnet den Laden', () => {
    const s = newState();
    const run = new DialogRunner(dialogs.merchant, s);
    const r = run.choose(pick(run, 'Waren'));
    expect(r.actions).toEqual([{ type: 'shop', name: 'merchant' }]);
  });
});

describe('Beute', () => {
  it('würfelt deterministisch mit injiziertem Zufall', () => {
    const table = {
      gold: [5, 10],
      items: [{ id: 'pfeil', chance: 0.5, count: [2, 4] }],
    };
    const loot = rollLoot(table, () => 0);
    expect(loot.gold).toBe(5);
    expect(loot.items).toEqual([{ id: 'pfeil', count: 2 }]);
    const none = rollLoot(table, () => 0.99);
    expect(none.items).toEqual([]);
  });
});

describe('Speicherstand', () => {
  it('lehnt unbekannte Versionen ab', async () => {
    const { migrate } = await import('../src/gameplay/GameState.js');
    expect(() => migrate({ version: 99 })).toThrow();
    expect(() => migrate(null)).toThrow();
  });
});

describe('Wiederholte Gespräche', () => {
  const smith = () => dialogs.harbor_smith;
  const open = (s) => new DialogRunner(smith(), s, 'harbor_smith');

  it('spricht die lange Begrüßung nur beim ersten Mal', () => {
    const s = newState();
    const { text, again } = smith().nodes.root;
    expect(open(s).current().text).toBe(text);
    expect(open(s).current().text).toBe(again);
  });

  it('bleibt beim Text, solange das Gesprächsfenster offen ist', () => {
    const run = open(newState());
    run.current();
    expect(run.current().text).toBe(smith().nodes.root.text);
  });

  it('merkt sich Gehörtes im Spielstand', () => {
    const s = newState();
    open(s);
    const loaded = newState();
    loaded.restore(JSON.parse(JSON.stringify(s.toJSON())));
    expect(open(loaded).current().text).toBe(smith().nodes.root.again);
  });
});
