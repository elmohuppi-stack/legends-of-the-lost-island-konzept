import * as THREE from 'three';

/** So lange bleibt eine Zahl stehen (Sekunden), passend zur Animation in style.css. */
const LIFETIME = 0.9;

/** Schadenszahlen und Kampfmeldungen, die an der Stelle des Treffers aufsteigen. */
export class DamageNumbers {
  /** @param {HTMLElement} container */
  constructor(container) {
    this.container = container;
    /** @type {{ el: HTMLElement, pos: THREE.Vector3, age: number }[]} */
    this.items = [];
    this.point = new THREE.Vector3();
  }

  /**
   * @param {{ x: number, y: number, z: number }} at Weltposition
   * @param {string | number} text
   * @param {'hit' | 'heavy' | 'hurt' | 'block'} kind
   */
  spawn(at, text, kind) {
    const el = document.createElement('div');
    el.className = 'damage-number';
    // Der innere Teil animiert, der äußere wird jedes Bild neu platziert.
    const label = document.createElement('span');
    label.className = kind;
    label.textContent = String(text);
    el.append(label);
    el.hidden = true;
    this.container.append(el);
    // Leicht versetzt, damit sich schnelle Treffer nicht verdecken.
    const side = (Math.random() - 0.5) * 0.6;
    this.items.push({ el, pos: new THREE.Vector3(at.x + side, at.y, at.z), age: 0 });
  }

  /**
   * @param {number} dt
   * @param {THREE.Camera} camera
   * @param {boolean} visible false, solange ein Menü offen ist
   */
  update(dt, camera, visible) {
    this.items = this.items.filter((item) => {
      if (visible) item.age += dt;
      if (item.age >= LIFETIME) {
        item.el.remove();
        return false;
      }
      const p = this.point.copy(item.pos).project(camera);
      item.el.hidden = !visible || p.z > 1;
      item.el.style.left = `${(p.x + 1) * 50}%`;
      item.el.style.top = `${(1 - p.y) * 50}%`;
      return true;
    });
  }
}
