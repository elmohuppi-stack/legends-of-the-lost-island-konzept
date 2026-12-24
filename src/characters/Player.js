import * as THREE from 'three';
import { Figure } from './Figure.js';
import { stepVertical } from './GroundContact.js';
import { Stats } from './Stats.js';
import { Outfit } from './Outfit.js';
import { pushOutOfColliders } from '../combat/Geometry.js';
import { COMBO_MULT, MOVES, PARRY_WINDOW, dodgeKind } from '../combat/Moves.js';
import { armorReduction, blockReduction } from '../gameplay/ItemStats.js';
import { HALF_SIZE } from '../world/Terrain.js';

export const PLAYER_RADIUS = 0.35;
/** Angriff und Block liegen auf der Maus und zusätzlich auf der Tastatur. */
export const ATTACK_CODES = ['Mouse0', 'KeyF'];
export const BLOCK_CODES = ['Mouse2', 'KeyQ'];
/** Schwerer Angriff ohne Halten. */
const HEAVY_CODE = 'KeyG';
const WALK_SPEED = 4.2;
const SNEAK_SPEED = 2.1;
const SPRINT_SPEED = 7;
const ROLL_SPEED = 7.5;
const ROLL_TIME = 0.55;
const ROLL_IFRAMES = 0.35;
const DODGE_SPEED = 6.5;
const DODGE_TIME = 0.4;
const DODGE_IFRAMES = 0.28;
const DODGE_COST = 14;
/** Zeit für den Gegenschlag nach einer Parade. */
const RIPOSTE_TIME = 1.2;
/** Zurückzucken, wenn ein Schlag im Block landet. */
const BLOCK_RECOIL = 0.25;
/** Schnelles Wiederholen der Blocktaste gibt keine neue Parade. */
const PARRY_COOLDOWN = 0.6;
const JUMP_VELOCITY = 6.4;
const GRAVITY = 22;
const SPRINT_DRAIN = 14;
/** Außer Puste: erst mit so viel Ausdauer wird wieder gesprintet. */
const SPRINT_RESUME = 25;
const BLOCK_DRAIN = 6;
const BLOCK_HIT_COST = 12;
const ROLL_COST = 20;
const JUMP_COST = 10;
const LIGHT_COST = 8;
const HOLD_FOR_HEAVY = 0.28;
const COMBO_WINDOW = 0.9;
const DRAW_TIME = 0.8;
/** Nachschwingen des Bogens nach dem Schuss (nur Animation). */
const RELEASE_TIME = 0.35;
export const ARROW_SPEED = 26;
export const ARROW_LOFT = 4;
export const LIGHT_DURATION = 0.45;
export const LIGHT_HIT = [0.14, 0.3];
export const SWORD_RANGE = 1.9;
export const SWORD_ARC = 110;

/**
 * @typedef {object} PlayerContext
 * @property {number} cameraYaw
 * @property {boolean} enemyNear
 * @property {{ x: number, z: number, r: number }[]} colliders
 * @property {(x: number, z: number) => number} groundAt
 * @property {(x: number, z: number) => boolean} [isWater] Wasser ist unbegehbar.
 * @property {{ x: number, z: number, aware?: boolean } | null} [target] Aktueller Gegner
 */

/**
 * Spielerfigur: Bewegung, Sprung, Ausweichrolle, Schwert/Axt, Bogen, Schleichen, Block.
 * Werte (Schaden, Rüstung, Blockwert) kommen von außen über `setLoadout`.
 */
export class Player {
  /**
   * @param {object} deps
   * @param {import('three').Scene} deps.scene
   * @param {import('../engine/Input.js').Input} deps.input
   * @param {import('../engine/EventBus.js').EventBus} deps.bus
   * @param {Record<string, string>} [deps.palette] Startfarben
   */
  constructor({ scene, input, bus, colors }) {
    this.input = input;
    this.bus = bus;
    this.stats = new Stats({ maxHp: 100, maxStamina: 100 });

    this.figure = new Figure({ model: 'Ranger', colors: { accent: '#e3d3ae', ...colors } });
    this.outfit = new Outfit(this.figure);

    this.group = new THREE.Group();
    this.group.add(this.figure.root);
    scene.add(this.group);

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.yaw = 0;
    this.onGround = true;
    this.state = 'idle';
    this.stateTime = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rollDir = { x: 0, z: 0 };
    /** Richtung des letzten Ausweichschritts relativ zum Gegner. */
    this.dodge = 'back';
    this.#resetCombatTimers();
    this.moving = false;
    /** Tatsächliche Geschwindigkeit am Boden, steuert das Schritttempo. */
    this.groundSpeed = 0;
    this.holdTime = 0;
    this.drawTime = 0;
    this.releaseTimer = 0;
    this.sneaking = false;
    this.sneakOn = false;
    /** Waffe weggesteckt (auf dem Rücken). Wer angreift oder blockt, zieht sie von selbst. */
    this.stowed = false;
    this.noisy = false;
    /** Zählt jeden Schlag hoch, damit Treffer pro Schlag nur einmal zählen. */
    this.swingId = 0;
    this.hurtCooldown = 0;
    this.lastDamage = 0;
    /** Nach leerer Ausdauer: kein Sprint, bis sie sich erholt hat. */
    this.winded = false;

    /** Werte aus dem Inventar und den Fertigkeiten. */
    this.loadout = {
      melee: 'fist',
      meleeDamage: 4,
      ranged: false,
      rangedDamage: 0,
      hasShield: false,
      blockValue: 0,
      armor: 0,
      oneHandedMult: 1,
      bowMult: 1,
      blockBonus: 0,
      sneakSightMult: 1,
    };
    this.outfit.setActive('fist', false);
  }

  /** Position der Figur. */
  get position() {
    return { x: this.x, y: this.y, z: this.z };
  }

  /** Blickrichtung auf dem Boden. */
  get facing() {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }

  get isBusy() {
    return ['roll', 'dodge', 'attack', 'hurt', 'draw'].includes(this.state) || this.state in MOVES;
  }

  get invulnerable() {
    if (this.state === 'dodge') return this.stateTime < DODGE_IFRAMES;
    return this.state === 'roll' && this.stateTime < ROLL_IFRAMES;
  }

  /**
   * Werte aus dem Spielstand übernehmen.
   * @param {Partial<Player['loadout']>} values
   */
  setLoadout(values) {
    Object.assign(this.loadout, values);
    this.#showWeapon();
  }

  /** Waffe wegstecken oder ziehen. @param {boolean} stowed */
  setStowed(stowed) {
    this.stowed = stowed;
    this.#showWeapon();
  }

  #showWeapon() {
    this.outfit.setActive(this.loadout.melee, this.loadout.ranged, this.stowed);
  }

  #setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.stateTime = 0;
  }

  /**
   * @param {number} dt
   * @param {PlayerContext} ctx
   */
  update(dt, ctx) {
    if (this.stats.isDead) {
      this.figure.root.position.y = 0;
      this.figure.root.rotation.set(0, 0, 0);
      this.figure.setPose('dead');
      this.figure.update(dt);
      this.#placeGroup();
      return;
    }

    this.stateTime += dt;
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    this.releaseTimer = Math.max(0, this.releaseTimer - dt);
    if (this.comboTimer === 0) this.combo = 0;
    this.riposteTimer = Math.max(0, this.riposteTimer - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.blockRecoil = Math.max(0, this.blockRecoil - dt);

    const input = this.input;
    const holding = ATTACK_CODES.some((code) => input.isDown(code));
    const pressedSpace = input.wasPressed('Space');
    const sprintHeld = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    // C schaltet das Schleichen ein und aus; Springen und Sprinten richten auf.
    if (input.wasPressed('KeyC')) this.sneakOn = !this.sneakOn;
    else if (pressedSpace || sprintHeld) this.sneakOn = false;
    this.sneaking = this.sneakOn && this.onGround;

    // Bewegungsrichtung relativ zur Kamera.
    const fx = -Math.sin(ctx.cameraYaw);
    const fz = -Math.cos(ctx.cameraYaw);
    let mx = 0;
    let mz = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) {
      mx += fx;
      mz += fz;
    }
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) {
      mx -= fx;
      mz -= fz;
    }
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) {
      mx += -fz;
      mz += fx;
    }
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) {
      mx -= -fz;
      mz -= fx;
    }
    const mlen = Math.hypot(mx, mz);
    this.moving = mlen > 0.01;
    if (this.moving) {
      mx /= mlen;
      mz /= mlen;
    }

    // R steckt die Waffe weg oder zieht sie; Angriff und Block ziehen sie von selbst.
    const armed = this.loadout.ranged || this.loadout.melee !== 'fist';
    if (input.wasPressed('KeyR') && armed && !this.isBusy && this.state !== 'block') {
      this.setStowed(!this.stowed);
    }
    const fighting = [...ATTACK_CODES, ...BLOCK_CODES, HEAVY_CODE].some((code) => input.wasPressed(code));
    if (this.stowed && fighting) this.setStowed(false);

    // Angriff: Bogen spannen oder Schwert. Ein Klick kürzer als ein Frame zählt trotzdem.
    if (this.loadout.ranged) {
      this.#updateBow(dt, holding);
    } else {
      const pressed = ATTACK_CODES.some((code) => input.wasPressed(code));
      if (pressed && this.holdTime === 0) this.holdTime = 1e-6;
      if (holding && this.holdTime > 0) this.holdTime += dt;
      if (input.wasPressed(HEAVY_CODE)) this.#tryAttack(true);
      const released = this.holdTime > 0 && !holding;
      if (released) {
        const heavy = this.holdTime >= HOLD_FOR_HEAVY;
        this.holdTime = 0;
        this.#tryAttack(heavy);
      }
    }

    // Ausweichen oder Springen.
    if (pressedSpace) {
      if (ctx.enemyNear && !this.isBusy && this.onGround) {
        this.#startEvade(mx, mz, ctx.target);
      } else if (this.onGround && !this.isBusy && this.stats.spendStamina(JUMP_COST)) {
        this.vy = JUMP_VELOCITY;
        this.onGround = false;
        this.#setState('jump');
        this.bus.emit('player:jump');
      }
    }

    // Blocken, solange eine Blocktaste gehalten wird: mit Schild besser, sonst mit der Waffe.
    if (BLOCK_CODES.some((code) => input.wasPressed(code)) && this.parryCooldown === 0) {
      this.parryTimer = PARRY_WINDOW;
      this.parryCooldown = PARRY_COOLDOWN;
    }
    // Nach dem Treffer eines leichten Schlags lässt sich direkt in den Block wechseln.
    const recovering = this.state === 'attack' && this.stateTime > LIGHT_HIT[1];
    const wantBlock =
      BLOCK_CODES.some((code) => input.isDown(code)) &&
      (!this.isBusy || recovering) &&
      this.onGround &&
      !this.loadout.ranged;
    if (wantBlock && this.stats.stamina > 5) {
      this.#setState('block');
      this.stats.drainStamina(BLOCK_DRAIN, dt);
    } else if (this.state === 'block') {
      this.#setState('idle');
    }

    // Zustand aus Zeitablauf weiterführen.
    switch (this.state) {
      case 'attack':
        if (this.stateTime >= this.#attackDuration()) this.#setState('idle');
        break;
      case 'roll':
        if (this.stateTime >= ROLL_TIME) this.#setState('idle');
        break;
      case 'dodge':
        if (this.stateTime >= DODGE_TIME) this.#setState('idle');
        break;
      case 'hurt':
        if (this.stateTime >= 0.3) this.#setState('idle');
        break;
      default:
        if (this.state in MOVES && this.stateTime >= MOVES[this.state].duration) {
          this.#setState('idle');
        }
        break;
    }

    // Bewegung.
    let speed = 0;
    if (this.state === 'roll') {
      speed = ROLL_SPEED;
      mx = this.rollDir.x;
      mz = this.rollDir.z;
    } else if (this.state === 'dodge') {
      speed = DODGE_SPEED;
      mx = this.rollDir.x;
      mz = this.rollDir.z;
    } else if (this.state === 'attack') {
      speed = 1.2;
    } else if (this.state in MOVES) {
      speed = MOVES[this.state].speed;
      // Der Stoß nach vorn geschieht auch ohne Lauftaste.
      mx = this.facing.x;
      mz = this.facing.z;
    } else if (this.state === 'draw') {
      speed = 1.0;
    } else if (this.state === 'block') {
      speed = 1.6;
    } else if (this.state === 'hurt') {
      speed = 0;
    } else if (this.moving) {
      // Ohne diese Schwelle löst jeder nachgewachsene Krümel Ausdauer einen Sprint von
      // einem Schritt aus, und die Laufanimation zuckt.
      if (this.stats.stamina <= 0) this.winded = true;
      else if (this.stats.stamina >= SPRINT_RESUME) this.winded = false;
      const sprint = sprintHeld && !this.winded && this.onGround && !this.sneaking;
      speed = this.sneaking ? SNEAK_SPEED : sprint ? SPRINT_SPEED : WALK_SPEED;
      if (sprint) this.stats.drainStamina(SPRINT_DRAIN, dt);
    }
    this.noisy =
      this.state === 'attack' ||
      this.state in MOVES ||
      this.state === 'roll' ||
      this.state === 'dodge' ||
      (this.moving && speed === SPRINT_SPEED);
    const prevX = this.x;
    const prevZ = this.z;
    if (speed > 0 && (mx !== 0 || mz !== 0)) {
      this.x += mx * speed * dt;
      this.z += mz * speed * dt;
    }
    const lim = HALF_SIZE - 1;
    this.x = THREE.MathUtils.clamp(this.x, -lim, lim);
    this.z = THREE.MathUtils.clamp(this.z, -lim, lim);
    const p = { x: this.x, z: this.z };
    pushOutOfColliders(p, PLAYER_RADIUS, ctx.colliders);
    this.x = p.x;
    this.z = p.z;
    // Ins Wasser zu gehen ist nicht möglich: der Schritt wird zurückgenommen.
    if (ctx.isWater && ctx.isWater(this.x, this.z)) {
      this.x = prevX;
      this.z = prevZ;
    }
    this.groundSpeed = Math.hypot(this.x - prevX, this.z - prevZ) / dt;

    // Blickrichtung: beim Kämpfen auf den aktuellen Gegner, sonst der Bewegung nach,
    // beim Spannen des Bogens ohne Ziel der Kamera nach.
    const target = ctx.target;
    if (target && this.#facesTarget(target)) {
      const goal = Math.atan2(target.x - this.x, target.z - this.z);
      this.yaw = lerpAngle(this.yaw, goal, 1 - Math.exp(-24 * dt));
    } else if (this.state === 'draw') {
      this.yaw = lerpAngle(this.yaw, Math.atan2(fx, fz), 1 - Math.exp(-16 * dt));
    } else if (this.moving && !this.isBusy) {
      this.yaw = lerpAngle(this.yaw, Math.atan2(mx, mz), 1 - Math.exp(-16 * dt));
    }

    // Schwerkraft und Bodenkontakt.
    const ground = ctx.groundAt(this.x, this.z);
    const next = stepVertical(this, ground, GRAVITY, dt);
    if (next.onGround && !this.onGround && this.vy - GRAVITY * dt < -4) {
      this.bus.emit('player:land');
    }
    this.y = next.y;
    this.vy = next.vy;
    this.onGround = next.onGround;

    if (!this.onGround && !this.isBusy) {
      this.#setState(this.vy > 0 ? 'jump' : 'fall');
    } else if (this.onGround && (this.state === 'jump' || this.state === 'fall')) {
      this.#setState('idle');
    }
    if (this.onGround && this.state === 'idle' && this.moving) this.#setState('run');
    if (this.state === 'run' && !this.moving) this.#setState('idle');

    this.stats.update(dt);
    this.#applyPose(dt);
    this.#placeGroup();
  }

  /**
   * Beim Schlagen, Blocken und Zielen immer; im Stehen erst, wenn der Gegner einen bemerkt hat,
   * damit man sich weiter anschleichen und umsehen kann.
   */
  #facesTarget(target) {
    if (['attack', 'block', 'dodge', 'draw'].includes(this.state)) return true;
    if (this.state in MOVES) return true;
    return this.state === 'idle' && !this.moving && Boolean(target.aware) && !this.loadout.ranged;
  }

  /** Bogen: halten spannt, loslassen schießt. */
  #updateBow(dt, holding) {
    if (holding && !['roll', 'dodge', 'hurt'].includes(this.state)) {
      if (this.state !== 'draw') {
        if (this.stats.stamina > 0) this.#setState('draw');
      }
      if (this.state === 'draw') {
        this.drawTime = Math.min(DRAW_TIME, this.drawTime + dt);
      }
    } else if (this.state === 'draw') {
      const power = this.drawTime / DRAW_TIME;
      this.drawTime = 0;
      this.#setState('idle');
      if (power >= 0.2) {
        this.releaseTimer = RELEASE_TIME;
        this.bus.emit('player:shoot', { power });
      }
    }
  }

  /** @param {boolean} heavy */
  #tryAttack(heavy) {
    if (['roll', 'dodge', 'hurt'].includes(this.state)) return;
    // Laufende Sonderaktionen werden nicht abgebrochen.
    if (this.state in MOVES) return;
    if (this.state === 'block') return this.#startMove('kick');
    if (this.riposteTimer > 0) {
      this.riposteTimer = 0;
      return this.#startMove('riposte');
    }
    if (!this.onGround) return this.#startMove('leap');
    if (heavy) return this.#startMove('heavy');
    const chaining = this.state === 'attack' && this.stateTime > LIGHT_HIT[1];
    if (this.state === 'attack' && !chaining) return;
    const step = this.comboTimer > 0 ? (this.combo % 4) + 1 : 1;
    if (step === 4) {
      if (!this.#startMove('spin')) return;
      this.combo = 0;
      this.comboTimer = 0;
      return;
    }
    if (!this.stats.spendStamina(LIGHT_COST)) return;
    this.combo = step;
    this.comboTimer = COMBO_WINDOW;
    this.#startSwing('attack', {
      pose: this.loadout.melee === 'fist' ? 'punch' : 'attack',
      duration: this.#attackDuration(),
      hit: LIGHT_HIT,
      variant: step - 1,
      heavy: false,
    });
  }

  /** @param {keyof typeof MOVES} name */
  #startMove(name) {
    const move = MOVES[name];
    if (!this.stats.spendStamina(move.cost)) return false;
    this.#startSwing(name, move);
    return true;
  }

  #startSwing(state, { pose, duration, hit, variant = 0, heavy }) {
    this.swingId += 1;
    this.#setState(state);
    this.stateTime = 0;
    this.figure.setPose(pose, {
      restart: true,
      duration,
      hit: (hit[0] + hit[1]) / 2,
      variant,
    });
    this.bus.emit('player:swing', { heavy: Boolean(heavy), combo: this.combo });
  }

  /** Dauer eines leichten Angriffs; Axt ist langsamer. */
  #attackDuration() {
    return this.loadout.melee === 'axe' ? LIGHT_DURATION * 1.3 : LIGHT_DURATION;
  }

  /**
   * Mit Gegner im Blick: seitlich und zurück als Schritt, nach vorn als Rolle.
   * Ohne Gegner immer eine Rolle.
   */
  #startEvade(mx, mz, target) {
    if (target) {
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const d = Math.hypot(dx, dz) || 1;
      const facing = { x: dx / d, z: dz / d };
      const kind = dodgeKind({ x: mx, z: mz }, facing);
      if (kind !== 'forward') {
        if (!this.stats.spendStamina(DODGE_COST)) return;
        this.dodge = kind;
        this.rollDir = mx === 0 && mz === 0 ? { x: -facing.x, z: -facing.z } : { x: mx, z: mz };
        this.yaw = Math.atan2(facing.x, facing.z);
        this.#setState('dodge');
        this.bus.emit('player:roll');
        return;
      }
    }
    if (!this.stats.spendStamina(ROLL_COST)) return;
    if (mx === 0 && mz === 0) {
      mx = Math.sin(this.yaw);
      mz = Math.cos(this.yaw);
    }
    this.rollDir = { x: mx, z: mz };
    this.yaw = Math.atan2(mx, mz);
    this.#setState('roll');
    this.bus.emit('player:roll');
  }

  /**
   * Angriffsbereich, wenn das Schwert gerade trifft. Schaden berücksichtigt Waffe,
   * Combo und Fertigkeit.
   * @returns {{ x: number, z: number, facing: { x: number, z: number }, range: number, arc: number, damage: number, key: string, heavy: boolean, stagger: number, unblockable: boolean } | null}
   */
  activeHitbox() {
    const base = this.loadout.meleeDamage * this.loadout.oneHandedMult;
    const light = this.state === 'attack';
    const move = light ? null : MOVES[this.state];
    if (!light && !move) return null;
    const [a, b] = light ? LIGHT_HIT : move.hit;
    if (this.stateTime < a || this.stateTime > b) return null;
    const mult = light ? (COMBO_MULT[this.combo - 1] ?? COMBO_MULT[0]) : move.mult;
    return {
      x: this.x,
      z: this.z,
      facing: this.facing,
      range: SWORD_RANGE + (move?.reach ?? 0),
      arc: move?.arc ?? SWORD_ARC,
      damage: Math.max(1, Math.round(base * mult)),
      key: light ? `light-${this.combo}` : this.state,
      heavy: Boolean(move?.heavy),
      stagger: move?.stagger ?? 0,
      unblockable: Boolean(move?.unblockable),
    };
  }

  /**
   * Schaden annehmen: zuerst Rüstung, dann Block (wenn der Spieler dem Angreifer zugewandt ist).
   * @param {number} amount
   * @param {{ x: number, z: number }} from
   * @param {{ blockable?: boolean }} [opts] Fallen lassen sich nicht blocken
   * @returns {{ hit: boolean, blocked: boolean, damage: number, parried?: boolean }}
   */
  takeDamage(amount, from, { blockable = true } = {}) {
    if (this.stats.isDead || this.invulnerable) return { hit: false, blocked: false, damage: 0 };

    let dmg = amount * (1 - armorReduction(this.loadout.armor));
    let blocked = false;
    if (blockable && this.state === 'block') {
      const toAttacker = { x: from.x - this.x, z: from.z - this.z };
      const len = Math.hypot(toAttacker.x, toAttacker.z) || 1;
      const f = this.facing;
      const frontal = (f.x * toAttacker.x + f.z * toAttacker.z) / len > 0.3;
      if (frontal && this.parryTimer > 0) {
        this.parryTimer = 0;
        this.parryCooldown = 0;
        this.riposteTimer = RIPOSTE_TIME;
        this.bus.emit('player:blocked');
        return { hit: true, blocked: true, damage: 0, parried: true };
      }
      if (frontal && this.stats.spendStamina(BLOCK_HIT_COST)) {
        const shield = this.loadout.hasShield ? this.loadout.blockValue : null;
        const reduction = blockReduction(shield, this.loadout.blockBonus);
        this.blockRecoil = BLOCK_RECOIL;
        dmg *= 1 - reduction;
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
   * An einen anderen Ort setzen (Dungeon betreten oder verlassen). Werte bleiben erhalten.
   * @param {{ x: number, z: number, groundY: number, yaw?: number }} to
   */
  teleport({ x, z, groundY, yaw = 0 }) {
    this.x = x;
    this.z = z;
    this.y = groundY;
    this.vy = 0;
    this.yaw = yaw;
    this.onGround = true;
    this.holdTime = 0;
    this.drawTime = 0;
    this.#resetCombatTimers();
    this.#setState('idle');
    this.#placeGroup();
  }

  /**
   * Nach dem Tod an einen Punkt zurücksetzen.
   * @param {{ x: number, z: number, groundY: number }} spawn
   * @param {number} [maxHp]
   */
  respawn(spawn, maxHp) {
    if (maxHp) this.stats.maxHp = maxHp;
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
    this.drawTime = 0;
    this.#resetCombatTimers();
    this.#setState('idle');
    this.stateTime = 0;
    this.#placeGroup();
  }

  #resetCombatTimers() {
    this.riposteTimer = 0;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.blockRecoil = 0;
  }

  /** Drehung beim Drehschlag, Hüpfer und Neigung beim Ausweichschritt. */
  #applyBodyMotion() {
    const root = this.figure.root;
    root.position.y = 0;
    root.rotation.set(0, 0, 0);
    if (this.state === 'spin') {
      const t = Math.min(this.stateTime / (MOVES.spin.hit[1] + 0.05), 1);
      root.rotation.y = t * Math.PI * 2;
    } else if (this.state === 'dodge') {
      const k = Math.sin(Math.PI * Math.min(this.stateTime / DODGE_TIME, 1));
      root.position.y = k * 0.3;
      if (this.dodge === 'back') root.rotation.x = -0.3 * k;
      else root.rotation.z = (this.dodge === 'left' ? -0.4 : 0.4) * k;
    }
  }

  #applyPose(dt) {
    const f = this.figure;
    this.#applyBodyMotion();
    switch (this.state) {
      case 'attack':
      case 'heavy':
      case 'spin':
      case 'kick':
      case 'leap':
      case 'riposte':
        // Die Pose hat #startSwing gesetzt.
        break;
      case 'dodge':
        f.setPose('dodge');
        break;
      case 'block':
        f.setPose(this.blockRecoil > 0 ? 'blockhit' : 'block');
        break;
      case 'roll':
        f.setPose('roll', { duration: ROLL_TIME });
        break;
      case 'draw':
        f.setPose('draw', { duration: DRAW_TIME });
        break;
      case 'run':
        f.setPose(this.sneaking ? 'sneak' : this.groundSpeed > WALK_SPEED + 0.5 ? 'sprint' : 'run');
        break;
      case 'idle':
        if (this.releaseTimer > 0) f.setPose('release');
        else f.setPose(this.sneaking ? 'sneak' : 'idle');
        break;
      default:
        f.setPose(this.state);
    }
    f.update(dt, this.groundSpeed);
  }

  #placeGroup() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
  }
}

/**
 * Winkel weich in Richtung eines Zielwinkels drehen (kürzester Weg).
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
