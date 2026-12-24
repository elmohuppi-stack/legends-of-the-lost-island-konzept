import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/engine/Input.js';
import { EventBus } from '../src/engine/EventBus.js';

describe('Maus', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { pointerLockElement: null });
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
    const target = Object.assign(new EventTarget(), {
      requestPointerLock: vi.fn(() => Promise.reject(new Error('nicht erlaubt'))),
    });
    const input = new Input(target, new EventBus());
    const press = () => win.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
    const lock = () => {
      doc.pointerLockElement = target;
      doc.dispatchEvent(new Event('pointerlockchange'));
    };
    return { input, target, press, lock };
  }

  it('schlägt nicht zu, solange der Klick erst die Maus fängt', () => {
    const { input, press } = setup();
    press();
    expect(input.wasPressed('Mouse0')).toBe(false);
  });

  it('schlägt mit gefangener Maus zu und fängt sie nicht erneut', () => {
    const { input, target, press, lock } = setup();
    lock();
    press();
    input.capture();
    expect(input.wasPressed('Mouse0')).toBe(true);
    expect(target.requestPointerLock).not.toHaveBeenCalled();
  });

  it('fängt die Maus auf Wunsch und verkraftet eine Ablehnung', () => {
    const { input, target } = setup();
    input.capture();
    expect(target.requestPointerLock).toHaveBeenCalled();
  });
});
