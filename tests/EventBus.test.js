import { describe, it, expect, vi } from 'vitest';
import { EventBus } from '../src/engine/EventBus.js';

describe('EventBus', () => {
  it('ruft Handler mit Payload auf', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('enemy:killed', handler);
    bus.emit('enemy:killed', { enemyId: 'goblin_1' });
    expect(handler).toHaveBeenCalledWith({ enemyId: 'goblin_1' });
  });

  it('ignoriert Events ohne Abonnenten', () => {
    const bus = new EventBus();
    expect(() => bus.emit('niemand:hoert', 1)).not.toThrow();
  });

  it('meldet sich über die zurückgegebene Funktion ab', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsubscribe = bus.on('item:picked', handler);
    unsubscribe();
    bus.emit('item:picked', 'sword');
    expect(handler).not.toHaveBeenCalled();
  });

  it('erlaubt Abmelden während eines Emits ohne Fehler', () => {
    const bus = new EventBus();
    const second = vi.fn();
    const first = vi.fn(() => bus.off('x', second));
    bus.on('x', first);
    bus.on('x', second);
    expect(() => bus.emit('x')).not.toThrow();
    expect(first).toHaveBeenCalledTimes(1);
  });
});
