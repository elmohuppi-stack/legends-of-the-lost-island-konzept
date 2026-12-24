import * as THREE from 'three';
import { parseDungeon, CELL } from './DungeonLayout.js';
import { flagFor, gateOpen, trapState, onTrap } from './DungeonRules.js';
import { Chest } from '../world/Chest.js';
import { Enemy } from '../combat/Enemy.js';
import { EnemyGroup } from '../combat/EnemyGroup.js';
import { lineBlocked } from '../combat/Geometry.js';

export const WALL_HEIGHT = 3.5;
/** So viele Fackeln leuchten gleichzeitig: die nächsten zur Figur. */
const LIGHT_POOL = 5;

/**
 * Ein Innenraum mit Wänden, Fallen, Türen, Hebeln, Truhen und Gegnern.
 * Bietet dieselbe Schnittstelle wie Level, damit Spieler, Kamera und Kampf beides nutzen.
 * Der Boden ist überall eben (Höhe 0).
 */
export class Dungeon {
  /**
   * @param {object} deps
   * @param {THREE.Scene} deps.scene
   * @param {Record<string, any>} deps.def Eintrag aus dungeons.json
   * @param {Record<string, any>} deps.enemyData
   * @param {import('../gameplay/GameState.js').GameState} deps.state
   */
  constructor({ scene, def, enemyData, state }) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.theme = def.theme;
    this.state = state;
    this.layout = parseDungeon(def);
    this.root = new THREE.Group();
    scene.add(this.root);

    this.groundAt = () => 0;
    this.isWater = () => false;
    this.npcs = [];
    this.time = 0;

    const { layout } = this;
    this.colliders = [...layout.walls];
    // Blick beim Eintreten: nach Norden, vom Eingang weg.
    // Eine Zelle vor der Tür, damit die Kamera hinter der Figur Platz hat.
    this.spawn = { x: layout.start.x, z: layout.start.z - CELL, groundY: 0, yaw: Math.PI };

    this.#buildShell();
    this.doors = layout.doors.map((d) => this.#createBarrier(d, '#6b4320', false));
    this.gates = layout.gates.map((g) => this.#createBarrier(g, '#3a3f47', true));
    this.levers = layout.levers.map((l) => this.#createLever(l));
    this.keys = layout.keys.map((k) => this.#createKey(k));
    this.traps = layout.traps.map((t) => this.#createTrap(t));
    this.#createTorches();

    this.chests = layout.chests.map((c) => {
      const chest = new Chest({ scene: this.root, x: c.x, z: c.z, y: 0 });
      return Object.assign(chest, { id: c.id, lootId: c.loot, afterBoss: c.afterBoss });
    });

    this.enemies = layout.enemies.map(
      (e) =>
        new Enemy({
          id: e.id,
          type: e.type,
          config: enemyData[e.type],
          scene: this.root,
          home: { x: e.x, z: e.z },
          groundAt: this.groundAt,
          colliders: this.colliders,
          onFlee: (enemy) => this.group.alarm(enemy),
        }),
    );
    this.group = new EnemyGroup(this.enemies, {
      canSee: (enemy, player) => !lineBlocked(enemy, player, this.colliders),
    });

    this.#restore();
  }

  get bossDefeated() {
    return this.enemies.find((e) => e.id === this.layout.bossId)?.alive === false;
  }

  /** Stand aus den Weltflags: Besiegte, geöffnete Truhen und Türen, gezogene Hebel. */
  #restore() {
    const world = this.state.world;
    for (const enemy of this.enemies) {
      if (world.get(flagFor.enemy(enemy.id))) enemy.markDefeated();
    }
    for (const chest of this.chests) {
      if (!world.get(flagFor.chest(chest.id))) continue;
      chest.opened = true;
      chest.openProgress = 1;
      chest.lidPivot.rotation.x = -1.9;
    }
    for (const door of this.doors) {
      if (world.get(flagFor.door(door.id))) this.#open(door, true);
    }
    this.gates.forEach((gate, i) => {
      if (gateOpen(this.layout, i, world)) this.#open(gate, true);
    });
    for (const lever of this.levers) {
      if (world.get(flagFor.lever(lever.id))) lever.arm.rotation.z = -0.7;
    }
    for (const key of this.keys) key.mesh.visible = !world.get(flagFor.key(key.id));
  }

  /** @param {number} index */
  openGate(index) {
    this.#open(this.gates[index]);
  }

  /** @param {string} id */
  openDoor(id) {
    const door = this.doors.find((d) => d.id === id);
    if (door) this.#open(door);
  }

  /** @param {string} id */
  setLever(id) {
    const lever = this.levers.find((l) => l.id === id);
    if (lever) lever.arm.rotation.z = -0.7;
  }

  /** @param {string} id */
  hideKey(id) {
    const key = this.keys.find((k) => k.id === id);
    if (key) key.mesh.visible = false;
  }

  /** Türen und Tore geben den Weg frei und versinken im Boden. */
  #open(barrier, instant = false) {
    if (barrier.open) return;
    barrier.open = true;
    const i = this.colliders.indexOf(barrier.box);
    if (i >= 0) this.colliders.splice(i, 1);
    if (instant) barrier.mesh.position.y = -WALL_HEIGHT;
  }

  /** @returns {{ kind: string, id: string, x: number, z: number, reach: number, ref: any }[]} */
  interactables() {
    const item = (kind, ref, reach) => ({ kind, id: ref.id, x: ref.x, z: ref.z, reach, ref });
    return [
      {
        kind: 'exit',
        id: this.id,
        x: this.layout.start.x,
        z: this.layout.start.z + CELL / 2,
        reach: 1.8,
        ref: this,
      },
      ...this.chests.map((c) => item('chest', c, 2.2)),
      ...this.keys.filter((k) => k.mesh.visible).map((k) => item('key', k, 1.8)),
      ...this.levers
        .filter((l) => !this.state.world.get(flagFor.lever(l.id)))
        .map((l) => item('lever', l, 2.2)),
      ...this.doors.filter((d) => !d.open).map((d) => item('door', d, 2.8)),
    ];
  }

  updateEnemies(dt, ctx) {
    this.group.update(dt, ctx);
  }

  /** Lebende Gegner zurück auf ihre Plätze (Betreten und nach dem Tod der Figur). */
  onPlayerRespawn() {
    this.group.reset();
  }

  /**
   * Fallen, Türen, Schlüssel und Licht weiterbewegen.
   * @param {number} dt
   * @param {{ x: number, y: number, z: number }} player
   * @returns {{ damage: number, x: number, z: number } | null} Falle, die gerade trifft
   */
  update(dt, player) {
    this.time += dt;
    const config = this.def.traps;
    let hit = null;
    for (const trap of this.traps) {
      const { phase, cycle } = trapState(this.time, trap, config);
      const height = phase === 'up' ? 1 : phase === 'warn' ? 0.25 : 0;
      trap.height += (height - trap.height) * (1 - Math.exp(-25 * dt));
      trap.spikes.scale.y = Math.max(0.001, trap.height);
      trap.spikes.visible = trap.height > 0.02;
      // Jeder Durchlauf trifft höchstens einmal.
      if (phase === 'up' && trap.lastHit !== cycle && onTrap(trap, player)) {
        trap.lastHit = cycle;
        hit = { damage: config.damage, x: trap.x, z: trap.z };
      }
    }
    for (const barrier of [...this.doors, ...this.gates]) {
      if (!barrier.open) continue;
      barrier.mesh.position.y = Math.max(-WALL_HEIGHT, barrier.mesh.position.y - 2.5 * dt);
    }
    for (const key of this.keys) key.mesh.rotation.y += dt * 2;
    this.#moveLights(player);
    return hit;
  }

  /** Die Lichtquellen wandern zu den Fackeln, die der Figur am nächsten sind. */
  #moveLights(player) {
    const dist = (t) => (t.x - player.x) ** 2 + (t.z - player.z) ** 2;
    const near = [...this.layout.torches].sort((a, b) => dist(a) - dist(b));
    this.lights.forEach((light, i) => {
      const t = near[i];
      light.intensity = t ? 14 + Math.sin(this.time * 9 + i * 2.1) * 1.5 : 0;
      if (t) light.position.set(t.x, 2.1, t.z);
    });
  }

  #mesh(geometry, material, x, y, z, parent = this.root) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  /** Boden und Wände. */
  #buildShell() {
    const { cols, rows, walls } = this.layout;
    const floor = this.#mesh(
      new THREE.PlaneGeometry(cols * CELL, rows * CELL),
      new THREE.MeshStandardMaterial({ color: this.theme.floor, roughness: 0.95 }),
      0,
      0,
      0,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
      walls.length,
    );
    const matrix = new THREE.Matrix4();
    const base = new THREE.Color(this.theme.wall);
    walls.forEach((w, i) => {
      matrix.makeScale(w.hw * 2, WALL_HEIGHT, w.hd * 2).setPosition(w.x, WALL_HEIGHT / 2, w.z);
      mesh.setMatrixAt(i, matrix);
      // Leicht wechselnde Helligkeit, damit die Blöcke als Mauerwerk lesbar sind.
      mesh.setColorAt(i, base.clone().multiplyScalar(0.85 + ((i * 7) % 5) * 0.07));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    // Helle Türöffnung am Eingang, damit der Ausgang erkennbar ist.
    const { x, z } = this.layout.start;
    this.#mesh(
      new THREE.PlaneGeometry(1.6, 2.4),
      new THREE.MeshBasicMaterial({ color: '#cfe8ff' }),
      x,
      1.2,
      z + CELL / 2 - 0.02,
    ).rotation.y = Math.PI;
  }

  /** Verschlossene Tür (Holz) oder Gittertor (Eisenstäbe). */
  #createBarrier(def, color, bars) {
    const { box } = def;
    const group = new THREE.Group();
    group.position.set(box.x, 0, box.z);
    this.root.add(group);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.3 });
    const alongX = box.hw >= box.hd;
    const width = 2 * Math.max(box.hw, box.hd);
    const slab = (w, h, x, y) => {
      const mesh = this.#mesh(
        new THREE.BoxGeometry(alongX ? w : 0.3, h, alongX ? 0.3 : w),
        material,
        alongX ? x : 0,
        y,
        alongX ? 0 : x,
        group,
      );
      mesh.castShadow = true;
    };
    if (bars) {
      for (let x = -width / 2 + 0.25; x < width / 2; x += 0.5) slab(0.12, WALL_HEIGHT, x, 1.75);
      slab(width, 0.15, 0, 2.6);
      slab(width, 0.15, 0, 0.8);
    } else {
      slab(width, WALL_HEIGHT, 0, WALL_HEIGHT / 2);
      const lock = new THREE.MeshStandardMaterial({ color: '#e8c24a', metalness: 0.7 });
      const size = new THREE.BoxGeometry(alongX ? 0.35 : 0.45, 0.45, alongX ? 0.45 : 0.35);
      this.#mesh(size, lock, 0, 1.3, 0, group);
    }
    this.colliders.push(box);
    return { id: def.id, x: box.x, z: box.z, box, mesh: group, open: false };
  }

  #createLever(def) {
    const stone = new THREE.MeshStandardMaterial({ color: '#4a4f58', roughness: 0.8 });
    this.#mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), stone, def.x, 0.25, def.z);
    const arm = new THREE.Group();
    arm.position.set(def.x, 0.5, def.z);
    arm.rotation.z = 0.7;
    this.root.add(arm);
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a2b' });
    this.#mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), wood, 0, 0.4, 0, arm);
    const knob = new THREE.MeshStandardMaterial({ color: '#d64541', emissive: '#401010' });
    this.#mesh(new THREE.SphereGeometry(0.12, 8, 6), knob, 0, 0.85, 0, arm);
    return { id: def.id, x: def.x, z: def.z, opens: def.opens, arm };
  }

  #createKey(def) {
    const gold = new THREE.MeshStandardMaterial({
      color: '#ffd54a',
      emissive: '#6a4a00',
      metalness: 0.6,
      roughness: 0.3,
    });
    const group = new THREE.Group();
    group.position.set(def.x, 0.8, def.z);
    this.root.add(group);
    this.#mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 16), gold, 0, 0.2, 0, group);
    this.#mesh(new THREE.BoxGeometry(0.07, 0.45, 0.07), gold, 0, -0.18, 0, group);
    this.#mesh(new THREE.BoxGeometry(0.18, 0.07, 0.07), gold, 0.08, -0.36, 0, group);
    return { id: def.id, item: def.item, x: def.x, z: def.z, mesh: group };
  }

  /** Bodenplatte mit Stacheln oder Flammen, die regelmäßig hochfahren. */
  #createTrap(def) {
    const flames = this.def.traps.style === 'flames';
    const plate = new THREE.MeshStandardMaterial({ color: '#2b2724', roughness: 0.7 });
    this.#mesh(new THREE.BoxGeometry(CELL * 0.92, 0.04, CELL * 0.92), plate, def.x, 0.02, def.z);
    const material = flames
      ? new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.85 })
      : new THREE.MeshStandardMaterial({ color: '#c3cad3', metalness: 0.6, roughness: 0.35 });
    const geometry = new THREE.ConeGeometry(flames ? 0.24 : 0.12, flames ? 1.4 : 0.8, 6);
    geometry.translate(0, flames ? 0.7 : 0.4, 0);
    const spikes = new THREE.InstancedMesh(geometry, material, 16);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) {
      matrix.setPosition(((i % 4) - 1.5) * 0.55, 0, (Math.floor(i / 4) - 1.5) * 0.55);
      spikes.setMatrixAt(i, matrix);
    }
    spikes.position.set(def.x, 0, def.z);
    spikes.visible = false;
    this.root.add(spikes);
    return { x: def.x, z: def.z, offset: def.offset, spikes, height: 0, lastHit: -1 };
  }

  #createTorches() {
    const wood = new THREE.MeshStandardMaterial({ color: '#5a3b22' });
    const fire = new THREE.MeshBasicMaterial({ color: '#ffb347' });
    const stick = new THREE.CylinderGeometry(0.06, 0.08, 1.4, 6);
    const flame = new THREE.ConeGeometry(0.16, 0.4, 7);
    for (const t of this.layout.torches) {
      this.#mesh(stick, wood, t.x, 0.7, t.z);
      this.#mesh(flame, fire, t.x, 1.6, t.z);
    }
    this.lights = Array.from({ length: LIGHT_POOL }, () => {
      const light = new THREE.PointLight('#ffa24a', 0, 16, 1.4);
      this.root.add(light);
      return light;
    });
  }
}
