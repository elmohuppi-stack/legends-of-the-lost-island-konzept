import * as THREE from 'three';
import { ToyFigure } from '../characters/ToyFigure.js';
import { pushOutOfCircles } from './Geometry.js';
import { decideNext } from './EnemyAI.js';

const WANDER_SPEED = 0.8;
const RETURN_SPEED = 2.2;
const ATTACK_COOLDOWN = 1.6;
const CORPSE_TIME = 5;
const SKELETON_BLOCK_CHANCE = 0.5;

/**
 * Ein Gegner nach Konfiguration aus data/enemies.json: Goblin, Skelett oder Troll.
 * Der Zustand kommt aus EnemyAI.js. Diese Klasse kümmert sich um Bewegung, Körper und Werte.
 */
export class Enemy {
  /**
   * @param {object} opts
   * @param {string} opts.id Eindeutige Instanz-ID (z. B. "goblin-1")
   * @param {string} opts.type Art aus enemies.json (z. B. "goblin")
   * @param {Record<string, any>} opts.config Eintrag aus enemies.json
   * @param {THREE.Scene} opts.scene
   * @param {{ x: number, z: number }} opts.home
   * @param {(x: number, z: number) => number} opts.groundAt
   * @param {{ x: number, z: number, r: number }[]} opts.colliders
   * @param {(enemy: Enemy) => void} [opts.onFlee] Wird gerufen, wenn der Gegner flieht (Alarm)
   * @param {(x: number, z: number) => boolean} [opts.isWater] Wasser ist unbegehbar.
   */
  constructor({
    id,
    type,
    config,
    scene,
    home,
    groundAt,
    colliders,
    onFlee = () => {},
    isWater = () => false,
  }) {
    this.id = id;
    this.type = type;
    this.config = config;
    this.name = config.name;
    this.scene = scene;
    this.home = { x: home.x, z: home.z };
    this.groundAt = groundAt;
    this.colliders = colliders;
    this.onFlee = onFlee;
    this.isWater = isWater;
    this.maxHp = config.hp;

    this.figure = new ToyFigure(config.colors, { scale: config.scale, ears: config.ears });
    this.weapon = this.#createWeapon(config.weapon);
    this.figure.attachRightHand(this.weapon);

    this.telegraphRing = this.#createRing();
    this.group = new THREE.Group();
    this.group.add(this.figure.root);
    this.group.add(this.telegraphRing);
    scene.add(this.group);

    this.x = home.x;
    this.z = home.z;
    this.y = groundAt(home.x, home.z);
    this.yaw = 0;
    this.wanderTarget = { x: home.x, z: home.z };
    this.wanderTimer = 0;
    /** Zähler je Angriff, damit ein Treffer pro Schlag gezählt wird. */
    this.attackId = 0;
    this.aware = false;
    this.fleeTarget = null;
    this.reset();
  }

  /** @returns {{ x: number, y: number, z: number }} */
  get position() {
    return { x: this.x, y: this.y, z: this.z };
  }

  get alive() {
    return this.hp > 0;
  }

  get hpRatio() {
    return this.hp / this.maxHp;
  }

  /** Startzustand (auch nach Respawn des Spielers, wenn der Gegner noch lebt). */
  reset() {
    this.hp = this.maxHp;
    this.state = 'idle';
    this.stateTime = 0;
    this.cooldown = 0;
    this.staggerTimer = 0;
    this.corpseTimer = 0;
    this.aware = false;
    this.x = this.home.x;
    this.z = this.home.z;
    this.y = this.groundAt(this.x, this.z);
    this.yaw = 0;
    this.group.visible = true;
    this.figure.root.rotation.x = 0;
    this.#place();
  }

  /** Gegner wurde auf anderem Weg besiegt (z. B. beim Laden eines Spielstandes). */
  markDefeated() {
    this.hp = 0;
    this.state = 'dead';
    this.corpseTimer = CORPSE_TIME + 1;
    this.group.visible = false;
  }

  /** Durch Alarm eines anderen Gegners aufmerksam machen. */
  alarm() {
    if (this.alive && this.state !== 'attack') this.aware = true;
  }

  /**
   * @param {number} amount
   * @param {{ x: number, z: number }} from
   * @param {{ blockable?: boolean }} [opts]
   * @returns {{ damage: number, blocked: boolean, killed: boolean }}
   */
  takeDamage(amount, from, opts = {}) {
    if (!this.alive) return { damage: 0, blocked: false, killed: false };
    this.aware = true;
    // Skelette wehren Schläge von vorn oft ab.
    if (this.config.blocks && opts.blockable !== false) {
      const toAttacker = { x: from.x - this.x, z: from.z - this.z };
      const len = Math.hypot(toAttacker.x, toAttacker.z) || 1;
      const frontal =
        (Math.sin(this.yaw) * toAttacker.x + Math.cos(this.yaw) * toAttacker.z) / len > 0.2;
      if (frontal && Math.random() < SKELETON_BLOCK_CHANCE) {
        return { damage: 0, blocked: true, killed: false };
      }
    }
    this.hp = Math.max(0, this.hp - amount);
    const killed = this.hp <= 0;
    if (!killed) {
      this.staggerTimer = this.state === 'attack' ? 0 : 0.35;
      if (this.state !== 'attack') {
        const dx = this.x - from.x;
        const dz = this.z - from.z;
        const d = Math.hypot(dx, dz) || 1;
        this.x += (dx / d) * 0.3;
        this.z += (dz / d) * 0.3;
      }
    }
    return { damage: amount, blocked: false, killed };
  }

  /**
   * Schlag-Fenster, sonst null.
   * @returns {{ x: number, z: number, facing: { x: number, z: number }, range: number, arc: number, damage: number } | null}
   */
  activeHitbox() {
    if (this.state !== 'attack') return null;
    const c = this.config;
    if (this.stateTime < c.hitStart || this.stateTime > c.hitEnd) return null;
    return {
      x: this.x,
      z: this.z,
      facing: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) },
      range: c.range,
      arc: c.arc,
      damage: c.damage,
    };
  }

  /**
   * @param {number} dt
   * @param {object} ctx
   * @param {{ x: number, z: number }} ctx.player
   * @param {boolean} ctx.playerDead
   * @param {boolean} ctx.perceives Spieler wird gerade wahrgenommen
   * @param {boolean} ctx.hasToken Angriffs-Token
   * @param {(id: string) => void} ctx.releaseToken
   */
  update(dt, ctx) {
    if (!this.group.visible) return;
    if (!this.alive) {
      this.#dieStep(dt, ctx);
      return;
    }

    this.stateTime += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    if (ctx.perceives && !ctx.playerDead) this.aware = true;

    const c = this.config;
    const toPlayer = { x: ctx.player.x - this.x, z: ctx.player.z - this.z };
    const dist = Math.hypot(toPlayer.x, toPlayer.z);
    const homeDist = Math.hypot(this.home.x - this.x, this.home.z - this.z);

    const next = decideNext(this.state, {
      dist,
      homeDist,
      alive: this.alive,
      playerDead: ctx.playerDead,
      aware: this.aware,
      attackReady: this.cooldown <= 0,
      hasToken: ctx.hasToken,
      stateTime: this.stateTime,
      staggered: this.staggerTimer > 0,
      hpRatio: this.hpRatio,
      canFlee: Boolean(c.flees),
      attackRange: c.range,
      attackDuration: c.attackDuration,
      sightRange: c.sight,
    });
    if (next !== this.state) this.#enter(next, ctx);

    let target = null;
    let speed = 0;
    switch (this.state) {
      case 'idle': {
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
      }
      case 'chase':
        target = ctx.player;
        speed = c.speed;
        break;
      case 'return':
        target = this.home;
        speed = RETURN_SPEED;
        break;
      case 'flee':
        target = this.fleeTarget;
        speed = c.speed * 1.3;
        break;
      default:
        break;
    }

    const prevX = this.x;
    const prevZ = this.z;
    if (target && speed > 0) {
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const d = Math.hypot(dx, dz);
      const stopAt = this.state === 'chase' ? c.range * 0.6 : 0.1;
      if (d > stopAt) {
        const step = Math.min(speed * dt, d - stopAt);
        this.x += (dx / d) * step;
        this.z += (dz / d) * step;
        this.yaw = Math.atan2(dx, dz);
      }
    }
    if ((this.state === 'alert' || this.state === 'attack') && !ctx.playerDead) {
      this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
    }

    const p = { x: this.x, z: this.z };
    pushOutOfCircles(p, c.scale * 0.35, this.colliders);
    this.x = p.x;
    this.z = p.z;
    // Gegner laufen nicht ins Wasser: der Schritt wird zurückgenommen.
    if (this.isWater(this.x, this.z)) {
      this.x = prevX;
      this.z = prevZ;
    }
    this.y = this.groundAt(this.x, this.z);

    this.#animate(dt, speed);
    this.#updateTelegraph();
    this.#place();
  }

  /** Übergang in einen neuen Zustand. */
  #enter(state, ctx) {
    this.state = state;
    this.stateTime = 0;
    if (state === 'attack') {
      this.attackId += 1;
      this.cooldown = this.config.attackCooldown ?? ATTACK_COOLDOWN;
    }
    if (state === 'flee') {
      const away = Math.atan2(this.x - ctx.player.x, this.z - ctx.player.z);
      this.fleeTarget = { x: this.x + Math.sin(away) * 8, z: this.z + Math.cos(away) * 8 };
      this.onFlee(this);
    }
    if (state !== 'attack' && ctx.releaseToken) ctx.releaseToken(this.id);
  }

  /** Sterben: liegen bleiben, dann ausblenden. */
  #dieStep(dt, ctx) {
    if (this.state !== 'dead') {
      this.state = 'dead';
      this.stateTime = 0;
      if (ctx.releaseToken) ctx.releaseToken(this.id);
    }
    this.corpseTimer += dt;
    this.figure.setPose('dead');
    this.figure.update(dt);
    if (this.corpseTimer > CORPSE_TIME) this.group.visible = false;
    this.telegraphRing.visible = false;
    this.#place();
  }

  #animate(dt, speed) {
    const f = this.figure;
    switch (this.state) {
      case 'chase':
      case 'return':
      case 'flee':
        f.setPose('run');
        break;
      case 'attack':
        f.setPose('attack', { duration: this.config.attackDuration * 0.6 });
        break;
      case 'hurt':
        f.setPose('hurt');
        break;
      default:
        f.setPose('idle');
    }
    f.update(dt, speed > 0 ? speed / this.config.speed : 1);
  }

  /** Vorwarnung: roter Ring am Boden während des Ausholens (nur Troll und Co.). */
  #updateTelegraph() {
    const c = this.config;
    const show = Boolean(c.telegraph) && this.state === 'attack' && this.stateTime < c.hitStart;
    this.telegraphRing.visible = show;
    if (show) {
      const k = this.stateTime / c.hitStart;
      this.telegraphRing.scale.setScalar(0.8 + k * 0.6);
      this.telegraphRing.material.opacity = 0.35 + k * 0.4;
    }
  }

  #place() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    this.group.updateMatrix();
  }

  #createRing() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.4, 32),
      new THREE.MeshBasicMaterial({
        color: '#ff3b2f',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    ring.visible = false;
    ring.rotation.x = -Math.PI / 2;
    return ring;
  }

  /** Waffe je Art: Knüppel, Schwert oder Hammer. */
  #createWeapon(kind) {
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#6a4726', roughness: 0.9 });
    if (kind === 'sword') {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.6, 0.02),
        new THREE.MeshStandardMaterial({ color: '#c8ccd4', metalness: 0.6, roughness: 0.35 }),
      );
      blade.position.y = 0.45;
      group.add(blade);
    } else if (kind === 'maul') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), wood);
      handle.position.y = 0.35;
      group.add(handle);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.26, 0.26),
        new THREE.MeshStandardMaterial({ color: '#5a5f66', roughness: 0.7 }),
      );
      head.position.y = 0.85;
      group.add(head);
    } else {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 6), wood);
      handle.position.y = 0.25;
      group.add(handle);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), wood);
      knob.position.y = 0.55;
      group.add(knob);
    }
    group.rotation.x = -0.4;
    return group;
  }
}
