import { describe, it, expect } from 'vitest';
import { MENU_CODES, TABS, menuKey } from '../src/ui/Menu.js';
import { KEY_SECTIONS, keyHelpHtml } from '../src/ui/KeyHelp.js';

describe('Menütasten', () => {
  it('öffnet aus dem Spiel den passenden Tab', () => {
    expect(menuKey(null, 'Escape')).toEqual({ type: 'open', tab: 'pause' });
    expect(menuKey(null, 'KeyI')).toEqual({ type: 'open', tab: 'inventory' });
    expect(menuKey(null, 'KeyJ')).toEqual({ type: 'open', tab: 'quests' });
    expect(menuKey(null, 'KeyM')).toEqual({ type: 'open', tab: 'map' });
  });

  it('wechselt im Fenster den Tab und schließt mit derselben Taste', () => {
    expect(menuKey('inventory', 'KeyJ')).toEqual({ type: 'open', tab: 'quests' });
    expect(menuKey('settings', 'KeyM')).toEqual({ type: 'open', tab: 'map' });
    expect(menuKey('map', 'KeyM')).toEqual({ type: 'close' });
    expect(menuKey('look', 'Escape')).toEqual({ type: 'close' });
  });

  it('H blendet im Spiel die Hilfe ein und führt im Fenster zum Tab „Tasten“', () => {
    expect(menuKey(null, 'KeyH')).toEqual({ type: 'help' });
    expect(menuKey('pause', 'KeyH')).toEqual({ type: 'open', tab: 'keys' });
    expect(menuKey('keys', 'KeyH')).toEqual({ type: 'close' });
  });

  it('lässt Gespräch und Handel in Ruhe', () => {
    for (const code of MENU_CODES) expect(menuKey('dialog', code)).toBeNull();
    for (const code of ['KeyI', 'KeyJ', 'KeyM', 'KeyH']) expect(menuKey('shop', code)).toBeNull();
    expect(menuKey('shop', 'Escape')).toEqual({ type: 'close' });
  });
});

describe('Tastenhilfe', () => {
  it('nennt jede Taste, die zu einem Tab führt', () => {
    const keys = KEY_SECTIONS.flatMap((s) => s.rows.map(([key]) => key));
    for (const tab of TABS) if (tab.key) expect(keys).toContain(tab.key);
    expect(keyHelpHtml()).toContain('Umschalt');
  });
});
