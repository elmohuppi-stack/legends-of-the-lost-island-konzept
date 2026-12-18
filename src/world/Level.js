import { createTerrainMesh, heightAt } from './Terrain.js';
import { createProps } from './Props.js';
import { Chest } from './Chest.js';
import { Crates } from './Crates.js';
import { Goblin } from '../combat/Goblin.js';

/** Startpunkt des Spielers (in der flachen Zone). */
export const SPAWN = { x: 0, z: 0 };
/** Lager der Goblins (östlich vom Startpunkt, auf dem Gelände). */
export const CAMP = { x: 15, z: -11 };
export const CHEST_POS = { x: 10, z: 6 };

/**
 * Baut die Phase-1-Welt: Gelände, Props, Truhe, Kisten, Goblins.
 * Setzt außerdem alles nach dem Tod zurück.
 */
export class Level {
  /**
   * @param {object} deps
   * @param {import('three').Scene} deps.scene
   * @param {import('../engine/Physics.js').Physics} deps.physics
   */
  constructor({ scene, physics }) {
    this.scene = scene;
    this.groundAt = heightAt;

    scene.add(createTerrainMesh(100));

    const keepClear = [
      { x: SPAWN.x, z: SPAWN.z, radius: 12 },
      { x: CAMP.x, z: CAMP.z, radius: 9 },
      { x: CHEST_POS.x, z: CHEST_POS.z, radius: 3 },
    ];
    const { group, colliders } = createProps({ seed: 7, keepClear });
    scene.add(group);
    this.colliders = colliders;

    // Unsichtbarer Boden für Rapier, damit Kisten nicht durchfallen.
    physics.addBox(0, -0.5, 0, 60, 0.5, 60, false);

    this.chest = new Chest({
      scene,
      x: CHEST_POS.x,
      z: CHEST_POS.z,
      y: heightAt(CHEST_POS.x, CHEST_POS.z),
      yaw: -0.6,
    });

    this.crates = new Crates({
      scene,
      physics,
      positions: [
        { x: -3, z: 3 },
        { x: -3.9, z: 4.1 },
        { x: -2.2, z: 4.4 },
      ],
      groundAt: heightAt,
    });

    const goblinHomes = [
      { x: CAMP.x - 2, z: CAMP.z + 1 },
      { x: CAMP.x + 2, z: CAMP.z - 1 },
      { x: CAMP.x, z: CAMP.z + 3 },
    ];
    /** @type {Goblin[]} */
    this.goblins = goblinHomes.map(
      (home, i) =>
        new Goblin({
          id: `goblin-${i + 1}`,
          scene,
          home,
          groundAt: heightAt,
          colliders,
        }),
    );

    this.spawn = { x: SPAWN.x, z: SPAWN.z, groundY: heightAt(SPAWN.x, SPAWN.z) };
  }

  /** Alles auf den Startzustand zurücksetzen (nach Respawn). */
  reset() {
    for (const g of this.goblins) g.reset();
    this.crates.reset();
    this.chest.reset();
  }

  dispose() {
    this.crates.dispose();
  }
}
