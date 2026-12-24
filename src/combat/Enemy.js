import * as THREE from 'three';
import { Figure } from '../characters/Figure.js';
import { createProp } from '../characters/CharacterModels.js';
import { gaitFor } from '../characters/ClipTiming.js';
import { pushOutOfColliders } from './Geometry.js';
import { decideNext } from './EnemyAI.js';

const WANDER_SPEED = 0.8;
const RETURN_SPEED = 2.2;
const ATTACK_COOLDOWN = 1.6;
const CORPSE_TIME = 5;
const SKELETON_BLOCK_CHANCE = 0.5;
/** So lange bleibt nach einem abgewehrten Schlag der Schild oben. */
const BLOCK_POSE_TIME = 0.4;
const EVADE_TIME = 0.35;
const EVADE_SPEED = 5;
const EVADE_COOLDOWN = 3;
/** Weiter entfernte Gegner werden nicht animiert. */
const ANIMATION_RANGE = 60;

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

    this.figure = new Figure({
      ...config.figure,
      colors: config.colors,
      scale: config.scale,
      ears: config.ears,
    });
    this.figure.attachRightHand(createProp(config.weapon));
    if (config.shield) this.figure.handL.add(createProp(config.shield));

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
    this.blockTimer = 0;
    this.evadeTimer = 0;
    this.evadeCooldown = 0;
    this.evadeDir = { x: 0, z: 0 };
    this.figure.root.position.y = 0;
    this.animSpeed = 0;
    this.aware = false;
    this.x = this.home.x;
    this.z = this.home.z;
    this.y = this.groundAt(this.x, this.z);
    this.yaw = 0;
    this.group.visible = true;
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
   * Schräg nach hinten wegspringen, wenn die Art das kann.
   * @param {{ x: number, z: number }} from Angreifer
   * @param {() => number} [random]
   * @returns {boolean}
   */
  tryEvade(from, random = Math.random) {
    if (!this.alive || !this.config.evades || this.evadeCooldown > 0) return false;
    if (this.state !== 'chase' || this.staggerTimer > 0) return false;
    if (random() >= this.config.evades) return false;
    const away = Math.atan2(this.x - from.x, this.z - from.z) + (random() < 0.5 ? -0.8 : 0.8);
    this.evadeDir = { x: Math.sin(away), z: Math.cos(away) };
    this.evadeTimer = EVADE_TIME;
    this.evadeCooldown = EVADE_COOLDOWN;
    return true;
  }

  /** Aus dem Tritt bringen, auch mitten im eigenen Angriff. @param {number} seconds */
  stagger(seconds) {
    if (!this.alive) return;
    this.state = 'hurt';
    this.stateTime = 0;
    this.staggerTimer = seconds;
  }

  /**
   * @param {number} amount
   * @param {{ x: number, z: number }} from
   * @param {{ blockable?: boolean }} [opts]
   * @returns {{ damage: number, blocked: boolean, killed: boolean, evaded?: boolean }}
   */
  takeDamage(amount, from, opts = {}) {
    if (!this.alive) return { damage: 0, blocked: false, killed: false };
    this.aware = true;
    if (this.evadeTimer > 0) return { damage: 0, blocked: false, killed: false, evaded: true };
    // Skelette wehren Schläge von vorn oft ab.
    if (this.config.blocks && opts.blockable !== false) {
      const toAttacker = { x: from.x - this.x, z: from.z - this.z };
      const len = Math.hypot(toAttacker.x, toAttacker.z) || 1;
      const frontal =
        (Math.sin(this.yaw) * toAttacker.x + Math.cos(this.yaw) * toAttacker.z) / len > 0.2;
      if (frontal && Math.random() < SKELETON_BLOCK_CHANCE) {
        this.blockTimer = BLOCK_POSE_TIME;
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
    this.blockTimer = Math.max(0, this.blockTimer - dt);
    this.evadeTimer = Math.max(0, this.evadeTimer - dt);
    this.evadeCooldown = Math.max(0, this.evadeCooldown - dt);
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
      hasToken: ctx.hasToken && this.evadeTimer === 0,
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
    if (this.evadeTimer > 0) {
      this.x += this.evadeDir.x * EVADE_SPEED * dt;
      this.z += this.evadeDir.z * EVADE_SPEED * dt;
      this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
    } else if (target && speed > 0) {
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
    pushOutOfColliders(p, c.scale * 0.35, this.colliders);
    this.x = p.x;
    this.z = p.z;
    // Gegner laufen nicht ins Wasser: der Schritt wird zurückgenommen.
    if (this.isWater(this.x, this.z)) {
      this.x = prevX;
      this.z = prevZ;
    }
    this.y = this.groundAt(this.x, this.z);

    if (dist < ANIMATION_RANGE) {
      this.#animate(dt, Math.hypot(this.x - prevX, this.z - prevZ) / dt);
    }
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
    this.figure.root.position.y = 0;
    this.figure.setPose('dead');
    this.figure.update(dt);
    if (this.corpseTimer > CORPSE_TIME) this.group.visible = false;
    this.telegraphRing.visible = false;
    this.#place();
  }

  /**
   * Pose aus Zustand und tatsächlicher Bewegung wählen.
   * @param {number} dt
   * @param {number} speed Zurückgelegter Weg pro Sekunde
   */
  #animate(dt, speed) {
    const f = this.figure;
    const c = this.config;
    // Geglättet, damit die Gangart an der Grenze nicht flackert.
    this.animSpeed += (speed - this.animSpeed) * (1 - Math.exp(-12 * dt));
    f.root.position.y = Math.sin(Math.PI * (this.evadeTimer / EVADE_TIME)) * 0.3;
    if (this.state === 'attack') {
      // Schwere Angreifer wechseln zwischen Hieb und Sprungschlag.
      const pose = c.attackPose === 'smash' && this.attackId % 2 === 0 ? 'heavy' : c.attackPose;
      f.setPose(pose ?? 'attack', {
        duration: c.attackDuration,
        hit: (c.hitStart + c.hitEnd) / 2,
        variant: this.attackId,
      });
    } else if (this.evadeTimer > 0) f.setPose('dodge');
    else if (this.state === 'hurt') f.setPose('hurt');
    else if (this.blockTimer > 0) f.setPose('block');
    else f.setPose(gaitFor(this.animSpeed, c.scale));
    f.update(dt, this.animSpeed);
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
}
