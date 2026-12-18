import * as THREE from 'three';
import { ToyFigure } from './ToyFigure.js';
import { Stats } from './Stats.js';
import { createSword } from './Equipment.js';
import { pushOutOfCircles } from '../combat/Geometry.js';
import { HALF_SIZE } from '../world/Terrain.js';

export const PLAYER_RADIUS = 0.35;
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 7;
const ROLL_SPEED = 7.5;
const ROLL_TIME = 0.55;
const ROLL_IFRAMES = 0.35;
const JUMP_VELOCITY = 6.4;
const GRAVITY = 22;
const SPRINT_DRAIN = 14;
const BLOCK_DRAIN = 6;
const BLOCK_HIT_COST = 12;
const ROLL_COST = 20;
const JUMP_COST = 10;
const LIGHT_COST = 8;
const HEAVY_COST = 26;
const HOLD_FOR_HEAVY = 0.28;
const COMBO_WINDOW = 0.9;
export const LIGHT_DURATION = 0.45;
export const LIGHT_HIT = [0.14, 0.3];
export const HEAVY_DURATION = 1.0;
export const HEAVY_HIT = [0.6, 0.78];

/** Schaden je Combo-Stufe und für den schweren Angriff. */
export const LIGHT_DAMAGE = [8, 9, 14];
export const HEAVY_DAMAGE = 26;
/** Reichweite und Öffnungswinkel des Schwerts. */
export const SWORD_RANGE = 1.9;
export const SWORD_ARC = 110;

/**
 * @typedef {object} PlayerContext
 * @property {number} cameraYaw Blickrichtung der Kamera (für Bewegung relativ zur Kamera)
 * @property {boolean} enemyNear Gegner in Nähe (Space wird dann zur Ausweichrolle)
 * @property {{ x: number, z: number, r: number }[]} colliders
 * @property {(x: number, z: number) => number} groundAt
 */

export class Player {
  /**
   * @param {object} deps
   * @param {THREE.Scene} deps.scene
   * @param {import('../engine/Input.js').Input} deps.input
   * @param {import('../engine/EventBus.js').EventBus} deps.bus
   */
  constructor({ scene, input, bus }) {
    this.input = input;
    this.bus = bus;
    this.stats = new Stats({ maxHp: 100, maxStamina: 100 });

    this.figure = new ToyFigure(
      { skin: '#f2c49b', tunic: '#2f6fb3', pants: '#3b3a4a', hair: '#6b3f1d', accent: '#d9a441' },
      { scale: 1 },
    );
    this.sword = createSword();
    this.figure.attachRightHand(this.sword);

    this.group = new THREE.Group();
    this.group.add(this.figure.root);
    scene.add(this.group);

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.yaw = 0;
    this.onGround = true;
    this.state =
      /** @type {'idle'|'run'|'jump'|'fall'|'roll'|'attack'|'heavy'|'block'|'hurt'|'dead'} */ (
        'idle'
      );
    this.stateTime = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rollDir = { x: 0, z: 0 };
    this.moving = false;
    this.holdTime = 0;
    /** Zählt jeden Schlag hoch, damit Treffer pro Schlag nur einmal zählen. */
    this.swingId = 0;
    this.lastDamage = 0;
    this.hurtCooldown = 0;
  }

  /** Position und Blickrichtung der Figur. */
  get position() {
    return { x: this.x, y: this.y, z: this.z };
  }

  /** Vorwärts-Vektor auf dem Boden (Blickrichtung). */
  get facing() {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }

  get isBusy() {
    return (
      this.state === 'roll' ||
      this.state === 'attack' ||
      this.state === 'heavy' ||
      this.state === 'hurt'
    );
  }

  /** Ist die Figur gerade unverwundbar (Ausweichrolle)? */
  get invulnerable() {
    return this.state === 'roll' && this.stateTime < ROLL_IFRAMES;
  }

  /**
   * Zustand wechseln und Zeit zurücksetzen.
   * @param {string} state
   */
  #setState(state) {
    if (this.state === state) return;
    this.state = /** @type {any} */ (state);
    this.stateTime = 0;
  }

  /**
   * @param {number} dt
   * @param {PlayerContext} ctx
   */
  update(dt, ctx) {
    if (this.stats.isDead) {
      this.figure.setPose('dead');
      this.figure.update(dt);
      this.#placeGroup();
      return;
    }

    this.stateTime += dt;
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    if (this.comboTimer === 0) this.combo = 0;

    const input = this.input;
    const holding = input.isDown('Mouse0');
    const pressedSpace = input.wasPressed('Space');
    const sprintHeld = input.isDown('ShiftLeft') || input.isDown('ShiftRight');

    // Bewegungsrichtung relativ zur Kamera.
    const fx = -Math.sin(ctx.cameraYaw);
    const fz = -Math.cos(ctx.cameraYaw);
    let mx = 0;
    let mz = 0;
    if (input.isDown('KeyW')) {
      mx += fx;
      mz += fz;
    }
    if (input.isDown('KeyS')) {
      mx -= fx;
      mz -= fz;
    }
    if (input.isDown('KeyD')) {
      mx += -fz;
      mz += fx;
    }
    if (input.isDown('KeyA')) {
      mx -= -fz;
      mz -= fx;
    }
    const mlen = Math.hypot(mx, mz);
    this.moving = mlen > 0.01;
    if (this.moving) {
      mx /= mlen;
      mz /= mlen;
    }

    // Schwertangriffe: Klick kurz = leicht, Klick halten = schwer.
    // Ein Klick, der kürzer als ein Frame ist, zählt trotzdem: der Druck wird vorgemerkt.
    if (input.wasPressed('Mouse0') && this.holdTime === 0) this.holdTime = 1e-6;
    if (holding && this.holdTime > 0) this.holdTime += dt;
    const released = this.holdTime > 0 && !holding;
    if (released) {
      const heavy = this.holdTime >= HOLD_FOR_HEAVY;
      this.holdTime = 0;
      this.#tryAttack(heavy);
    }

    // Ausweichen oder Springen.
    if (pressedSpace) {
      if (
        ctx.enemyNear &&
        this.stats.stamina >= ROLL_COST &&
        !this.isBusy &&
        this.state !== 'block'
      ) {
        this.#startRoll(mx, mz);
      } else if (this.onGround && !this.isBusy && this.stats.spendStamina(JUMP_COST)) {
        this.vy = JUMP_VELOCITY;
        this.onGround = false;
        this.#setState('jump');
        this.bus.emit('player:jump');
      }
    }

    // Blocken, solange Rechtsklick gehalten wird und Ausdauer da ist.
    const wantBlock = input.isDown('Mouse2') && !this.isBusy && this.onGround;
    if (wantBlock && this.stats.stamina > 5) {
      this.#setState('block');
      this.stats.drainStamina(BLOCK_DRAIN, dt);
    } else if (this.state === 'block') {
      this.#setState('idle');
    }

    // Zustand aus Zeitablauf weiterführen.
    switch (this.state) {
      case 'attack':
        if (this.stateTime >= LIGHT_DURATION) this.#setState('idle');
        break;
      case 'heavy':
        if (this.stateTime >= HEAVY_DURATION) this.#setState('idle');
        break;
      case 'roll':
        if (this.stateTime >= ROLL_TIME) this.#setState('idle');
        break;
      case 'hurt':
        if (this.stateTime >= 0.3) this.#setState('idle');
        break;
      default:
        break;
    }

    // Bewegung.
    let speed = 0;
    if (this.state === 'roll') {
      speed = ROLL_SPEED;
      mx = this.rollDir.x;
      mz = this.rollDir.z;
    } else if (this.state === 'attack') {
      speed = 1.2;
    } else if (this.state === 'heavy') {
      speed = 0.3;
    } else if (this.state === 'block') {
      speed = 1.6;
    } else if (this.state === 'hurt') {
      speed = 0;
    } else if (this.moving) {
      const sprint = sprintHeld && this.stats.stamina > 0 && this.onGround;
      speed = sprint ? SPRINT_SPEED : WALK_SPEED;
      if (sprint) this.stats.drainStamina(SPRINT_DRAIN, dt);
    }
    if (speed > 0 && (mx !== 0 || mz !== 0)) {
      this.x += mx * speed * dt;
      this.z += mz * speed * dt;
    }
    const lim = HALF_SIZE - 1;
    this.x = THREE.MathUtils.clamp(this.x, -lim, lim);
    this.z = THREE.MathUtils.clamp(this.z, -lim, lim);
    const p = { x: this.x, z: this.z };
    pushOutOfCircles(p, PLAYER_RADIUS, ctx.colliders);
    this.x = p.x;
    this.z = p.z;

    // Blickrichtung: folgt der Bewegung, außer während Angriff und Block.
    if (this.moving && !this.isBusy && this.state !== 'block') {
      const target = Math.atan2(mx, mz);
      this.yaw = lerpAngle(this.yaw, target, 1 - Math.exp(-16 * dt));
    } else if (this.state === 'block') {
      this.yaw = lerpAngle(this.yaw, Math.atan2(mx, mz), 1 - Math.exp(-16 * dt));
    }

    // Schwerkraft und Bodenkontakt.
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    const ground = ctx.groundAt(this.x, this.z);
    if (this.y <= ground) {
      if (!this.onGround && this.vy < -4) this.bus.emit('player:land');
      this.y = ground;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // Zustand in der Luft.
    if (!this.onGround && !this.isBusy) {
      this.#setState(this.vy > 0 ? 'jump' : 'fall');
    } else if (this.onGround && (this.state === 'jump' || this.state === 'fall')) {
      this.#setState('idle');
    }
    if (this.onGround && this.state === 'idle' && this.moving) this.#setState('run');
    if (this.state === 'run' && !this.moving) this.#setState('idle');

    this.stats.update(dt);

    // Animation.
    this.#applyPose(dt);
    this.#placeGroup();
  }

  /**
   * @param {boolean} heavy
   */
  #tryAttack(heavy) {
    if (this.state === 'roll' || this.state === 'hurt' || this.state === 'block') return;
    if (heavy) {
      if (this.state === 'heavy' || !this.stats.spendStamina(HEAVY_COST)) return;
      this.#startAttack('heavy');
      return;
    }
    const chaining = this.state === 'attack' && this.stateTime > LIGHT_HIT[1];
    if (this.state === 'attack' && !chaining) return;
    if (this.state === 'heavy') return;
    if (!this.stats.spendStamina(LIGHT_COST)) return;
    this.combo = this.comboTimer > 0 ? (this.combo % 3) + 1 : 1;
    this.comboTimer = COMBO_WINDOW;
    this.#startAttack('attack');
  }

  /** @param {'attack'|'heavy'} kind */
  #startAttack(kind) {
    this.swingId += 1;
    this.#setState(kind);
    this.stateTime = 0;
    // Auch bei Combo-Kette auf derselben Pose neu starten.
    this.figure.setPose(kind, {
      restart: true,
      duration: kind === 'heavy' ? HEAVY_DURATION : LIGHT_DURATION,
    });
    this.bus.emit('player:swing', { heavy: kind === 'heavy', combo: this.combo });
  }

  /**
   * @param {number} mx
   * @param {number} mz
   */
  #startRoll(mx, mz) {
    if (!this.stats.spendStamina(ROLL_COST)) return;
    if (mx === 0 && mz === 0) {
      // Ohne Richtung nach hinten ausweichen.
      mx = -Math.sin(this.yaw);
      mz = -Math.cos(this.yaw);
    }
    this.rollDir = { x: mx, z: mz };
    this.yaw = Math.atan2(mx, mz);
    this.#setState('roll');
    this.bus.emit('player:roll');
  }

  /**
   * Angriffsbereich, wenn das Schwert gerade trifft; sonst null.
   * @returns {{ x: number, z: number, facing: { x: number, z: number }, range: number, arc: number, damage: number, key: string } | null}
   */
  activeHitbox() {
    if (this.state === 'attack') {
      const [a, b] = LIGHT_HIT;
      if (this.stateTime >= a && this.stateTime <= b) {
        return {
          x: this.x,
          z: this.z,
          facing: this.facing,
          range: SWORD_RANGE,
          arc: SWORD_ARC,
          damage: LIGHT_DAMAGE[Math.max(0, this.combo - 1)] ?? LIGHT_DAMAGE[0],
          key: `light-${this.combo}`,
        };
      }
    }
    if (this.state === 'heavy') {
      const [a, b] = HEAVY_HIT;
      if (this.stateTime >= a && this.stateTime <= b) {
        return {
          x: this.x,
          z: this.z,
          facing: this.facing,
          range: SWORD_RANGE + 0.3,
          arc: SWORD_ARC + 30,
          damage: HEAVY_DAMAGE,
          key: 'heavy',
        };
      }
    }
    return null;
  }

  /**
   * Schaden annehmen. Gibt an, was passiert ist.
   * @param {number} amount
   * @param {{ x: number, z: number }} from Position des Angreifers
   * @returns {{ hit: boolean, blocked: boolean, damage: number }}
   */
  takeDamage(amount, from) {
    if (this.stats.isDead || this.invulnerable) return { hit: false, blocked: false, damage: 0 };

    let dmg = amount;
    let blocked = false;
    if (this.state === 'block') {
      const toAttacker = { x: from.x - this.x, z: from.z - this.z };
      const len = Math.hypot(toAttacker.x, toAttacker.z) || 1;
      const f = this.facing;
      const frontal = (f.x * toAttacker.x + f.z * toAttacker.z) / len > 0.3;
      if (frontal && this.stats.spendStamina(BLOCK_HIT_COST)) {
        dmg = amount * 0.25;
        blocked = true;
        this.bus.emit('player:blocked');
      }
    }
    const done = this.stats.damage(dmg);
    this.lastDamage = done;
    if (!blocked && this.hurtCooldown === 0) {
      this.#setState('hurt');
      this.hurtCooldown = 0.2;
    }
    this.bus.emit('player:damaged', { amount: done, blocked });
    if (this.stats.isDead) {
      this.#setState('dead');
      this.bus.emit('player:died');
    }
    return { hit: true, blocked, damage: done };
  }

  /**
   * Nach dem Tod an den Startpunkt zurücksetzen.
   * @param {{ x: number, z: number, groundY: number }} spawn
   */
  respawn(spawn) {
    this.stats.reset();
    this.x = spawn.x;
    this.z = spawn.z;
    this.y = spawn.groundY;
    this.vy = 0;
    this.yaw = 0;
    this.onGround = true;
    this.combo = 0;
    this.comboTimer = 0;
    this.holdTime = 0;
    this.figure.root.rotation.x = 0;
    this.#setState('idle');
    this.stateTime = 0;
    this.#placeGroup();
  }

  #applyPose(dt) {
    const f = this.figure;
    switch (this.state) {
      case 'attack':
        f.setPose('attack', { duration: LIGHT_DURATION });
        break;
      case 'heavy':
        f.setPose('heavy', { duration: HEAVY_DURATION });
        break;
      case 'roll':
        f.setPose('roll');
        break;
      case 'hurt':
        f.setPose('hurt');
        break;
      case 'block':
        f.setPose('block');
        break;
      case 'jump':
        f.setPose('jump');
        break;
      case 'fall':
        f.setPose('fall');
        break;
      case 'run':
        f.setPose('run');
        break;
      default:
        f.setPose('idle');
    }
    // Die Laufanimation läuft mit der Geschwindigkeit der Figur.
    f.update(dt, this.state === 'run' ? SPRINT_SPEED / WALK_SPEED : 1);
  }

  #placeGroup() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
  }
}

/**
 * Winkel weich in Richtung eines Zielwinkels bewegen (kürzester Weg).
 * @param {number} a
 * @param {number} b
 * @param {number} t 0..1
 */
export function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
