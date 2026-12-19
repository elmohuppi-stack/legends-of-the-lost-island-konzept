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
import { Chest } from './Chest.js';
import { Crates } from './Crates.js';
import { Npc } from './Npc.js';
import { buildVillage } from './Village.js';
import { Enemy } from '../combat/Enemy.js';
import { AttackTokens } from '../combat/AttackTokens.js';
import { perceives } from '../combat/Perception.js';

/** Startpunkt des Spielers (ebene Zone östlich vom Dorf). */
export const SPAWN = { x: 0, z: 0 };
const ALARM_RANGE = 14;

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
   */
  constructor({ scene, physics, world, enemyData, state }) {
    this.scene = scene;
    this.groundAt = heightAt;
    this.world = world;
    this.state = state;
    this.enemyData = enemyData;

    scene.add(createTerrainMesh(200));
    scene.add(createWaterMesh());
    this.isWater = isWaterAt;

    const camp = world.camp;
    const keepClear = [
      { x: SPAWN.x, z: SPAWN.z, radius: 12 },
      { x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, radius: 16 },
      { x: HARBOR_CENTER.x, z: HARBOR_CENTER.z, radius: 16 },
      { x: camp.x, z: camp.z, radius: 10 },
      ...world.chests.map((c) => ({ x: c.x, z: c.z, radius: 3 })),
      ...world.pickups.map((p) => ({ x: p.x, z: p.z, radius: 2 })),
    ];
    const props = createProps({ seed: 7, keepClear });
    scene.add(props.group);
    this.colliders = [...props.colliders];

    const village = buildVillage(scene, VILLAGE_CENTER, heightAt);
    this.colliders.push(...village.colliders);
    const harbor = buildVillage(scene, HARBOR_CENTER, heightAt);
    this.colliders.push(...harbor.colliders);

    // Unsichtbarer Boden für Rapier.
    physics.addBox(0, -0.5, 0, 60, 0.5, 60, false);

    this.npcs = world.npcs.map((n) => new Npc({ ...n, scene, groundAt: heightAt }));

    this.chests = world.chests.map((c) =>
      Object.assign(new Chest({ scene, x: c.x, z: c.z, y: heightAt(c.x, c.z), yaw: c.yaw }), {
        id: c.id,
        lootId: c.loot,
      }),
    );

    this.pickups = world.pickups.map((p) => this.#createPickup(p, scene));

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

    this.tokens = new AttackTokens(2);
    /** @type {Enemy[]} */
    this.enemies = world.enemies.map(
      (e) =>
        new Enemy({
          id: e.id,
          type: e.type,
          config: enemyData[e.type],
          scene,
          home: { x: e.x, z: e.z },
          groundAt: heightAt,
          colliders: this.colliders,
          isWater: isWaterAt,
          onFlee: (enemy) => this.alarm(enemy),
        }),
    );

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
   * @returns {{ kind: 'npc'|'chest'|'pickup', id: string, x: number, z: number, reach: number, ref: any }[]}
   */
  interactables() {
    return [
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
   * @param {object} ctx
   * @param {{ x: number, z: number }} ctx.player
   * @param {boolean} ctx.playerDead
   * @param {{ sneaking: boolean, noisy: boolean }} ctx.stealth
   * @param {number} ctx.sneakMult
   */
  updateEnemies(dt, ctx) {
    for (const enemy of this.enemies) {
      if (!enemy.alive) {
        enemy.update(dt, {
          player: ctx.player,
          playerDead: ctx.playerDead,
          perceives: false,
          hasToken: false,
          releaseToken: (id) => this.tokens.release(id),
        });
        continue;
      }
      const dist = Math.hypot(ctx.player.x - enemy.x, ctx.player.z - enemy.z);
      const seen = !ctx.playerDead && perceives(enemy.config, dist, ctx.stealth, ctx.sneakMult);
      const wantsToken = seen && dist < enemy.config.range + 2;
      const hasToken = wantsToken ? this.tokens.request(enemy.id) : false;
      enemy.update(dt, {
        player: ctx.player,
        playerDead: ctx.playerDead,
        perceives: seen,
        hasToken,
        releaseToken: (id) => this.tokens.release(id),
      });
    }
    this.#separateEnemies();
  }

  /** Gegner schieben sich gegenseitig auseinander, damit sie nicht ineinander stehen. */
  #separateEnemies() {
    const MIN_GAP = 0.7;
    const live = this.enemies.filter((e) => e.alive && e.group.visible);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d === 0) {
          dx = 0.01;
          dz = 0;
          d = 0.01;
        }
        if (d >= MIN_GAP) continue;
        const push = (MIN_GAP - d) / 2;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
  }

  /** Gegner im Umkreis eines fliehenden Gegners alarmieren. @param {Enemy} source */
  alarm(source) {
    for (const other of this.enemies) {
      if (other === source || !other.alive) continue;
      if (Math.hypot(other.x - source.x, other.z - source.z) < ALARM_RANGE) other.alarm();
    }
  }

  /** Nach dem Tod des Spielers: lebende Gegner kehren zurück, besiegte bleiben besiegt. */
  onPlayerRespawn() {
    for (const enemy of this.enemies) {
      if (enemy.alive) enemy.reset();
    }
    this.tokens.clear();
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
