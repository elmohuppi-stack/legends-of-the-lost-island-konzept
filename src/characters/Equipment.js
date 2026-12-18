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

/**
 * Axt: langer Stiel, breiter Kopf. Wie das Schwert mit Griff im Ursprung.
 * @returns {THREE.Group}
 */
export function createAxe() {
  const axe = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4426', roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#8d959f',
    metalness: 0.5,
    roughness: 0.4,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), woodMat);
  shaft.position.y = 0.3;
  axe.add(shaft);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.04), headMat);
  head.position.set(0.08, 0.7, 0);
  head.castShadow = true;
  axe.add(head);

  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.05), headMat);
  edge.position.set(0.17, 0.7, 0);
  axe.add(edge);

  axe.rotation.x = -0.2;
  return axe;
}

/**
 * Bogen: halbrunder Bogen mit Sehne, in der linken Hand gehalten.
 * @returns {THREE.Group}
 */
export function createBow() {
  const bow = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7a4f2a', roughness: 0.8 });
  const stringMat = new THREE.MeshStandardMaterial({ color: '#e8e0c8' });

  const limb = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.028, 6, 18, Math.PI * 1.2), woodMat);
  limb.rotation.z = -Math.PI * 0.6;
  limb.castShadow = true;
  bow.add(limb);

  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 4), stringMat);
  string.position.set(-0.2, 0, 0);
  bow.add(string);

  bow.rotation.y = Math.PI / 2;
  return bow;
}
