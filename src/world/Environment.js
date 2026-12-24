import * as THREE from 'three';

/**
 * Grundausstattung der Szene: Himmel, Nebel und Licht. Das Gelände kommt aus Level.js.
 * Die Beleuchtung wechselt mit der Tageszeit, siehe applyLighting().
 *
 * @param {THREE.Scene} scene Szene, in die alles eingehängt wird.
 * @returns {{ sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight }}
 */
export function createEnvironment(scene) {
  scene.background = new THREE.Color('#9fd3e8');
  scene.fog = new THREE.Fog('#9fd3e8', 60, 220);

  const hemi = new THREE.HemisphereLight('#ffffff', '#5a7a3a', 1.1);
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

  return { sun, hemi };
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
  scene.fog.near = 60;
  scene.fog.far = 220;
  env.sun.intensity = lighting.sun;
  env.hemi.intensity = lighting.hemi;
  env.sun.position.set(lighting.sunPosition.x, lighting.sunPosition.y, lighting.sunPosition.z);
}

/**
 * Licht in einem Dungeon: unabhängig von der Tageszeit, dunkel mit nahem Nebel.
 * @param {{ sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight }} env
 * @param {THREE.Scene} scene
 * @param {{ sky: string, hemi: number, sun: number, fogNear: number, fogFar: number }} theme
 */
export function applyAmbience(env, scene, theme) {
  scene.background.set(theme.sky);
  scene.fog.color.set(theme.sky);
  scene.fog.near = theme.fogNear;
  scene.fog.far = theme.fogFar;
  env.sun.intensity = theme.sun;
  env.hemi.intensity = theme.hemi;
}
