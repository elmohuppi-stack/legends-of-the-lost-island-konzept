import * as THREE from 'three';

/**
 * Erstellt den WebGL-Renderer (WebGL 2) und kümmert sich um Größenanpassung.
 */
export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.onResize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.camera?.updateProjectionMatrix();
      if (this.camera) {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
      }
    };
    window.addEventListener('resize', this.onResize);
    /** @type {THREE.PerspectiveCamera | null} */
    this.camera = null;
  }

  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} camera
   */
  render(scene, camera) {
    this.camera = camera;
    this.renderer.render(scene, camera);
  }
}
