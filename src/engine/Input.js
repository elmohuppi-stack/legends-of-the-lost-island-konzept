/** Maustasten werden wie Tasten behandelt: 'Mouse0' links, 'Mouse2' rechts. */
const MOUSE_CODES = { 0: 'Mouse0', 2: 'Mouse2' };

/**
 * Tastatur- und Mauseingaben. Speichert den aktuellen Zustand und
 * sendet einmalige Ereignisse über den EventBus.
 */
export class Input {
  /**
   * @param {HTMLElement} target Element, auf dem Pointer Lock aktiviert wird.
   * @param {import('./EventBus.js').EventBus} bus
   */
  constructor(target, bus) {
    this.target = target;
    this.bus = bus;
    /** @type {Set<string>} */
    this.keysDown = new Set();
    /** @type {Set<string>} */
    this.keysPressed = new Set();
    this.mouseDelta = { x: 0, y: 0 };
    this.locked = false;

    this.onKeyDown = (e) => {
      if (!this.keysDown.has(e.code)) this.keysPressed.add(e.code);
      this.keysDown.add(e.code);
      if (e.code === 'F1') this.bus.emit('debug:toggle');
    };
    this.onKeyUp = (e) => this.keysDown.delete(e.code);
    this.onMouseDown = (e) => {
      const code = MOUSE_CODES[e.button];
      if (!code) return;
      if (!this.keysDown.has(code)) this.keysPressed.add(code);
      this.keysDown.add(code);
    };
    this.onMouseUp = (e) => {
      const code = MOUSE_CODES[e.button];
      if (code) this.keysDown.delete(code);
    };
    this.onContextMenu = (e) => e.preventDefault();
    this.onMouseMove = (e) => {
      if (!this.locked) return;
      this.mouseDelta.x += e.movementX;
      this.mouseDelta.y += e.movementY;
    };
    this.onClick = () => {
      if (!this.locked) this.target.requestPointerLock?.();
    };
    this.onLockChange = () => {
      this.locked = document.pointerLockElement === this.target;
      this.bus.emit('input:pointerlock', this.locked);
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    this.target.addEventListener('click', this.onClick);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  /** @param {string} code z. B. 'KeyW' */
  isDown(code) {
    return this.keysDown.has(code);
  }

  /** true, wenn die Taste seit dem letzten Simulationsschritt neu gedrückt wurde. */
  wasPressed(code) {
    return this.keysPressed.has(code);
  }

  /** Wird am Ende jedes Frames aufgerufen, um einmalige Zustände zurückzusetzen. */
  endFrame() {
    this.keysPressed.clear();
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.target.removeEventListener('click', this.onClick);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }
}
