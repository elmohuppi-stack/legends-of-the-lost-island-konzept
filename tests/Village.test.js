import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildVillage } from '../src/world/Village.js';
import { insideCollider } from '../src/combat/Geometry.js';
import { heightAt, VILLAGE_CENTER, HARBOR_CENTER } from '../src/world/Terrain.js';
import world from '../src/data/world.json';

describe('Dorf', () => {
  it('verbaut keine Bewohner, Truhen oder Fundstücke', () => {
    const colliders = [VILLAGE_CENTER, HARBOR_CENTER].flatMap(
      (center) => buildVillage(new THREE.Group(), center, heightAt).colliders,
    );
    for (const spot of [...world.npcs, ...world.chests, ...world.pickups]) {
      const hit = colliders.some((c) => insideCollider(c, spot.x, spot.z, 0.3));
      expect(hit, spot.id).toBe(false);
    }
  });
});
