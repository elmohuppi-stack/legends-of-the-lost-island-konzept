import * as THREE from 'three';
import { Game } from './engine/Game.js';
import { Physics } from './engine/Physics.js';
import { createEnvironment } from './world/Environment.js';
import { PhysicsDemo } from './world/PhysicsDemo.js';
import { Debug } from './ui/Debug.js';

/**
 * Einstiegspunkt. Phase 0: Szene mit Boden, Licht, Freiflug-Kamera,
 * Physik-Demo und Debug-Werkzeugen.
 */
async function boot() {
  const canvas = document.getElementById('game');
  const fpsElement = document.getElementById('fps');

  const physics = await Physics.create();
  const game = new Game(canvas);
  createEnvironment(game.scene);

  const camera = game.camera;
  const look = { yaw: 0, pitch: -0.15 };
  camera.position.set(0, 3, 12);

  const MOVE_SPEED = 8;
  const MOUSE_SENSITIVITY = 0.0025;
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();
  const dir = new THREE.Vector3();

  // Freiflug-Kamera (nur Phase 0): Maus dreht, WASD bewegt.
  game.addSystem({
    update(dt) {
      const { x, y } = game.input.mouseDelta;
      if (game.input.locked) {
        look.yaw -= x * MOUSE_SENSITIVITY;
        look.pitch = THREE.MathUtils.clamp(look.pitch - y * MOUSE_SENSITIVITY, -1.2, 0.6);
      }

      forward.set(-Math.sin(look.yaw), 0, -Math.cos(look.yaw));
      right.set(-forward.z, 0, forward.x);
      move.set(0, 0, 0);
      if (game.input.isDown('KeyW')) move.add(forward);
      if (game.input.isDown('KeyS')) move.sub(forward);
      if (game.input.isDown('KeyD')) move.add(right);
      if (game.input.isDown('KeyA')) move.sub(right);
      if (move.lengthSq() > 0) {
        camera.position.addScaledVector(move.normalize(), MOVE_SPEED * dt);
      }
      camera.position.y = Math.max(camera.position.y, 1);
    },
    render() {
      dir.set(
        -Math.sin(look.yaw) * Math.cos(look.pitch),
        Math.sin(look.pitch),
        -Math.cos(look.yaw) * Math.cos(look.pitch),
      );
      camera.lookAt(camera.position.clone().add(dir));
    },
  });

  // Statischer Boden als Physik-Körper (Oberkante bei y = 0, passend zur Grafik).
  physics.addBox(0, -0.5, 0, 100, 0.5, 100, false);

  // Physik-Demo: Boxen-Stapel und Wurf mit Leertaste.
  game.addSystem(
    new PhysicsDemo({
      scene: game.scene,
      physics,
      input: game.input,
      camera,
    }),
  );

  // Physik-Schritt mit fester Schrittweite.
  game.addSystem({
    update(dt) {
      physics.step(dt);
    },
  });

  // Physik-Debug-Linien (ein-/ausschaltbar über F1 → "Physik-Debug").
  const debug = new Debug(game.bus, fpsElement);
  const debugLines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }),
  );
  debugLines.frustumCulled = false;
  debugLines.renderOrder = 999;
  debugLines.visible = false;
  game.scene.add(debugLines);

  game.addSystem({
    update() {},
    render() {
      debug.update();
      debugLines.visible = debug.params.physicsDebug;
      if (debugLines.visible) {
        const { vertices, colors } = physics.debugBuffers();
        debugLines.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
        debugLines.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
      }
    },
    dispose() {
      debug.dispose();
    },
  });

  game.start();
  window.__game = game; // für Konsole und Tests
}

boot().catch((err) => {
  console.error(err);
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = `Fehler beim Start: ${err.message}`;
});
