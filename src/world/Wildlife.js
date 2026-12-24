import * as THREE from 'three';
import { heightAt, WATER_LEVEL } from './Terrain.js';
import { seededRandom } from './Props.js';

const BIRDS = 14;
const BUTTERFLIES = 16;
const FIREFLIES = 140;
const PUFFS = 16;
/** Schmetterlinge und Glühwürmchen halten sich in diesem Umkreis um die Figur auf. */
const AROUND = 18;

/** Ein Flügel als Dreieck, Ansatz im Ursprung, Spitze nach +x. */
function wingGeometry(length, depth) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, depth, 0, 0, -depth, length, 0, -depth * 0.4], 3),
  );
  return geo;
}

/** Wert in das Fenster [mitte - radius, mitte + radius] zurückholen. */
function wrap(value, center, radius) {
  const span = radius * 2;
  return center + ((((value - center + radius) % span) + span) % span) - radius;
}

/**
 * Belebung ohne Spielwirkung: Vogelschwärme, Schmetterlinge am Tag,
 * Glühwürmchen in der Nacht und Rauch aus den Schornsteinen.
 */
export class Wildlife {
  /** @param {{ x: number, y: number, z: number }[]} chimneys */
  constructor(chimneys = []) {
    this.group = new THREE.Group();
    this.chimneys = chimneys;
    this.time = 0;
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
    const rand = seededRandom(91);

    this.birds = this.#mesh(
      wingGeometry(0.75, 0.2),
      new THREE.MeshBasicMaterial({ color: '#2b2f38', side: THREE.DoubleSide }),
      BIRDS * 2,
    );
    this.birdData = Array.from({ length: BIRDS }, (_, i) => ({
      flock: i % 2,
      lag: rand() * 0.5,
      side: (rand() - 0.5) * 8,
      lift: rand() * 3,
      beat: 7 + rand() * 3,
    }));

    this.butterflies = this.#mesh(
      wingGeometry(0.13, 0.08),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      BUTTERFLIES * 2,
    );
    const hues = ['#ffd23f', '#ff8a3d', '#f4f1ff', '#6fb4ff'];
    this.butterflyData = Array.from({ length: BUTTERFLIES }, (_, i) => {
      const color = new THREE.Color(hues[i % hues.length]);
      this.butterflies.setColorAt(i * 2, color);
      this.butterflies.setColorAt(i * 2 + 1, color);
      return {
        x: (rand() - 0.5) * AROUND * 2,
        z: (rand() - 0.5) * AROUND * 2,
        phase: rand() * 10,
        height: 0.5 + rand() * 0.8,
      };
    });

    this.fireflyData = Array.from({ length: FIREFLIES }, () => ({
      x: (rand() - 0.5) * AROUND * 2,
      z: (rand() - 0.5) * AROUND * 2,
      phase: rand() * 20,
      height: 0.3 + rand() * 1.6,
    }));
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FIREFLIES * 3), 3));
    this.fireflies = new THREE.Points(
      points,
      new THREE.PointsMaterial({
        color: '#e8ff7a',
        size: 0.09,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    // Runde statt quadratische Punkte.
    this.fireflies.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        'void main() {\n  if (length(gl_PointCoord - 0.5) > 0.5) discard;',
      );
    };
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);

    this.smoke = this.#mesh(
      new THREE.IcosahedronGeometry(0.22, 1),
      new THREE.MeshLambertMaterial({
        color: '#d9d9de',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
      Math.max(1, chimneys.length * PUFFS),
    );
    this.smoke.visible = chimneys.length > 0;
  }

  #mesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  #place(mesh, index, x, y, z, yaw, roll, scale) {
    const d = this.dummy;
    d.position.set(x, y, z);
    d.rotation.set(0, yaw, roll);
    d.scale.setScalar(scale);
    d.updateMatrix();
    mesh.setMatrixAt(index, d.matrix);
  }

  /** Beide Flügel eines Tiers; der linke ist der gespiegelte rechte. */
  #wings(mesh, i, x, y, z, yaw, flap, scale = 1) {
    this.#place(mesh, i * 2, x, y, z, yaw, flap, scale);
    this.#place(mesh, i * 2 + 1, x, y, z, yaw + Math.PI, flap, scale);
  }

  /**
   * @param {number} dt
   * @param {{ focus: { x: number, z: number }, night: number }} ctx
   */
  update(dt, { focus, night }) {
    this.time += dt;
    const t = this.time;

    this.birds.visible = night < 0.5;
    if (this.birds.visible) {
      this.birdData.forEach((b, i) => {
        // Zwei Schwärme kreisen weit über der Insel.
        const radius = b.flock ? 55 : 30;
        const a = t * (b.flock ? -0.09 : 0.14) + b.lag + b.flock * 2;
        const cx = b.flock ? 30 : -15;
        const x = cx + Math.cos(a) * (radius + b.side);
        const z = Math.sin(a) * (radius + b.side);
        const y = 16 + b.flock * 6 + b.lift + Math.sin(t * 0.6 + i) * 0.8;
        // Flugrichtung ist die Tangente der Kreisbahn.
        const yaw = b.flock ? Math.PI - a : -a;
        this.#wings(this.birds, i, x, y, z, yaw, Math.sin(t * b.beat + i) * 0.55);
      });
      this.birds.instanceMatrix.needsUpdate = true;
    }

    this.butterflies.visible = night < 0.4;
    if (this.butterflies.visible) {
      this.butterflyData.forEach((b, i) => {
        const vx = Math.sin(t * 0.5 + b.phase) + 0.5 * Math.sin(t * 1.3 + b.phase * 3);
        const vz = Math.cos(t * 0.4 + b.phase * 2);
        b.x = wrap(b.x + vx * dt * 0.8, focus.x, AROUND);
        b.z = wrap(b.z + vz * dt * 0.8, focus.z, AROUND);
        const ground = heightAt(b.x, b.z);
        const y = ground + b.height + Math.sin(t * 3 + b.phase) * 0.18;
        // Nicht über dem Meer.
        const scale = ground > WATER_LEVEL + 0.5 ? 1 : 0;
        const flap = Math.abs(Math.sin(t * 11 + b.phase)) * 1.2;
        this.#wings(this.butterflies, i, b.x, y, b.z, Math.atan2(vx, vz), flap, scale);
      });
      this.butterflies.instanceMatrix.needsUpdate = true;
    }

    this.fireflies.visible = night > 0.3;
    if (this.fireflies.visible) {
      const pos = this.fireflies.geometry.attributes.position;
      this.fireflyData.forEach((f, i) => {
        f.x = wrap(f.x + Math.sin(t * 0.7 + f.phase) * dt * 0.3, focus.x, AROUND);
        f.z = wrap(f.z + Math.cos(t * 0.6 + f.phase) * dt * 0.3, focus.z, AROUND);
        // Aufleuchten und verlöschen: dunkle Würmchen verschwinden unter dem Boden.
        const lit = Math.sin(t * 1.4 + f.phase * 4) > -0.2;
        const y = heightAt(f.x, f.z) + f.height + Math.sin(t + f.phase) * 0.25;
        pos.setXYZ(i, f.x, lit ? y : -50, f.z);
      });
      pos.needsUpdate = true;
      this.fireflies.material.opacity = Math.min(1, (night - 0.3) * 2);
    }

    if (this.smoke.visible) {
      this.chimneys.forEach((c, n) => {
        for (let k = 0; k < PUFFS; k++) {
          const age = (t * 0.16 + k / PUFFS + n * 0.37) % 1;
          const size = (0.85 + age * 1.5) * (1 - Math.max(0, age - 0.7) / 0.3);
          this.#place(
            this.smoke,
            n * PUFFS + k,
            c.x + age * age * 1.8 + Math.sin(t + k * 2) * 0.08,
            c.y + age * 2.6,
            c.z + age * age * 0.8,
            k,
            0,
            size,
          );
        }
      });
      this.smoke.instanceMatrix.needsUpdate = true;
    }
  }
}
