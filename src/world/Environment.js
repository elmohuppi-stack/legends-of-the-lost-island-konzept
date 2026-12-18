import * as THREE from 'three';

/**
 * Grundausstattung der Szene: Himmel, Nebel, Licht und Boden (Platzhalter).
 * Der Boden hat noch keine echte Geländeform, das kommt in Phase 1.
 *
 * @param {THREE.Scene} scene Szene, in die alles eingehängt wird.
 * @returns {{ ground: THREE.Mesh }}
 */
export function createEnvironment(scene) {
  scene.background = new THREE.Color('#9fd3e8');
  scene.fog = new THREE.Fog('#9fd3e8', 60, 220);

  scene.add(new THREE.HemisphereLight('#ffffff', '#5a7a3a', 1.1));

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
  scene.add(sun);
  scene.add(sun.target);

  const groundMat = new THREE.MeshStandardMaterial({ color: '#7fb35a', roughness: 0.9 });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200), groundMat);
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  return { ground };
}
