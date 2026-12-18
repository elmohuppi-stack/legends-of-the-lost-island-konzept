import * as THREE from 'three';
import { createSword, createAxe, createBow } from './Equipment.js';

const DEFAULT_COLOR = { helm: '#8a8f99', armor: '#7a4f2a', cape: '#2f6b3a', shield: '#8a5a2b' };

/**
 * Sichtbare Ausrüstung an einer Figur. Jedes Teil hängt an einem Socket:
 * Helm am Kopf, Rüstung am Torso, Umhang am Rücken, Schild und Bogen an der linken Hand,
 * Schwert oder Axt an der rechten Hand.
 */
export class Outfit {
  /**
   * @param {import('./ToyFigure.js').ToyFigure} figure
   */
  constructor(figure) {
    this.figure = figure;

    this.helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.5 }),
    );
    this.helm.position.y = 0.2;
    this.helm.castShadow = true;
    this.helm.visible = false;
    figure.head.add(this.helm);

    this.armor = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.6, 0.38),
      new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.6 }),
    );
    this.armor.position.y = 0.28;
    this.armor.castShadow = true;
    this.armor.visible = false;
    figure.torso.add(this.armor);

    this.cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.75, 0.03),
      new THREE.MeshStandardMaterial({ color: '#2f6b3a', roughness: 0.9, side: THREE.DoubleSide }),
    );
    this.cape.position.set(0, -0.3, -0.02);
    this.cape.castShadow = true;
    this.cape.visible = false;
    figure.back.add(this.cape);

    this.shield = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 }),
    );
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    this.shield.add(disc);
    const boss = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.5 }),
    );
    boss.position.z = 0.03;
    this.shield.add(boss);
    this.shield.position.set(0.05, -0.05, 0.08);
    this.shield.visible = false;
    figure.handL.add(this.shield);

    this.sword = createSword();
    this.axe = createAxe();
    this.bow = createBow();
    this.axe.visible = false;
    this.bow.visible = false;
    figure.handR.add(this.sword);
    figure.handR.add(this.axe);
    figure.handL.add(this.bow);
    this.bow.position.set(0, 0, 0.05);

    this.melee = 'sword';
    this.ranged = false;
  }

  /**
   * Ausrüstung aus dem Inventar anzeigen.
   * @param {Record<string, string | null>} equipped
   * @param {Record<string, any>} items
   */
  apply(equipped, items) {
    const colorOf = (slot) => items[equipped[slot]]?.color ?? DEFAULT_COLOR[slot];
    this.helm.visible = Boolean(equipped.helm);
    this.helm.material.color.set(colorOf('helm'));
    this.armor.visible = Boolean(equipped.armor);
    this.armor.material.color.set(colorOf('armor'));
    this.cape.visible = Boolean(equipped.cape);
    this.cape.material.color.set(colorOf('cape'));
    this.shield.children[0].material.color.set(colorOf('shield'));
    this.shieldAvailable = Boolean(equipped.shield);
    this.#refreshWeapons();
  }

  /**
   * Welche Waffe in der Hand ist.
   * @param {'sword'|'axe'|'fist'} melee
   * @param {boolean} ranged Bogen statt Nahkampf
   */
  setActive(melee, ranged) {
    this.melee = melee;
    this.ranged = ranged;
    this.#refreshWeapons();
  }

  #refreshWeapons() {
    this.sword.visible = !this.ranged && this.melee === 'sword';
    this.axe.visible = !this.ranged && this.melee === 'axe';
    this.bow.visible = this.ranged;
    this.shield.visible = !this.ranged && Boolean(this.shieldAvailable);
  }
}
