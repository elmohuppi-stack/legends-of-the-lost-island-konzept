/**
 * Kleine Sprache für Bedingungen und Effekte in den Datendateien.
 *
 * Bedingungen (ein Ausdruck, optional mit "!" davor):
 *   flag:key            Weltflag gesetzt
 *   item:id>=n          Anzahl im Beutel (ohne Operator: >= 1)
 *   quest:id            Quest begonnen oder erledigt
 *   quest:id=stage      Quest steht in dieser Stufe ("done" wenn erledigt)
 *   kills:id>=n         Besiegte Gegner dieser Art
 *   skill:name>=n       Fertigkeitsstufe
 *   gold>=n             Gold
 *
 * Effekte:
 *   flag:key=true|false       Weltflag setzen
 *   item:id+n | item:id-n     Beutel verändern
 *   gold+n | gold-n           Gold verändern
 *   quest:start:id            Quest beginnen
 *   quest:complete:id         Quest erledigen
 *   xp:skill+n                Fertigkeits-Erfahrung
 *   shop:name                 Laden öffnen (Aktion, kein Zustand)
 */

/**
 * @param {string} expr
 * @param {object} ctx { inventory, world, quests, skills, kills }
 * @returns {boolean}
 */
export function evaluate(expr, ctx) {
  let negate = false;
  let e = expr.trim();
  if (e.startsWith('!')) {
    negate = true;
    e = e.slice(1);
  }
  const result = evalPositive(e, ctx);
  return negate ? !result : result;
}

function evalPositive(e, ctx) {
  if (e.startsWith('flag:')) return Boolean(ctx.world.get(e.slice(5)));

  if (e.startsWith('item:')) {
    const { id, op, n } = parseCount(e.slice(5));
    return compare(ctx.inventory.count(id), op, n);
  }

  if (e.startsWith('quest:')) {
    const [id, stage] = e.slice(6).split('=');
    const state = ctx.quests.stageOf(id);
    if (stage === undefined) return state !== undefined;
    return state === stage;
  }

  if (e.startsWith('kills:')) {
    const { id, op, n } = parseCount(e.slice(6));
    return compare(ctx.kills[id] ?? 0, op, n);
  }

  if (e.startsWith('skill:')) {
    const { id, op, n } = parseCount(e.slice(6));
    return compare(ctx.skills.level(id), op, n);
  }

  if (e.startsWith('gold')) {
    const m = /^gold(>=|>|=)?(\d+)$/.exec(e);
    if (!m) throw new Error(`Ungültige Bedingung: ${e}`);
    return compare(ctx.inventory.gold, m[1] ?? '>=', Number(m[2]));
  }

  throw new Error(`Unbekannte Bedingung: ${e}`);
}

/**
 * Wendet Effekte auf den Zustand an.
 * @param {string[]} effects
 * @param {object} state GameState-Objekt
 * @returns {{ type: 'shop', name: string }[]} Aktionen für die Oberfläche
 */
export function applyEffects(effects, state) {
  const actions = [];
  for (const raw of effects ?? []) {
    const e = raw.trim();
    if (e.startsWith('flag:')) {
      const [key, value] = e.slice(5).split('=');
      state.world.set(key, value !== 'false');
    } else if (e.startsWith('item:')) {
      const m = /^item:([\w]+)([+-])(\d+)$/.exec(e);
      if (!m) throw new Error(`Ungültiger Effekt: ${raw}`);
      const n = Number(m[3]);
      if (m[2] === '+') state.inventory.add(m[1], n);
      else state.inventory.remove(m[1], n);
    } else if (e.startsWith('gold')) {
      const m = /^gold([+-])(\d+)$/.exec(e);
      if (!m) throw new Error(`Ungültiger Effekt: ${raw}`);
      const n = Number(m[2]);
      if (m[1] === '+') state.inventory.gold += n;
      else state.inventory.gold = Math.max(0, state.inventory.gold - n);
    } else if (e.startsWith('quest:start:')) {
      state.quests.start(e.slice(12));
    } else if (e.startsWith('quest:complete:')) {
      state.quests.complete(e.slice(15));
    } else if (e.startsWith('xp:')) {
      const m = /^xp:(\w+)\+(\d+)$/.exec(e);
      if (!m) throw new Error(`Ungültiger Effekt: ${raw}`);
      state.skills.addXp(m[1], Number(m[2]));
    } else if (e.startsWith('shop:')) {
      actions.push({ type: 'shop', name: e.slice(5) });
    } else {
      throw new Error(`Unbekannter Effekt: ${raw}`);
    }
  }
  return actions;
}

/** @returns {{ id: string, op: string, n: number }} */
function parseCount(s) {
  const m = /^([\w-]+?)(>=|>|=)?(\d+)?$/.exec(s);
  if (!m) throw new Error(`Ungültiger Ausdruck: ${s}`);
  return { id: m[1], op: m[2] ?? '>=', n: m[3] !== undefined ? Number(m[3]) : 1 };
}

function compare(value, op, n) {
  switch (op) {
    case '>=':
      return value >= n;
    case '>':
      return value > n;
    case '=':
      return value === n;
    default:
      return false;
  }
}
