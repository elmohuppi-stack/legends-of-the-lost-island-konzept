import * as THREE from 'three';
import { seededRandom } from './Props.js';

const DOME_RADIUS = 430;

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uHorizon;
  uniform vec3 uZenith;
  uniform vec3 uSunDir;
  uniform float uNight;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.13 + 7.3;
      a *= 0.48;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 color = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, up), 0.7));

    float sun = max(dot(dir, uSunDir), 0.0);
    float day = 1.0 - uNight;
    color += vec3(1.0, 0.72, 0.4) * pow(sun, 12.0) * 0.22 * day;
    color = mix(color, vec3(1.0, 0.95, 0.8), smoothstep(0.9990, 0.9994, sun) * day);

    // Mond gegenüber der Sonne, dazu Sterne.
    float moon = dot(dir, normalize(vec3(-uSunDir.x, abs(uSunDir.y) + 0.25, -uSunDir.z)));
    color = mix(color, vec3(0.82, 0.86, 0.95), smoothstep(0.9993, 0.9996, moon) * uNight);
    vec3 cell = floor(dir * 170.0);
    float star = step(0.9965, hash(cell.xy + cell.z * 31.7));
    color += vec3(star) * uNight * smoothstep(0.05, 0.3, up) * 0.7;

    // Wolken als Rauschen auf einer gedachten Decke, ziehen langsam.
    vec2 uv = dir.xz / (up + 0.18) * 1.6 + vec2(uTime * 0.008, uTime * 0.003);
    float cloud = smoothstep(0.52, 0.82, fbm(uv)) * smoothstep(0.02, 0.22, up);
    vec3 cloudColor = mix(uHorizon, vec3(1.0), 0.65 * day + 0.04);
    color = mix(color, cloudColor, cloud * (0.85 - 0.45 * uNight));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Gezackter Bergring als Silhouette rund um den Horizont. */
function mountainRing(seed, radius, minHeight, maxHeight) {
  const rand = seededRandom(seed);
  const steps = 120;
  const heights = [];
  let h = (minHeight + maxHeight) / 2;
  for (let i = 0; i < steps; i++) {
    h = THREE.MathUtils.clamp(
      h + (rand() - 0.5) * (maxHeight - minHeight) * 0.6,
      minHeight,
      maxHeight,
    );
    heights.push(h);
  }
  const vertices = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const b = ((i + 1) / steps) * Math.PI * 2;
    const ax = Math.cos(a) * radius;
    const az = Math.sin(a) * radius;
    const bx = Math.cos(b) * radius;
    const bz = Math.sin(b) * radius;
    const ha = heights[i];
    const hb = heights[(i + 1) % steps];
    vertices.push(ax, -40, az, bx, -40, bz, ax, ha, az);
    vertices.push(bx, -40, bz, bx, hb, bz, ax, ha, az);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geo;
}

/**
 * Himmelskuppel mit Verlauf, Sonne, Mond, Sternen und Wolken sowie ferne Berge.
 * Folgt der Kamera, ist also immer gleich weit weg.
 */
export class Sky {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.group = new THREE.Group();
    this.uniforms = {
      uHorizon: { value: new THREE.Color() },
      uZenith: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uNight: { value: 0 },
      uTime: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(DOME_RADIUS, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    dome.renderOrder = -10;
    this.dome = dome;
    this.group.add(dome);

    // Hinten hell und dunstig, vorne etwas kräftiger.
    this.ranges = [
      { radius: 390, seed: 11, min: 18, max: 75, tint: 0.2 },
      { radius: 350, seed: 29, min: 6, max: 42, tint: 0.34 },
    ].map(({ radius, seed, min, max, tint }) => {
      const mesh = new THREE.Mesh(
        mountainRing(seed, radius, min, max),
        new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide, toneMapped: false }),
      );
      this.group.add(mesh);
      return { mesh, tint };
    });
    this.rock = new THREE.Color('#2f4a63');
    scene.add(this.group);
  }

  /** @param {ReturnType<import('./DayCycle.js').lightingAt>} lighting */
  apply(lighting) {
    const u = this.uniforms;
    u.uHorizon.value.copy(lighting.sky);
    u.uZenith.value.copy(lighting.zenith);
    u.uSunDir.value.set(lighting.sunDir.x, lighting.sunDir.y, lighting.sunDir.z);
    u.uNight.value = lighting.night;
    for (const { mesh, tint } of this.ranges) {
      mesh.material.color.copy(lighting.sky).lerp(this.rock, tint * (1 - 0.6 * lighting.night));
    }
  }

  /**
   * @param {THREE.Camera} camera
   * @param {number} time Sekunden, treibt die Wolken an.
   */
  follow(camera, time) {
    this.group.position.set(camera.position.x, 0, camera.position.z);
    this.dome.position.y = camera.position.y;
    this.uniforms.uTime.value = time;
  }
}
