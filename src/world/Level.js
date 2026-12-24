import * as THREE from 'three';
import {
  createTerrainMesh,
  createWaterMesh,
  heightAt,
  isWaterAt,
  VILLAGE_CENTER,
  HARBOR_CENTER,
} from './Terrain.js';
import { createProps } from './Props.js';
import { Grass } from './Grass.js';
import { Wildlife } from './Wildlife.js';
import { Chest } from './Chest.js';
import { Crates } from './Crates.js';
import { Npc } from './Npc.js';
import { buildVillage } from './Village.js';
import { buildEntrance } from '../dungeons/Entrances.js';
import { Enemy } from '../combat/Enemy.js';
import { EnemyGroup } from '../combat/EnemyGroup.js';

/** Startpunkt des Spielers (ebene Zone östlich vom Dorf). */
export const SPAWN = { x: 0, z: 0 };

/**
 * Welt von Phase 2: Gelände, Dorf, Dorfbewohner, Truhen, Erzbrocken, Pilze, Gegner.
 * Alle Platzierungen stehen in data/world.json. Zustand (geöffnet, besiegt, eingesammelt)
 * kommt aus den Weltflags des GameState.
 */
export class Level {
  /**
   * @param {object} deps
   * @param {THREE.Scene} deps.scene
   * @param {import('../engine/Physics.js').Physics} deps.physics
   * @param {Record<string, any>} deps.world Inhalt von world.json
   * @param {Record<string, any>} deps.enemyData Inhalt von enemies.json
   * @param {import('../gameplay/GameState.js').GameState} deps.state
   * @param {Record<string, any>[]} [deps.dungeons] Einträge aus dungeons.json
   */
  constructor({ scene, physics, world, enemyData, state, dungeons = [] }) {
    /** Alles Sichtbare der Insel; in einem Dungeon wird die Gruppe ausgeblendet. */
    this.root = new THREE.Group();
    scene.add(this.root);
    this.groundAt = heightAt;
    this.world = world;
    this.state = state;
    this.enemyData = enemyData;

    this.root.add(createTerrainMesh(200));
    this.root.add(createWaterMesh());
    this.isWater = isWaterAt;

    const camp = world.camp;
    const keepClear = [
      { x: SPAWN.x, z: SPAWN.z, radius: 12 },
      { x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, radius: 16 },
      { x: HARBOR_CENTER.x, z: HARBOR_CENTER.z, radius: 16 },
      { x: camp.x, z: camp.z, radius: 10 },
      ...dungeons.map((d) => ({ x: d.entrance.x, z: d.entrance.z, radius: 6 })),
      ...world.chests.map((c) => ({ x: c.x, z: c.z, radius: 3 })),
      ...world.pickups.map((p) => ({ x: p.x, z: p.z, radius: 2 })),
      ...world.enemies.map((e) => ({ x: e.x, z: e.z, radius: 3 })),
    ];
    const props = createProps({ seed: 7, keepClear });
    this.root.add(props.group);
    this.colliders = [...props.colliders];

    const village = buildVillage(this.root, VILLAGE_CENTER, heightAt);
    this.colliders.push(...village.colliders);
    const harbor = buildVillage(this.root, HARBOR_CENTER, heightAt);
    this.colliders.push(...harbor.colliders);

    this.villages = [village, harbor];

    // Wiese und Tierwelt: nur Optik, ohne Kollision.
    this.grass = new Grass([...village.colliders, ...harbor.colliders]);
    this.wildlife = new Wildlife([...village.chimneys, ...harbor.chimneys]);
    this.root.add(this.grass.group, this.wildlife.group);

    // Unsichtbarer Boden für Rapier.
    physics.addBox(0, -0.5, 0, 60, 0.5, 60, false);

    this.npcs = world.npcs.map((n) => new Npc({ ...n, scene: this.root, groundAt: heightAt }));

    this.chests = world.chests.map((c) =>
      Object.assign(
        new Chest({ scene: this.root, x: c.x, z: c.z, y: heightAt(c.x, c.z), yaw: c.yaw }),
        {
          id: c.id,
          lootId: c.loot,
        },
      ),
    );

    this.pickups = world.pickups.map((p) => this.#createPickup(p, this.root));

    this.crates = new Crates({
      scene: this.root,
      physics,
      positions: [
        { x: -3, z: 3 },
        { x: -3.9, z: 4.1 },
        { x: -2.2, z: 4.4 },
      ],
      groundAt: heightAt,
    });

    /** @type {Enemy[]} */
    this.enemies = world.enemies.map(
      (e) =>
        new Enemy({
          id: e.id,
          type: e.type,
          config: enemyData[e.type],
          scene: this.root,
          home: { x: e.x, z: e.z },
          groundAt: heightAt,
          colliders: this.colliders,
          isWater: isWaterAt,
          onFlee: (enemy) => this.group.alarm(enemy),
        }),
    );

    this.group = new EnemyGroup(this.enemies);

    // Eingänge zu den Dungeons.
    this.entrances = dungeons.map((d) => {
      const built = buildEntrance(d.entrance, heightAt);
      this.root.add(built.group);
      this.colliders.push(...built.colliders);
      return { id: d.id, label: d.enterLabel, ...built.door };
    });

    this.spawn = { x: SPAWN.x, z: SPAWN.z, groundY: heightAt(SPAWN.x, SPAWN.z) };
    this.restoreWorld();
  }

  /** Gegner, Truhen und Pilze/Erz entsprechend den Weltflags setzen (nach Laden). */
  restoreWorld() {
    for (const enemy of this.enemies) {
      if (this.state.world.get(`defeated:${enemy.id}`)) enemy.markDefeated();
    }
    for (const chest of this.chests) {
      if (this.state.world.get(`chest:${chest.id}`)) {
        chest.opened = true;
        chest.openProgress = 1;
        chest.lidPivot.rotation.x = -1.9;
      }
    }
    for (const pickup of this.pickups) {
      pickup.mesh.visible = !this.state.world.get(`taken:${pickup.id}`);
    }
  }

  /**
   * Alle Dinge, mit denen der Spieler per E etwas tun kann.
   * @returns {{ kind: 'entrance'|'npc'|'chest'|'pickup', id: string, x: number, z: number, reach: number, ref: any }[]}
   */
  interactables() {
    return [
      ...this.entrances.map((e) => ({
        kind: 'entrance',
        id: e.id,
        x: e.x,
        z: e.z,
        reach: 2.6,
        ref: e,
      })),
      ...this.npcs.map((n) => ({ kind: 'npc', id: n.id, x: n.x, z: n.z, reach: 2.6, ref: n })),
      ...this.chests.map((c) => ({ kind: 'chest', id: c.id, x: c.x, z: c.z, reach: 2.2, ref: c })),
      ...this.pickups
        .filter((p) => p.mesh.visible)
        .map((p) => ({ kind: 'pickup', id: p.id, x: p.x, z: p.z, reach: 1.8, ref: p })),
    ];
  }

  /**
   * Gegner wahrnehmen lassen, Angriffe takten und sie ticken lassen.
   * @param {number} dt
   * @param {Parameters<EnemyGroup['update']>[1]} ctx
   */
  updateEnemies(dt, ctx) {
    this.group.update(dt, ctx);
  }

  /**
   * Gras um die Figur nachführen und Tiere bewegen.
   * @param {number} dt
   * @param {{ focus: { x: number, z: number }, night: number }} ctx
   */
  updateNature(dt, ctx) {
    this.grass.update(ctx.focus);
    this.wildlife.update(dt, ctx);
    for (const village of this.villages) village.setNight(ctx.night);
  }

  /** Nach dem Tod des Spielers: lebende Gegner kehren zurück, besiegte bleiben besiegt. */
  onPlayerRespawn() {
    this.group.reset();
    this.crates.reset();
  }

  /** Erz- oder Pilz-Fundort eingesammelt: ausblenden. @param {string} id */
  takePickup(id) {
    const p = this.pickups.find((x) => x.id === id);
    if (p) p.mesh.visible = false;
  }

  /** @param {string} enemyId */
  getEnemy(enemyId) {
    return this.enemies.find((e) => e.id === enemyId);
  }

  /** Sind alle Lagergoblins besiegt? */
  campDefeated() {
    const ids = this.world.camp_goblins ?? [];
    return ids.every((id) => this.getEnemy(id)?.alive === false);
  }

  #createPickup(p, scene) {
    const group = new THREE.Group();
    if (p.item === 'pilz') {
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 0.18, 6),
        new THREE.MeshStandardMaterial({ color: '#f2ecd8' }),
      );
      stem.position.y = 0.09;
      group.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#e0a030', roughness: 0.7 }),
      );
      cap.position.y = 0.18;
      group.add(cap);
    } else {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: '#8a3f2e', roughness: 0.6, flatShading: true }),
      );
      rock.position.y = 0.2;
      rock.castShadow = true;
      group.add(rock);
    }
    group.position.set(p.x, heightAt(p.x, p.z), p.z);
    scene.add(group);
    return { id: p.id, item: p.item, x: p.x, z: p.z, mesh: group };
  }

  dispose() {
    this.crates.dispose();
  }
}
