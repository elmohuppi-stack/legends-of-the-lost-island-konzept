import * as THREE from 'three';

/**
 * Spielzeugfigur aus einfachen Teilen an einem gemeinsamen Skelett.
 * Jedes Gelenk ist eine Group (Pivot), die Teile hängen daran. Posen sind
 * Zielwinkel, zu denen die Gelenke weich interpoliert werden: das wirkt
 * bewusst mechanisch und spielzeughaft.
 *
 * Sockets (Befestigungspunkte für Ausrüstung): `handR`, `handL`, `head`.
 */

/** @typedef {'idle'|'run'|'jump'|'fall'|'attack'|'heavy'|'block'|'hurt'|'dead'|'roll'|'sad'} Pose */

/**
 * @typedef {object} FigureColors
 * @property {string} skin
 * @property {string} tunic
 * @property {string} pants
 * @property {string} hair
 * @property {string} [accent]
 */

const JOINT_SPEED = 14;

/**
 * @param {THREE.Material} material
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {number} [y=0] Mittelpunkt-Höhe relativ zum Gelenk
 */
function box(material, w, h, d, y = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.y = y;
  mesh.castShadow = true;
  return mesh;
}

export class ToyFigure {
  /**
   * @param {FigureColors} colors
   * @param {object} [opts]
   * @param {number} [opts.scale=1]
   * @param {boolean} [opts.ears=false] Große Ohren (Goblin)
   */
  constructor(colors, { scale = 1, ears = false } = {}) {
    this.root = new THREE.Group();
    this.root.scale.setScalar(scale);

    const skin = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.55 });
    const tunic = new THREE.MeshStandardMaterial({ color: colors.tunic, roughness: 0.7 });
    const pants = new THREE.MeshStandardMaterial({ color: colors.pants, roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: colors.hair, roughness: 0.9 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1d1d1d' });
    this.materials = { skin, tunic, pants, hairMat };

    // Hüfte ist das Wurzelgelenk; alles andere hängt daran.
    this.hips = new THREE.Group();
    this.hips.position.y = 0.72;
    this.root.add(this.hips);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    this.tunicBox = box(tunic, 0.52, 0.56, 0.32, 0.28);
    this.torso.add(this.tunicBox);

    // Rücken-Socket für Umhang.
    this.back = new THREE.Group();
    this.back.position.set(0, 0.5, -0.19);
    this.torso.add(this.back);

    // Kopf: großer runder Kopf, wie bei Spielzeugfiguren.
    this.head = new THREE.Group();
    this.head.position.y = 0.66;
    this.torso.add(this.head);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), skin);
    headMesh.position.y = 0.2;
    headMesh.castShadow = true;
    this.head.add(headMesh);
    const eyeGeo = new THREE.SphereGeometry(0.03, 8, 6);
    for (const sx of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx, 0.22, 0.19);
      this.head.add(eye);
    }
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      hairMat,
    );
    hair.position.y = 0.2;
    this.head.add(hair);
    if (ears) {
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), skin);
        ear.rotation.z = sx * -1.2;
        ear.position.set(sx * 0.24, 0.24, 0);
        this.head.add(ear);
      }
    }

    // Arme: Schulter-Gelenk oben am Torso.
    this.armL = new THREE.Group();
    this.armL.position.set(-0.36, 0.5, 0);
    this.torso.add(this.armL);
    this.armL.add(box(tunic, 0.16, 0.5, 0.16, -0.22));

    this.armR = new THREE.Group();
    this.armR.position.set(0.36, 0.5, 0);
    this.torso.add(this.armR);
    this.armR.add(box(tunic, 0.16, 0.5, 0.16, -0.22));

    // Hände als Sockets für Waffe und Schild.
    this.handL = new THREE.Group();
    this.handL.position.y = -0.48;
    this.armL.add(this.handL);
    this.handL.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), skin));

    this.handR = new THREE.Group();
    this.handR.position.y = -0.48;
    this.armR.add(this.handR);
    this.handR.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), skin));

    // Beine: Hüft-Gelenk.
    this.legL = new THREE.Group();
    this.legL.position.set(-0.13, 0, 0);
    this.hips.add(this.legL);
    this.legL.add(box(pants, 0.2, 0.6, 0.22, -0.3));
    this.legL.add(box(tunic, 0.24, 0.12, 0.3, -0.6).translateZ(0.03));

    this.legR = new THREE.Group();
    this.legR.position.set(0.13, 0, 0);
    this.hips.add(this.legR);
    this.legR.add(box(pants, 0.2, 0.6, 0.22, -0.3));
    this.legR.add(box(tunic, 0.24, 0.12, 0.3, -0.6).translateZ(0.03));

    // Zielwinkel und aktuelle Winkel je Gelenk (x, z für Pose, y für Drehung).
    this.joints = {
      hips: this.hips,
      torso: this.torso,
      head: this.head,
      armL: this.armL,
      armR: this.armR,
      legL: this.legL,
      legR: this.legR,
    };
    this.time = 0;
    this.pose = /** @type {Pose} */ ('idle');
    this.attackDuration = 0.45;
    this.target = this.#poseTargets('idle');
    this.#applyImmediate();
  }

  /** Waffe an der rechten Hand befestigen. @param {THREE.Object3D} object */
  attachRightHand(object) {
    this.handR.add(object);
  }

  /**
   * Farbe der Grundkleidung ändern (Aussehen im Editor).
   * @param {{ skin?: string, hair?: string, tunic?: string, pants?: string }} colors
   */
  recolor(colors) {
    if (colors.skin) this.materials.skin.color.set(colors.skin);
    if (colors.hair) this.materials.hairMat.color.set(colors.hair);
    if (colors.tunic) this.materials.tunic.color.set(colors.tunic);
    if (colors.pants) this.materials.pants.color.set(colors.pants);
  }

  /**
   * Wechselt die Pose. Gleiche Pose erneut gesetzt startet sie nicht neu.
   * @param {Pose} pose
   * @param {{ restart?: boolean, duration?: number }} [opts]
   */
  setPose(pose, opts = {}) {
    if (opts.duration !== undefined) this.attackDuration = opts.duration;
    if (pose === this.pose && !opts.restart) return;
    this.pose = pose;
    this.time = 0;
  }

  /**
   * Gelenke in Richtung der Pose bewegen. Muss pro Simulationsschritt laufen.
   * @param {number} dt
   * @param {number} [speed=1] Multiplikator für Laufbewegung (z. B. Geschwindigkeit)
   */
  update(dt, speed = 1) {
    this.time += dt;
    this.target = this.#poseTargets(this.pose, speed);
    const k = 1 - Math.exp(-JOINT_SPEED * dt);
    for (const [name, joint] of Object.entries(this.joints)) {
      const t = this.target[name];
      joint.rotation.x += (t.x - joint.rotation.x) * k;
      joint.rotation.z += (t.z - joint.rotation.z) * k;
      joint.rotation.y += (t.y - joint.rotation.y) * k;
    }
    this.hips.position.y = 0.72 + (this.target.bobY ?? 0);
    this.root.rotation.x += ((this.target.rootX ?? 0) - this.root.rotation.x) * k;
  }

  /** Sofort in die Zielpose springen (z. B. beim Spawnen). */
  #applyImmediate() {
    for (const [name, joint] of Object.entries(this.joints)) {
      const t = this.target[name];
      joint.rotation.set(t.x, t.y, t.z);
    }
  }

  /**
   * Zielwinkel je Pose. Zeit im Pose kommt aus `this.time`.
   * @param {Pose} pose
   * @param {number} [speed=1]
   */
  #poseTargets(pose, speed = 1) {
    const T = this.time;
    const base = () => ({
      hips: { x: 0, y: 0, z: 0 },
      torso: { x: 0, y: 0, z: 0 },
      head: { x: 0, y: 0, z: 0 },
      armL: { x: 0, y: 0, z: 0.05 },
      armR: { x: 0, y: 0, z: -0.05 },
      legL: { x: 0, y: 0, z: 0 },
      legR: { x: 0, y: 0, z: 0 },
      bobY: 0,
      rootX: 0,
    });
    const p = base();
    switch (pose) {
      case 'idle': {
        const breath = Math.sin(T * 2.2) * 0.03;
        p.torso.x = breath;
        p.armL.z = 0.12 + breath;
        p.armR.z = -0.12 - breath;
        p.head.y = Math.sin(T * 0.7) * 0.12;
        p.bobY = Math.sin(T * 2.2) * 0.01;
        break;
      }
      case 'run': {
        const ph = T * 9 * speed;
        p.legL.x = Math.sin(ph) * 0.8;
        p.legR.x = -Math.sin(ph) * 0.8;
        p.armL.x = -Math.sin(ph) * 0.7;
        p.armR.x = Math.sin(ph) * 0.7;
        p.torso.x = 0.08;
        p.bobY = Math.abs(Math.sin(ph)) * 0.04;
        break;
      }
      case 'jump':
      case 'fall': {
        p.legL.x = -0.5;
        p.legR.x = 0.2;
        p.armL.x = -2.4;
        p.armR.x = -2.4;
        p.armL.z = 0.35;
        p.armR.z = -0.35;
        break;
      }
      case 'attack': {
        // Schwungbogen von rechts oben nach links unten; Combo-Varianten über `this.variant`.
        const q = THREE.MathUtils.clamp(T / this.attackDuration, 0, 1);
        const e = easeOut(q);
        p.torso.y = -0.5 + e * 1.0;
        p.armR.x = -2.2 + e * 2.6;
        p.armR.z = -0.4 + e * 0.4;
        p.armL.x = 0.4;
        p.torso.x = 0.15;
        break;
      }
      case 'heavy': {
        // Ausholen (0–0.6), Schlag (0.6–0.9)
        const q = T;
        if (q < 0.6) {
          const e = easeOut(q / 0.6);
          p.armR.x = -0.2 - e * 2.6;
          p.armR.z = -0.2;
          p.torso.x = -0.15 * e;
        } else {
          const e = easeOut(Math.min((q - 0.6) / 0.3, 1));
          p.armR.x = -2.8 + e * 3.4;
          p.torso.x = -0.15 + e * 0.5;
        }
        p.armL.x = 0.3;
        break;
      }
      case 'block': {
        p.armL.x = -1.1;
        p.armL.z = 0.4;
        p.armR.x = -1.2;
        p.armR.z = -0.5;
        p.torso.x = 0.12;
        break;
      }
      case 'hurt': {
        const q = THREE.MathUtils.clamp(T / 0.35, 0, 1);
        p.torso.x = -0.35 * (1 - q);
        p.head.x = -0.3 * (1 - q);
        p.armL.x = -0.6;
        p.armR.x = -0.4;
        break;
      }
      case 'roll': {
        p.legL.x = -1.2;
        p.legR.x = -1.2;
        p.armL.x = -1.6;
        p.armR.x = -1.6;
        p.rootX = -Math.min(T / 0.5, 1) * Math.PI * 2;
        break;
      }
      case 'dead': {
        const q = THREE.MathUtils.clamp(T / 0.5, 0, 1);
        p.rootX = -easeOut(q) * (Math.PI / 2);
        p.bobY = -0.5 * easeOut(q);
        p.armL.x = -0.3;
        p.armR.x = 0.5;
        break;
      }
      case 'sad':
        p.head.x = 0.3;
        break;
      default:
        break;
    }
    return p;
  }
}

/** @param {number} t 0..1 */
function easeOut(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}
