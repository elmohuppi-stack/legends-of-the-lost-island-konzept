import * as THREE from 'three';
import { ToyFigure } from '../characters/ToyFigure.js';
import { pushOutOfCircles } from './Geometry.js';
import { decideNext, ATTACK_DURATION, ATTACK_HIT_START, ATTACK_HIT_END } from './GoblinAI.js';

export const GOBLIN_RADIUS = 0.3;
const MAX_HP = 30;
const CHASE_SPEED = 3.0;
const RETURN_SPEED = 2.2;
const WANDER_SPEED = 0.8;
const ATTACK_COOLDOWN = 1.6;
const ATTACK_DAMAGE = 10;
const ATTACK_RANGE = 1.7;
const ATTACK_ARC = 120;
const STAGGER_TIME = 0.35;
const CORPSE_TIME = 5;

/**
 * Goblin mit Zustandsautomat (siehe GoblinAI.js). Eine Instanz pro Gegner.
 */
export class Goblin {
  /**
   * @param {object} opts
   * @param {string} opts.id
   * @param {THREE.Scene} opts.scene
   * @param {{ x: number, z: number }} opts.home Startposition, auch Rückkehrpunkt
   * @param {(x: number, z: number) => number} opts.groundAt
   * @param {{ x: number, z: number, r: number }[]} opts.colliders
   */
  constructor({ id, scene, home, groundAt, colliders }) {
    this.id = id;
    this.scene = scene;
    this.home = { x: home.x, z: home.z };
    this.groundAt = groundAt;
    this.colliders = colliders;

    this.figure = new ToyFigure(
      { skin: '#7bbf4a', tunic: '#6b4a2b', pants: '#3d2c1d', hair: '#2a2a1a' },
      { scale: 0.85, ears: true },
    );
    this.club = this.#createClub();
    this.figure.attachRightHand(this.club);

    this.group = new THREE.Group();
    this.group.add(this.figure.root);
    scene.add(this.group);

    this.maxHp = MAX_HP;
    this.x = home.x;
    this.z = home.z;
    this.y = groundAt(home.x, home.z);
    this.yaw = 0;
    this.wanderTarget = { x: home.x, z: home.z };
    this.wanderTimer = 0;
    this.reset();
  }

  /** @returns {{ x: number, y: number, z: number }} */
  get position() {
    return { x: this.x, y: this.y, z: this.z };
  }

  get alive() {
    return this.hp > 0;
  }

  reset() {
    this.hp = this.maxHp;
    this.state = /** @type {import('./GoblinAI.js').GoblinState} */ ('idle');
    this.stateTime = 0;
    this.cooldown = 0;
    this.staggerTimer = 0;
    this.corpseTimer = 0;
    this.attackId = 0;
    this.x = this.home.x;
    this.z = this.home.z;
    this.y = this.groundAt(this.x, this.z);
    this.yaw = 0;
    this.group.visible = true;
    this.figure.root.rotation.x = 0;
    this.#place();
  }

  /**
   * @param {number} amount
   * @param {{ x: number, z: number }} from
   * @returns {number} Schaden, der tatsächlich angekommen ist
   */
  takeDamage(amount, from) {
    if (!this.alive) return 0;
    this.hp = Math.max(0, this.hp - amount);
    this.staggerTimer = this.state === 'attack' ? 0 : STAGGER_TIME;
    if (this.alive && this.state !== 'attack') {
      // Rückstoß in Gegenrichtung des Angreifers.
      const dx = this.x - from.x;
      const dz = this.z - from.z;
      const d = Math.hypot(dx, dz) || 1;
      this.x += (dx / d) * 0.3;
      this.z += (dz / d) * 0.3;
    }
    return amount;
  }

  /**
   * Schlag-Fenster des Goblins, sonst null.
   * @returns {{ x: number, z: number, facing: { x: number, z: number }, range: number, arc: number, damage: number } | null}
   */
  activeHitbox() {
    if (this.state !== 'attack') return null;
    if (this.stateTime < ATTACK_HIT_START || this.stateTime > ATTACK_HIT_END) return null;
    return {
      x: this.x,
      z: this.z,
      facing: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) },
      range: ATTACK_RANGE,
      arc: ATTACK_ARC,
      damage: ATTACK_DAMAGE,
    };
  }

  /**
   * @param {number} dt
   * @param {object} ctx
   * @param {{ x: number, z: number }} ctx.player
   * @param {boolean} ctx.playerDead
   */
  update(dt, ctx) {
    if (!this.group.visible) return;
    if (!this.alive) {
      this.corpseTimer += dt;
      if (this.state !== 'dead') this.#setState('dead');
      this.figure.setPose('dead');
      this.figure.update(dt);
      if (this.corpseTimer > CORPSE_TIME) this.group.visible = false;
      this.#place();
      return;
    }

    this.stateTime += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.staggerTimer = Math.max(0, this.staggerTimer - dt);

    const toPlayer = { x: ctx.player.x - this.x, z: ctx.player.z - this.z };
    const dist = Math.hypot(toPlayer.x, toPlayer.z);
    const homeDist = Math.hypot(this.home.x - this.x, this.home.z - this.z);

    const next = decideNext(this.state, {
      dist,
      homeDist,
      alive: this.alive,
      playerDead: ctx.playerDead,
      attackReady: this.cooldown <= 0,
      stateTime: this.stateTime,
      staggered: this.staggerTimer > 0,
    });
    if (next !== this.state) {
      this.#setState(next);
      if (next === 'attack') {
        this.attackId += 1;
        this.cooldown = ATTACK_COOLDOWN;
      }
    }

    // Bewegung je Zustand.
    let target = null;
    let speed = 0;
    switch (this.state) {
      case 'idle':
        this.wanderTimer -= dt;
        if (this.wanderTimer <= 0) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 3;
          this.wanderTarget = {
            x: this.home.x + Math.cos(a) * r,
            z: this.home.z + Math.sin(a) * r,
          };
          this.wanderTimer = 2 + Math.random() * 3;
        }
        target = this.wanderTarget;
        speed = WANDER_SPEED;
        break;
      case 'alert':
      case 'hurt':
        target = null;
        break;
      case 'chase':
        target = ctx.player;
        speed = CHASE_SPEED;
        break;
      case 'return':
        target = this.home;
        speed = RETURN_SPEED;
        break;
      default:
        break;
    }

    if (target && speed > 0) {
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const d = Math.hypot(dx, dz);
      const stopAt = this.state === 'chase' ? ATTACK_RANGE - 0.4 : 0.1;
      if (d > stopAt) {
        const step = Math.min(speed * dt, d - stopAt);
        this.x += (dx / d) * step;
        this.z += (dz / d) * step;
        this.yaw = Math.atan2(dx, dz);
      }
    }
    if (this.state === 'alert' || this.state === 'attack') {
      if (ctx.playerDead === false) this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
    }

    const p = { x: this.x, z: this.z };
    pushOutOfCircles(p, GOBLIN_RADIUS, this.colliders);
    this.x = p.x;
    this.z = p.z;
    this.y = this.groundAt(this.x, this.z);

    this.#animate(dt, speed);
    this.#place();
  }

  /** @param {string} state */
  #setState(state) {
    this.state = /** @type {any} */ (state);
    this.stateTime = 0;
  }

  #animate(dt, speed) {
    const f = this.figure;
    switch (this.state) {
      case 'chase':
      case 'return':
        f.setPose('run');
        break;
      case 'attack':
        f.setPose('attack', { duration: ATTACK_DURATION * 0.6 });
        break;
      case 'hurt':
        f.setPose('hurt');
        break;
      case 'dead':
        f.setPose('dead');
        break;
      default:
        f.setPose('idle');
    }
    f.update(dt, speed > 0 ? speed / CHASE_SPEED : 1);
  }

  #place() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
  }

  #createClub() {
    const club = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.9 }),
    );
    handle.position.y = 0.25;
    club.add(handle);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#6a4726', roughness: 0.9 }),
    );
    knob.position.y = 0.55;
    club.add(knob);
    club.rotation.x = -0.4;
    return club;
  }
}
