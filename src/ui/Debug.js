import GUI from 'lil-gui';
import Stats from 'three/examples/jsm/libs/stats.module.js';

/**
 * Debug-Werkzeuge: FPS-Anzeige (oben links) und ein GUI-Panel (F1).
 */
export class Debug {
  /**
   * @param {import('../engine/EventBus.js').EventBus} bus
   * @param {HTMLElement} fpsElement
   */
  constructor(bus, fpsElement) {
    this.fpsElement = fpsElement;
    this.visible = false;
    this.stats = new Stats();
    this.stats.dom.style.display = 'none';
    document.body.appendChild(this.stats.dom);

    this.gui = new GUI({ title: 'Debug', closeFolders: true });
    this.gui.hide();
    this.params = { physicsDebug: false, showFps: true };
    this.gui.add(this.params, 'physicsDebug').name('Physik-Debug');
    this.gui.add(this.params, 'showFps').name('FPS anzeigen');

    this.unsubscribe = bus.on('debug:toggle', () => this.toggle());

    this.frames = 0;
    this.fpsWindowStart = performance.now();
  }

  toggle() {
    this.visible = !this.visible;
    if (this.visible) this.gui.show();
    else this.gui.hide();
  }

  /** Muss einmal pro Frame aufgerufen werden. */
  update() {
    this.stats.update();
    this.frames += 1;
    const now = performance.now();
    if (now - this.fpsWindowStart >= 500) {
      const fps = Math.round((this.frames * 1000) / (now - this.fpsWindowStart));
      this.fpsElement.textContent = this.params.showFps ? `${fps} FPS` : '';
      this.frames = 0;
      this.fpsWindowStart = now;
    }
  }

  dispose() {
    this.unsubscribe();
    this.gui.destroy();
    this.stats.dom.remove();
  }
}
