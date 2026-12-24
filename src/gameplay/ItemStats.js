/**
 * Werte von Ausrüstung: wie viel Schaden, Schutz und Blockwirkung sie bringt.
 * Kampf und Inventaranzeige rechnen beide hiermit. Reine Logik.
 */
import { COMBO_MULT, MOVES, WEAPON_BLOCK } from '../combat/Moves.js';
import { slotFor } from './Inventory.js';

const ARMOR_PER_POINT = 0.04;
const MAX_ARMOR_REDUCTION = 0.4;
const MAX_BLOCK = 0.9;
/** Nahkampfschaden ohne Waffe. */
const FIST_DAMAGE = 4;

/** Anteil des Schadens, den die Rüstung abfängt (0 bis 0.4). */
export function armorReduction(points) {
  return Math.min(MAX_ARMOR_REDUCTION, points * ARMOR_PER_POINT);
}

/** Anteil des Schadens, den ein Block abfängt. `shield` ist null ohne Schild. */
export function blockReduction(shield, bonus = 0) {
  return Math.min(MAX_BLOCK, (shield ?? WEAPON_BLOCK) + bonus);
}

const percent = (x) => Math.round(x * 100);
const hit = (base, mult) => Math.max(1, Math.round(base * mult));

/**
 * Was die Figur mit ihrer jetzigen Ausrüstung und ihren Fertigkeiten erreicht.
 * @param {import('./Inventory.js').Inventory} inv
 * @param {import('./Skills.js').Skills} skills
 */
export function combatTotals(inv, skills) {
  const melee = inv.meleeDamage() * skills.oneHandedMult();
  const shield = inv.equipped.shield ? inv.blockValue() : null;
  return {
    combo: COMBO_MULT.map((m) => hit(melee, m)),
    heavy: hit(melee, MOVES.heavy.mult),
    ranged: inv.equipped.ranged ? hit(inv.rangedDamage() * skills.bowMult(), 1) : null,
    armor: inv.armorValue(),
    armorPercent: percent(armorReduction(inv.armorValue())),
    blockPercent: percent(blockReduction(shield, skills.blockBonus())),
    hasShield: shield !== null,
  };
}

/**
 * Kurze Wertangabe eines Gegenstands, z. B. „Schaden 12“. Leer, wenn er keine Werte hat.
 * @param {any} def Eintrag aus items.json
 */
export function statText(def) {
  if (def.damage) return `Schaden ${def.damage}${def.weapon === 'axe' ? ' · langsam' : ''}`;
  if (def.armor) return `Rüstung ${def.armor}`;
  if (def.block) return `Block ${percent(def.block)} %`;
  if (def.heal) return `Heilt ${def.heal}`;
  return '';
}

/**
 * Unterschied zum angelegten Gegenstand im selben Platz. Positiv ist besser.
 * @param {string} id
 * @param {import('./Inventory.js').Inventory} inv
 * @returns {{ diff: number, unit: string } | null} null, wenn es keine Ausrüstung ist
 */
export function compareToEquipped(id, inv) {
  const def = inv.item(id);
  const slot = slotFor(def);
  if (!slot) return null;
  const current = inv.equipped[slot] ? inv.item(inv.equipped[slot]) : null;
  if (slot === 'melee') {
    return { diff: def.damage - (current?.damage ?? FIST_DAMAGE), unit: 'Schaden' };
  }
  if (slot === 'ranged') return { diff: def.damage - (current?.damage ?? 0), unit: 'Schaden' };
  if (slot === 'shield') {
    // Ohne Schild blockt die Waffe.
    const before = blockReduction(current?.block ?? null);
    return { diff: percent(blockReduction(def.block)) - percent(before), unit: '% Block' };
  }
  return { diff: (def.armor ?? 0) - (current?.armor ?? 0), unit: 'Rüstung' };
}
