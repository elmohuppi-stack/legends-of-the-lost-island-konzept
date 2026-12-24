import * as THREE from 'three';
import { Sky } from './Sky.js';

/** Dunst auf der Insel: beginnt kurz hinter der Figur und schluckt die Ferne. */
const HAZE_NEAR = 22;
const HAZE_FAR = 210;

/**
 * Grundausstattung der Szene: Himmel, Nebel und Licht. Das Gelände kommt aus Level.js.
 * Die Beleuchtung wechselt mit der Tageszeit, siehe applyLighting().
 *
 * @param {THREE.Scene} scene Szene, in die alles eingehängt wird.
 * @returns {{ sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, sky: Sky }}
 */
export function createEnvironment(scene) {
  scene.background = new THREE.Color('#c6e0ea');
  scene.fog = new THREE.Fog('#c6e0ea', HAZE_NEAR, HAZE_FAR);
  const sky = new Sky(scene);

  const hemi = new THREE.HemisphereLight('#e4f0ff', '#6a7a42', 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff3d6', 2.2);
  sun.position.set(30, 50, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 40;
  sun.shadow.camera.left = -s;
  sun.shadow.camera.right = s;
  sun.shadow.camera.top = s;
  sun.shadow.camera.bottom = -s;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 150;
  // Gegen Streifen auf runden Flächen, vor allem in Gesichtern.
  sun.shadow.normalBias = 0.06;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);

  return { sun, hemi, sky };
}

/**
 * Setzt Himmel, Nebel und Lichtstärken auf den Stand einer Tageszeit.
 * @param {{ sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight }} env Rückgabe von createEnvironment.
 * @param {THREE.Scene} scene
 * @param {ReturnType<import('./DayCycle.js').lightingAt>} lighting Rückgabe von lightingAt.
 */
export function applyLighting(env, scene, lighting) {
  scene.background.copy(lighting.sky);
  scene.fog.color.copy(lighting.sky);
  scene.fog.near = HAZE_NEAR;
  scene.fog.far = HAZE_FAR;
  env.sky.group.visible = true;
  env.sky.apply(lighting);
  env.sun.intensity = lighting.sun;
  env.hemi.intensity = lighting.hemi;
}

/**
 * Licht in einem Dungeon: unabhängig von der Tageszeit, dunkel mit nahem Nebel.
 * @param {{ sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight }} env
 * @param {THREE.Scene} scene
 * @param {{ sky: string, hemi: number, sun: number, fogNear: number, fogFar: number }} theme
 */
export function applyAmbience(env, scene, theme) {
  env.sky.group.visible = false;
  scene.background.set(theme.sky);
  scene.fog.color.set(theme.sky);
  scene.fog.near = theme.fogNear;
  scene.fog.far = theme.fogFar;
  env.sun.intensity = theme.sun;
  env.hemi.intensity = theme.hemi;
}

/**
 * Verschiebt Sonne und Schattenbereich mit der Figur, damit es überall Schatten gibt.
 * Nach applyLighting/applyAmbience aufrufen. Gerundet, damit die Schattenkanten ruhig bleiben.
 * @param {{ sun: THREE.DirectionalLight }} env
 * @param {{ x: number, z: number }} focus
 * @param {{ x: number, y: number, z: number }} offset Richtung und Abstand zur Sonne
 */
export function followSun(env, focus, offset) {
  const x = Math.round(focus.x);
  const z = Math.round(focus.z);
  env.sun.target.position.set(x, 0, z);
  env.sun.position.set(x + offset.x, offset.y, z + offset.z);
}
