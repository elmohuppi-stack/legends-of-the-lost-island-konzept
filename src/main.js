import * as THREE from 'three';
import { Game } from './engine/Game.js';
import { Physics } from './engine/Physics.js';
import { ThirdPersonCamera } from './engine/ThirdPersonCamera.js';
import { createEnvironment } from './world/Environment.js';
import { Level } from './world/Level.js';
import { Player } from './characters/Player.js';
import { CombatSystem } from './combat/CombatSystem.js';
import { Effects } from './effects/Effects.js';
import { Sound } from './audio/Sound.js';
import { Hud } from './ui/Hud.js';
import { Debug } from './ui/Debug.js';

const RESPAWN_DELAY = 2.5;
const ENEMY_NEAR_RANGE = 6;
const CHEST_GOLD = 25;

/**
 * Einstiegspunkt. Phase 1: Landschaft, Spielerfigur mit Schwert,
 * ein Goblin-Lager, Truhe, Kisten, HUD und Tod mit Neustart.
 */
async function boot() {
  const canvas = document.getElementById('game');
  const fpsElement = document.getElementById('fps');

  const physics = await Physics.create();
  const game = new Game(canvas);
  const { scene, camera, input, bus } = game;
  createEnvironment(scene);

  const level = new Level({ scene, physics });
  const player = new Player({ scene, input, bus });
  player.respawn(level.spawn);
  const effects = new Effects(scene);
  const sound = new Sound(bus);
  const hud = new Hud();
  const tpCam = new ThirdPersonCamera(camera);
  const combat = new CombatSystem({
    player,
    getGoblins: () => level.goblins,
    crates: level.crates,
    bus,
    game,
    effects,
  });
  const debug = new Debug(bus, fpsElement);

  let gold = 0;
  let respawnTimer = 0;
  let dead = false;

  bus.on('player:died', () => {
    dead = true;
    respawnTimer = RESPAWN_DELAY;
    hud.setFade(true);
  });

  // Spieler: Bewegung, Kampf, Ausweichen.
  game.addSystem({
    update(dt) {
      const enemyNear = level.goblins.some(
        (g) => g.alive && Math.hypot(g.x - player.x, g.z - player.z) < ENEMY_NEAR_RANGE,
      );
      player.update(dt, {
        cameraYaw: tpCam.yaw,
        enemyNear,
        colliders: level.colliders,
        groundAt: level.groundAt,
      });
    },
  });

  // Interaktion mit der Truhe.
  game.addSystem({
    update(dt) {
      level.chest.update(dt);
      const p = player.position;
      if (level.chest.canInteract(p) && !dead) {
        hud.setPrompt('E  Truhe öffnen');
        if (input.wasPressed('KeyE') && level.chest.open()) {
          gold += CHEST_GOLD;
          bus.emit('chest:opened');
          hud.toast(`Du findest ${CHEST_GOLD} Gold!`);
        }
      } else {
        hud.setPrompt(null);
      }
    },
  });

  // Goblins und Kampf.
  game.addSystem({
    update(dt) {
      for (const g of level.goblins) {
        g.update(dt, { player: player.position, playerDead: player.stats.isDead });
      }
      combat.update(dt);
    },
  });

  // Physik für Kisten.
  game.addSystem({
    update(dt) {
      physics.step(dt);
      level.crates.sync();
    },
  });

  // Kamera, Effekte, HUD und Neustart nach dem Tod.
  game.addSystem({
    update(dt) {
      tpCam.update(dt, {
        focus: player.position,
        colliders: level.colliders,
        groundAt: level.groundAt,
        shake: effects.shakeOffset,
        mouse: { dx: input.mouseDelta.x, dy: input.mouseDelta.y, locked: input.locked },
      });
      effects.update(dt);
      hud.update(player.stats, gold);
      hud.tick(dt);

      if (dead) {
        respawnTimer -= dt;
        if (respawnTimer <= 0) {
          dead = false;
          level.reset();
          player.respawn(level.spawn);
          hud.setFade(false);
          hud.toast('Du erwachst am Startpunkt');
        }
      }
    },
  });

  // Debug-Panel und Physik-Linien (nur Anzeige, keine Simulation).
  const debugLines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }),
  );
  debugLines.frustumCulled = false;
  debugLines.renderOrder = 999;
  debugLines.visible = false;
  scene.add(debugLines);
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
  window.__level = level;
  window.__player = player;
  window.__sound = sound;
}

boot().catch((err) => {
  console.error(err);
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = `Fehler beim Start: ${err.message}`;
});
