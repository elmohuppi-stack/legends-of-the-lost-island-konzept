import { TABS } from './Menu.js';
import { keyHelpHtml } from './KeyHelp.js';

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Reihenfolge und Überschriften der Gruppen im Beutel. */
const BAG_GROUPS = [
  { title: 'Waffen', types: ['weapon', 'ammo'] },
  { title: 'Rüstung und Schilde', types: ['armor', 'helm', 'cape', 'shield'] },
  { title: 'Tränke', types: ['potion'] },
  { title: 'Aufgabengegenstände', types: ['quest'] },
  { title: 'Sonstiges', types: ['material', 'misc'] },
];

/** „▲ +4 Schaden“ gegenüber dem angelegten Gegenstand. */
function compareHtml(compare) {
  if (!compare) return '';
  const { diff, unit } = compare;
  if (diff === 0) return '<span class="same">= gleich stark</span>';
  const sign = diff > 0 ? '▲ +' : '▼ −';
  return `<span class="${diff > 0 ? 'better' : 'worse'}">${sign}${Math.abs(diff)} ${unit}</span>`;
}

const statHtml = (stat) => (stat ? `<span class="stat">${esc(stat)}</span>` : '');

const tile = (label, value, detail) =>
  `<div class="tile"><span class="muted">${label}</span><strong>${value}</strong><span class="muted">${detail}</span></div>`;

/**
 * Menüs als Vollbild-Overlay: Dialog und Laden als eigene Kästen, alles andere
 * als Tabs in einem gemeinsamen Fenster (siehe `Menu.js`).
 * Klicks und Eingaben gehen über `onAction(aktion, daten)` an die Spiellogik zurück.
 */
export class Ui {
  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'panels';
    this.root.hidden = true;
    document.body.appendChild(this.root);
    /** @type {string | null} Name des offenen Menüs */
    this.current = null;
    /** @type {(action: string, data: Record<string, string>) => void} */
    this.onAction = () => {};

    this.root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (el && !el.disabled) this.onAction(el.dataset.act, { ...el.dataset });
    });
    this.root.addEventListener('input', (e) => {
      const el = e.target.closest('[data-input]');
      if (el) this.onAction(el.dataset.input, { value: el.value });
    });
  }

  /** Ist gerade ein Menü offen? Dann steht die Spielwelt still. */
  get modal() {
    return this.current !== null;
  }

  /**
   * @param {string} name
   * @param {string} html
   */
  show(name, html) {
    this.current = name;
    this.root.dataset.panel = name;
    this.root.innerHTML = html;
    this.root.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /**
   * Das gemeinsame Menüfenster mit Reitern.
   * @param {string} tab Kennung aus `TABS`
   * @param {string} body Inhalt unter den Reitern
   */
  showTab(tab, body) {
    // Beim Neuzeichnen desselben Tabs (Anlegen, Farbe wechseln) die Scrollposition halten.
    const scroll = this.current === tab ? this.root.querySelector('.tab-body')?.scrollTop : 0;
    const tabs = TABS.map(
      (t) =>
        `<button role="tab" aria-selected="${t.id === tab}" data-act="tab" data-tab="${t.id}">${t.label}${t.key ? `<kbd>${t.key}</kbd>` : ''}</button>`,
    ).join('');
    this.show(
      tab,
      `<section class="box window"><h1 class="game-title">Ritter Wackelhelm</h1><nav class="tabs" role="tablist">${tabs}</nav><div class="tab-body" role="tabpanel">${body}</div><div class="row footer"><button data-act="close">Weiterspielen</button><a class="button-link" href="https://games.elmarhepp.de/">Spieleübersicht</a></div></section>`,
    );
    this.root.querySelector('.tab-body').scrollTop = scroll ?? 0;
  }

  close() {
    this.current = null;
    delete this.root.dataset.panel;
    this.root.hidden = true;
    this.root.innerHTML = '';
  }

  /** @param {{ speaker: string, text: string, choices: { index: number, text: string }[] }} view */
  dialog({ speaker, text, choices }) {
    const buttons = choices
      .map(
        (c, i) =>
          `<button data-act="choose" data-index="${c.index}">${i + 1}. ${esc(c.text)}</button>`,
      )
      .join('');
    this.show(
      'dialog',
      `<section class="box dialog"><h2>${esc(speaker)}</h2><p>${esc(text)}</p><div class="choices">${buttons}</div></section>`,
    );
  }

  /**
   * @param {{ title: string, gold: number, buy: { id: string, name: string, price: number }[], sell: { id: string, name: string, count: number, price: number }[] }} view
   */
  shop({ title, gold, buy, sell }) {
    const buyRows = buy
      .map(
        (it) =>
          `<li><span>${esc(it.name)}<br>${statHtml(it.stat)} ${compareHtml(it.compare)}</span><span class="price">${it.price} G</span><button data-act="buy" data-id="${it.id}">Kaufen</button></li>`,
      )
      .join('');
    const sellRows = sell.length
      ? sell
          .map(
            (it) =>
              `<li><span>${esc(it.name)} ×${it.count}</span><span class="price">${it.price} G</span><button data-act="sell" data-id="${it.id}">Verkaufen</button></li>`,
          )
          .join('')
      : '<li class="muted">Nichts zu verkaufen.</li>';
    this.show(
      'shop',
      `<section class="box"><h2>${esc(title)}</h2><p class="muted">Dein Gold: ${gold}</p><h3>Kaufen</h3><ul>${buyRows}</ul><h3>Verkaufen</h3><ul>${sellRows}</ul><div class="row"><button data-act="close">Weggehen</button></div></section>`,
    );
  }

  /**
   * Inventar: oben die Kampfwerte, links die angelegte Ausrüstung, rechts der Beutel nach Gruppen.
   * @param {{
   *   gold: number, hp: number, maxHp: number,
   *   totals: ReturnType<typeof import('../gameplay/ItemStats.js').combatTotals>,
   *   slots: { slot: string, label: string, name: string | null, stat: string, rarity?: string }[],
   *   bag: { id: string, type: string, name: string, count: number, description: string, stat: string,
   *     compare: { diff: number, unit: string } | null, value: number, rarity: string,
   *     equipable: boolean, usable: boolean }[],
   * }} view
   */
  inventory({ gold, hp, maxHp, totals, slots, bag }) {
    const tiles = [
      tile('Nahkampf', totals.combo.join(' · '), `Schlagfolge · schwer ${totals.heavy}`),
      tile('Bogen', totals.ranged ?? '–', totals.ranged ? 'voll gespannt' : 'kein Bogen'),
      tile('Rüstung', totals.armor, `${totals.armorPercent} % weniger Schaden`),
      tile('Block', `${totals.blockPercent} %`, totals.hasShield ? 'mit Schild' : 'mit der Waffe'),
      tile('Leben', `${hp} / ${maxHp}`, `${gold} Gold`),
    ].join('');
    const slotRows = slots
      .map(
        (s) =>
          `<li><span><span class="muted">${esc(s.label)}</span><br>${s.name ? `<span class="rarity-${s.rarity}">${esc(s.name)}</span> ${statHtml(s.stat)}` : '<span class="muted">leer</span>'}</span>${s.name ? `<button data-act="unequip" data-slot="${s.slot}">Ablegen</button>` : ''}</li>`,
      )
      .join('');
    const row = (b) =>
      `<li><span><span class="rarity-${b.rarity}">${esc(b.name)}</span>${b.count > 1 ? ` ×${b.count}` : ''} ${statHtml(b.stat)} ${compareHtml(b.compare)}<br><span class="muted">${esc(b.description)}${b.value ? ` · ${b.value} G` : ''}</span></span>${b.equipable ? `<button data-act="equip" data-id="${b.id}">Anlegen</button>` : ''}${b.usable ? `<button data-act="use" data-id="${b.id}">Benutzen</button>` : ''}</li>`;
    const groups = BAG_GROUPS.map(({ title, types }) => {
      const rows = bag.filter((b) => types.includes(b.type));
      return rows.length ? `<h4>${title}</h4><ul>${rows.map(row).join('')}</ul>` : '';
    }).join('');
    this.showTab(
      'inventory',
      `<div class="tiles">${tiles}</div><div class="inventory"><section><h3>Angelegt</h3><ul>${slotRows}</ul></section><section><h3>Beutel</h3>${groups || '<p class="muted">Der Beutel ist leer.</p>'}</section></div>`,
    );
  }

  /** Weltkarte. Das Canvas wird danach von der Spiellogik gezeichnet (drawWorldMap). */
  map() {
    this.showTab(
      'map',
      `<canvas id="map-canvas" class="map-canvas" width="480" height="480"></canvas><p class="muted">Unentdecktes bleibt im Nebel. Oben ist Norden.</p>`,
    );
  }

  /** @param {{ title: string, text: string, done: boolean }[]} entries */
  quests(entries) {
    const rows = entries.length
      ? entries
          .map(
            (q) =>
              `<li><span><strong>${esc(q.title)}</strong>${q.done ? ' <span class="muted">(erledigt)</span>' : ''}<br><span class="muted">${esc(q.text)}</span></span></li>`,
          )
          .join('')
      : '<li class="muted">Noch keine Aufgaben.</li>';
    this.showTab('quests', `<ul>${rows}</ul>`);
  }

  /**
   * Spielstände.
   * @param {{ id: string, savedAt: number | null }[]} slots
   * @param {{ slot: string, ok: boolean } | null} [result] Ergebnis des letzten Speicherns
   */
  pause(slots, result = null) {
    const fmt = (t) => (t ? new Date(t).toLocaleString('de-DE') : 'leer');
    const slotRows = slots
      .map((s) => {
        const label = s.id === 'auto' ? 'Autospeicher' : `Speicherplatz ${s.id.slice(-1)}`;
        const done = result?.slot === s.id ? (result.ok ? 'saved' : 'save-failed') : '';
        const caption = { saved: '✓ Gespeichert', 'save-failed': '✗ Fehlgeschlagen' }[done];
        const save =
          s.id === 'auto'
            ? ''
            : `<button class="save ${done}" data-act="save" data-slot="${s.id}" aria-live="polite">${caption ?? 'Speichern'}</button>`;
        const load = `<button data-act="load" data-slot="${s.id}" ${s.savedAt ? '' : 'disabled'}>Laden</button>`;
        return `<li class="${done}"><span>${label}<br><span class="muted">${fmt(s.savedAt)}</span></span>${save}${load}</li>`;
      })
      .join('');
    this.showTab(
      'pause',
      `<ul>${slotRows}</ul><div class="row footer"><button data-act="new">Neu beginnen</button></div>`,
    );
  }

  /** @param {{ key: string, label: string, color: string }[]} look */
  look(look) {
    const rows = look
      .map(
        (l) =>
          `<li><span><span class="swatch" style="background:${l.color}"></span>${esc(l.label)}</span><button data-act="look" data-key="${l.key}" data-step="-1">◀</button><button data-act="look" data-key="${l.key}" data-step="1">▶</button></li>`,
      )
      .join('');
    this.showTab('look', `<ul>${rows}</ul>`);
  }

  /** @param {{ sensitivity: number, volume: number }} settings */
  settings(settings) {
    this.showTab(
      'settings',
      `<div class="row"><label>Mausempfindlichkeit <input type="range" min="0.5" max="2" step="0.1" value="${settings.sensitivity}" data-input="sens"></label></div>
        <div class="row"><label>Lautstärke <input type="range" min="0" max="1" step="0.05" value="${settings.volume}" data-input="volume"></label></div>`,
    );
  }

  /** Alle Tasten auf einen Blick. */
  keys() {
    this.showTab('keys', `<div class="keys-columns">${keyHelpHtml()}</div>`);
  }
}
