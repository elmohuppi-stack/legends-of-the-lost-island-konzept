import { describe, it, expect } from 'vitest';
import { stepVertical } from '../src/characters/GroundContact.js';
import { heightAt } from '../src/world/Terrain.js';

const DT = 1 / 60;
const run = (body, ground) => stepVertical(body, ground, 20, DT);

describe('Bodenkontakt', () => {
  it('bleibt beim Sprint bergab am Boden', () => {
    let body = { y: 0, vy: 0, onGround: true };
    // 6 m/s an einem Hang mit Gefälle 1:1.
    for (let i = 1; i <= 60; i++) {
      body = run(body, -i * 6 * DT);
      expect(body.onGround).toBe(true);
    }
  });

  it('bleibt auch auf dem echten Gelände am Boden', () => {
    for (let z = -40; z <= 40; z += 8) {
      let body = { y: heightAt(-40, z), vy: 0, onGround: true };
      for (let x = -40; x <= 40; x += 6 * DT) {
        body = run(body, heightAt(x, z));
        expect(body.onGround, `bei ${x.toFixed(1)}, ${z}`).toBe(true);
      }
    }
  });

  it('fällt über eine echte Kante', () => {
    const body = run({ y: 2, vy: 0, onGround: true }, 0);
    expect(body.onGround).toBe(false);
    expect(body.vy).toBeLessThan(0);
  });

  it('klebt beim Absprung und im Flug nicht am Boden', () => {
    expect(run({ y: 0, vy: 7, onGround: false }, 0).onGround).toBe(false);
    expect(run({ y: 0.2, vy: -3, onGround: false }, 0).onGround).toBe(false);
  });
});
