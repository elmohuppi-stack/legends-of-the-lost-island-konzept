import * as THREE from 'three';

const DARK = new THREE.MeshBasicMaterial({ color: '#05040a' });

const stone = (color) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });

/**
 * Sichtbarer Eingang eines Dungeons auf der Insel. Die Öffnung zeigt zur Inselmitte.
 * @param {{ x: number, z: number, kind: 'cave'|'crypt'|'tower' }} entrance
 * @param {(x: number, z: number) => number} groundAt
 * @returns {{ group: THREE.Group, colliders: { x: number, z: number, r: number }[],
 *   door: { x: number, z: number, yaw: number } }} door: Stelle vor der Öffnung, yaw: Blick nach außen
 */
export function buildEntrance({ x, z, kind }, groundAt) {
  const yaw = Math.atan2(-x, -z);
  const group = new THREE.Group();
  group.position.set(x, groundAt(x, z), z);
  group.rotation.y = yaw;

  /** Lokale Position (vorne = +z) in Weltkoordinaten. */
  const toWorld = (lx, lz) => ({
    x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
    z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
  });
  const add = (mesh, lx, ly, lz) => {
    mesh.position.set(lx, ly, lz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Dunkle Öffnung, reicht tief nach unten, damit sie auch am Hang geschlossen wirkt.
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(2, 4.4), DARK);
  opening.position.set(0, 0.2, 0.05);
  group.add(opening);

  if (kind === 'cave') {
    const mat = stone('#6e6259');
    const rock = new THREE.DodecahedronGeometry(1.3, 0);
    for (const [lx, ly, lz, s] of [
      [-2, 0.6, -0.4, 1.2],
      [2, 0.5, -0.4, 1.1],
      [-1.2, 2.5, -0.6, 1],
      [1.2, 2.6, -0.6, 1],
      [0, 3, -0.9, 1.2],
      [0, 0.8, -2.2, 2],
    ]) {
      const m = add(new THREE.Mesh(rock, mat), lx, ly, lz);
      m.scale.setScalar(s);
      m.rotation.set(lx, ly, lz);
    }
  } else if (kind === 'crypt') {
    const mat = stone('#6b7484');
    add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 5, 0.9), mat), -1.35, 0, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 5, 0.9), mat), 1.35, 0, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.6, 1.2), mat), 0, 2.7, 0);
    const roof = add(new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 4), mat), 0, 3.6, -0.2);
    roof.rotation.y = Math.PI / 4;
    add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 5, 2.4), mat), 0, 0, -1.3);
  } else {
    const mat = stone('#9b9484');
    // Runder Turmstumpf mit abgebrochenem Rand.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const height = 4 + ((i * 5) % 7) * 0.6;
      const m = add(
        new THREE.Mesh(new THREE.BoxGeometry(1.2, height, 0.8), mat),
        Math.sin(a) * 2.4,
        height / 2 - 1,
        Math.cos(a) * 2.4 - 2.6,
      );
      m.rotation.y = a;
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 0.6), mat), -1.25, 0.1, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 0.6), mat), 1.25, 0.1, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 0.7), mat), 0, 2.6, 0);
  }

  const back = toWorld(0, -2);
  const left = toWorld(-1.7, -0.2);
  const right = toWorld(1.7, -0.2);
  const door = toWorld(0, 1.3);
  return {
    group,
    colliders: [
      { ...back, r: kind === 'tower' ? 2.8 : 2 },
      { ...left, r: 0.8 },
      { ...right, r: 0.8 },
    ],
    door: { ...door, yaw },
  };
}
