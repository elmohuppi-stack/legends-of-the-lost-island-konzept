import * as THREE from 'three';

/**
 * Das Dorf: vier Häuser, Marktstand, Brunnen und Zaun. Reine Geometrie, keine Logik.
 * @param {THREE.Scene} scene
 * @param {{ x: number, z: number }} center
 * @param {(x: number, z: number) => number} groundAt
 * @returns {{ colliders: { x: number, z: number, r: number }[],
 *   chimneys: { x: number, y: number, z: number }[] }}
 */
export function buildVillage(scene, center, groundAt) {
  const wall = new THREE.MeshStandardMaterial({ color: '#e0cfb0', roughness: 0.9 });
  const beam = new THREE.MeshStandardMaterial({ color: '#6b4426', roughness: 0.9 });
  const roofA = new THREE.MeshStandardMaterial({ color: '#b5543a', roughness: 0.8 });
  const roofB = new THREE.MeshStandardMaterial({ color: '#4a6a8a', roughness: 0.8 });
  const stone = new THREE.MeshStandardMaterial({
    color: '#8a8f99',
    roughness: 0.9,
    flatShading: true,
  });
  const colliders = [];
  const chimneys = [];

  const house = (x, z, yaw, roof, w = 4, d = 3.6) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), wall);
    body.position.y = 1.2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.6, 4), roof);
    rf.rotation.y = Math.PI / 4;
    rf.position.y = 3.2;
    rf.castShadow = true;
    g.add(rf);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.08), beam);
    door.position.set(0, 0.7, d / 2 + 0.02);
    g.add(door);
    const timber = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.12, d + 0.05), beam);
    timber.position.y = 2.45;
    g.add(timber);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, 0.4), stone);
    chimney.position.set(w * 0.25, 3.3, -d * 0.18);
    chimney.castShadow = true;
    g.add(chimney);
    g.position.set(x, groundAt(x, z), z);
    g.rotation.y = yaw;
    scene.add(g);
    g.updateMatrixWorld(true);
    const top = chimney.localToWorld(new THREE.Vector3(0, 0.7, 0));
    chimneys.push({ x: top.x, y: top.y, z: top.z });
    colliders.push({ x, z, r: Math.max(w, d) * 0.6 });
  };

  house(center.x - 5, center.z - 6, 0, roofA);
  house(center.x + 5, center.z - 6, 0, roofB, 3.6, 4);
  house(center.x - 7, center.z + 5, Math.PI / 2, roofB);
  house(center.x + 6, center.z + 5, -0.2, roofA, 4.2, 3.4);

  // Marktstand in der Mitte.
  const stall = new THREE.Group();
  for (const sx of [-0.9, 0.9]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), beam);
    post.position.set(sx, 1.1, 0);
    stall.add(post);
  }
  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.8), roofA);
  awning.position.set(0, 2.2, 0);
  awning.rotation.x = 0.12;
  stall.add(awning);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 0.6), beam);
  counter.position.set(0, 0.45, 0.8);
  stall.add(counter);
  stall.position.set(center.x + 0.5, groundAt(center.x, center.z), center.z - 0.5);
  stall.rotation.y = 0.3;
  scene.add(stall);
  colliders.push({ x: center.x + 0.5, z: center.z - 0.5, r: 1.2 });

  // Brunnen.
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.9, 10), stone);
  well.position.set(center.x - 1.5, groundAt(center.x, center.z) + 0.45, center.z + 1.8);
  well.castShadow = true;
  scene.add(well);
  colliders.push({ x: center.x - 1.5, z: center.z + 1.8, r: 0.85 });

  // Zaun als lose Pfosten am Rand.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = center.x + Math.cos(a) * 15;
    const z = center.z + Math.sin(a) * 15;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 6), beam);
    post.position.set(x, groundAt(x, z) + 0.55, z);
    post.castShadow = true;
    scene.add(post);
    colliders.push({ x, z, r: 0.15 });
  }

  return { colliders, chimneys };
}
