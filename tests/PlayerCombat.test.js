import { describe, expect, it, vi } from 'vitest';

// Figur und Ausrüstung brauchen geladene Modelle, für die Kampfregeln reicht eine Attrappe.
vi.mock('../src/characters/Figure.js', async () => {
  const THREE = await import('three');
  return {
    Figure: class {
      root = new THREE.Group();
      setPose() {}
      update() {}
    },
  };
});
vi.mock('../src/characters/Outfit.js', () => ({
  Outfit: class {
    setActive() {}
  },
}));

const { Player } = await import('../src/characters/Player.js');

const DT = 1 / 60;

function setup() {
  const down = new Set();
  const pressed = new Set();
  const player = new Player({
    scene: { add() {} },
    input: { isDown: (c) => down.has(c), wasPressed: (c) => pressed.has(c) },
    bus: { emit() {} },
  });
  player.setLoadout({ melee: 'sword', meleeDamage: 10 });
  const enemy = { x: 0, z: 1.2, aware: true };
  const step = (seconds = DT) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      player.update(DT, {
        cameraYaw: Math.PI,
        enemyNear: true,
        colliders: [],
        groundAt: () => 0,
        target: enemy,
      });
      pressed.clear();
    }
  };
  const press = (code) => {
    down.add(code);
    pressed.add(code);
  };
  const release = (code) => down.delete(code);
  const click = () => {
    press('KeyF');
    step();
    release('KeyF');
    step();
  };
  return { player, enemy, step, press, release, click };
}

describe('Kampf der Spielfigur', () => {
  it('beendet die Schlagfolge mit einem Drehschlag', () => {
    const { player, step, click } = setup();
    const states = [];
    for (let i = 0; i < 4; i++) {
      click();
      states.push(player.state);
      step(0.35);
    }
    expect(states).toEqual(['attack', 'attack', 'attack', 'spin']);
  });

  it('pariert kurz vor dem Treffer und schlägt zurück', () => {
    const { player, enemy, step, press, release, click } = setup();
    press('KeyQ');
    step(0.1);
    const result = player.takeDamage(20, enemy);
    expect(result).toMatchObject({ parried: true, damage: 0 });
    release('KeyQ');
    step();
    click();
    expect(player.state).toBe('riposte');
  });

  it('blockt auch ohne Schild, aber nicht vollständig', () => {
    const { player, enemy, step, press } = setup();
    press('KeyQ');
    step(0.5);
    const result = player.takeDamage(20, enemy);
    expect(result.blocked).toBe(true);
    expect(result.damage).toBeCloseTo(13);
  });

  it('tritt aus dem Block heraus', () => {
    const { player, step, press, click } = setup();
    press('KeyQ');
    step(0.1);
    click();
    expect(player.state).toBe('kick');
  });

  it('weicht ohne Eingabe nach hinten aus und bleibt dem Gegner zugewandt', () => {
    const { player, step, press } = setup();
    press('Space');
    step(0.2);
    expect(player.state).toBe('dodge');
    expect(player.invulnerable).toBe(true);
    expect(player.z).toBeLessThan(-0.5);
    expect(player.facing.z).toBeGreaterThan(0.9);
  });

  it('steckt die Waffe mit R weg und zieht sie wieder', () => {
    const { player, step, press, release } = setup();
    const tap = () => {
      press('KeyR');
      step();
      release('KeyR');
    };
    tap();
    expect(player.stowed).toBe(true);
    tap();
    expect(player.stowed).toBe(false);
  });

  it('zieht die Waffe beim Angriff von selbst', () => {
    const { player, click } = setup();
    player.setStowed(true);
    click();
    expect(player.stowed).toBe(false);
    expect(player.state).toBe('attack');
  });

  it('wechselt außer Puste nicht für einzelne Schritte zurück in den Sprint', () => {
    const { player, step, press } = setup();
    const poses = [];
    player.figure.setPose = (pose) => {
      if (poses.at(-1)?.pose !== pose) poses.push({ pose, steps: 0 });
      poses.at(-1).steps += 1;
    };
    press('KeyW');
    press('ShiftLeft');
    step(14);
    expect(poses.length).toBeGreaterThan(2);
    expect(Math.min(...poses.slice(0, -1).map((p) => p.steps))).toBeGreaterThan(30);
  });

  it('schaltet das Schleichen mit C um und steht beim Sprinten wieder auf', () => {
    const { player, step, press, release } = setup();
    const tap = (code) => {
      press(code);
      step();
      release(code);
      step();
    };
    tap('KeyC');
    expect(player.sneaking).toBe(true);
    tap('KeyC');
    expect(player.sneaking).toBe(false);
    tap('KeyC');
    tap('ShiftLeft');
    expect(player.sneaking).toBe(false);
  });

  it('schlägt mit G sofort schwer und läuft mit den Pfeiltasten', () => {
    const { player, step, press } = setup();
    press('KeyG');
    step();
    expect(player.state).toBe('heavy');
    const before = player.z;
    step(1.5);
    press('ArrowUp');
    step(0.5);
    expect(player.z).not.toBe(before);
  });
});
