import * as THREE from 'three';
import { EventBus } from './EventBus.js';
import { Renderer } from './Renderer.js';
import { Input } from './Input.js';
import { FixedTimestep, FIXED_STEP } from './Time.js';
import { Interpolation } from './Interpolation.js';

/**
 * Game Loop: feste Simulationsschritte für Physik und Gameplay,
 * ein Render pro Frame. Systeme registrieren sich über `addSystem`.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.bus = new EventBus();
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas, this.bus);
    this.timestep = new FixedTimestep(FIXED_STEP);
    this.systems = [];
    this.interpolation = new Interpolation();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
    this.lastTime = 0;
    this.running = false;
    this.frame = 0;
    this.simTime = 0;
    this.hitStopLeft = 0;
  }

  /**
   * Friert die Simulation für kurze Zeit ein (Trefferwirkung).
   * Rendering läuft weiter, damit der Moment sichtbar bleibt.
   * @param {number} seconds
   */
  hitStop(seconds) {
    this.hitStopLeft = Math.max(this.hitStopLeft, seconds);
  }

  /**
   * System mit `update(dt)` und optional `render(alpha)`, `dispose()`.
   * @param {{ update: (dt: number) => void, render?: (alpha: number) => void, dispose?: () => void }} system
   */
  addSystem(system) {
    this.systems.push(system);
    return system;
  }

  /** Startet die Schleife. */
  start() {
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    for (const system of this.systems) system.dispose?.();
    this.input.dispose();
  }

  tick = (now) => {
    if (!this.running) return;
    const frameSeconds = (now - this.lastTime) / 1000;
    this.lastTime = now;

    let steps = 0;
    if (this.hitStopLeft > 0) {
      this.hitStopLeft -= frameSeconds;
    } else {
      steps = this.timestep.consume(frameSeconds);
    }
    for (let i = 0; i < steps; i++) {
      this.interpolation.capture([this.camera, ...this.scene.children]);
      for (const system of this.systems) system.update(FIXED_STEP);
      this.simTime += FIXED_STEP;
      this.frame += 1;
      // Eingaben, die während des Schritts gedrückt wurden, sind nun verarbeitet.
      this.input.endFrame();
    }

    const alpha = this.timestep.alpha;
    for (const system of this.systems) system.render?.(alpha);
    this.interpolation.apply(alpha);
    this.renderer.render(this.scene, this.camera);
    this.interpolation.restore();

    requestAnimationFrame(this.tick);
  };
}
