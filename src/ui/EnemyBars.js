import * as THREE from 'three';

/** Weiter entfernte Gegner bekommen keine Anzeige. */
const SHOW_RANGE = 20;
/** Höhe der Anzeige über den Füßen, bei Figurengröße 1. */
const HEAD_HEIGHT = 1.85;
const FIGHTING = new Set(['alert', 'chase', 'attack', 'hurt', 'flee']);

/**
 * Wer eine Lebensanzeige bekommt: lebende Gegner in der Nähe, die anvisiert,
 * verletzt oder im Kampf sind.
 * @param {{ x: number, z: number, alive: boolean, hpRatio: number, state: string }} enemy
 * @param {{ x: number, z: number }} player
 * @param {object | null} target
 */
export function showsBar(enemy, player, target) {
  if (!enemy.alive) return false;
  if (Math.hypot(enemy.x - player.x, enemy.z - player.z) > SHOW_RANGE) return false;
  return enemy === target || enemy.hpRatio < 1 || FIGHTING.has(enemy.state);
}

/** Name und Lebensbalken über den Köpfen der Gegner. */
export class EnemyBars {
  /** @param {HTMLElement} container */
  constructor(container) {
    this.container = container;
    /** @type {Map<import('../combat/Enemy.js').Enemy, { el: HTMLElement, fill: HTMLElement }>} */
    this.bars = new Map();
    this.point = new THREE.Vector3();
  }

  /**
   * @param {object} opts
   * @param {import('../combat/Enemy.js').Enemy[]} opts.enemies
   * @param {{ x: number, z: number }} opts.player
   * @param {import('../combat/Enemy.js').Enemy | null} opts.target
   * @param {THREE.Camera} opts.camera
   */
  update({ enemies, player, target, camera }) {
    camera.updateMatrixWorld();
    const seen = new Set();
    for (const enemy of enemies) {
      if (!showsBar(enemy, player, target)) continue;
      const y = enemy.y + HEAD_HEIGHT * enemy.config.scale;
      const p = this.point.set(enemy.x, y, enemy.z).project(camera);
      // Hinter der Kamera oder außerhalb des Bildes.
      if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
      seen.add(enemy);
      const bar = this.bars.get(enemy) ?? this.#create(enemy);
      bar.el.style.left = `${(p.x + 1) * 50}%`;
      bar.el.style.top = `${(1 - p.y) * 50}%`;
      bar.el.classList.toggle('target', enemy === target);
      bar.fill.style.width = `${enemy.hpRatio * 100}%`;
    }
    for (const [enemy, bar] of this.bars) {
      if (seen.has(enemy)) continue;
      bar.el.remove();
      this.bars.delete(enemy);
    }
  }

  #create(enemy) {
    const el = document.createElement('div');
    el.className = 'enemy-bar';
    const name = document.createElement('span');
    name.textContent = enemy.name;
    const track = document.createElement('div');
    track.className = 'bar hp';
    const fill = document.createElement('div');
    track.append(fill);
    el.append(name, track);
    this.container.append(el);
    const bar = { el, fill };
    this.bars.set(enemy, bar);
    return bar;
  }
}
