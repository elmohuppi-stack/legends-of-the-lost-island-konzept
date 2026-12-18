import * as THREE from 'three';

/**
 * Ausrüstungsteile. Jedes Teil ist eine Group, die an einem Socket der Figur hängt.
 */

/**
 * Einfaches Schwert: Klinge, Parierstange, Griff, Knauf. Die Spitze liegt
 * in +y, der Griff im Ursprung, damit die Hand am Griff sitzt.
 * @returns {THREE.Group}
 */
export function createSword() {
  const sword = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#d9dee6',
    metalness: 0.6,
    roughness: 0.35,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: '#c9a227',
    metalness: 0.5,
    roughness: 0.4,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.8 });

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.75, 0.025), bladeMat);
  blade.position.y = 0.55;
  blade.castShadow = true;
  sword.add(blade);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), guardMat);
  guard.position.y = 0.16;
  guard.castShadow = true;
  sword.add(guard);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), gripMat);
  grip.position.y = 0.02;
  sword.add(grip);

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), guardMat);
  pommel.position.y = -0.1;
  sword.add(pommel);

  // Leicht nach vorne gekippt, wie in einer Kampfhaltung.
  sword.rotation.x = -0.2;
  return sword;
}
