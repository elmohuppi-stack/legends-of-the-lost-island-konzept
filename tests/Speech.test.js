import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import dialogs from '../src/data/dialogs.json';
import config from '../src/data/voices.json';
import world from '../src/data/world.json';
import { speechKey, spokenLines } from '../src/audio/dialogAudio.js';
import { Sound } from '../src/audio/Sound.js';
import { EventBus } from '../src/engine/EventBus.js';

const DIR = new URL('../public/audio/dialog/', import.meta.url);
const files = spokenLines(dialogs).map((l) => `${speechKey(config, l.npcId, l.text)}.mp3`);

describe('Vertonung', () => {
  it('gibt jedem NPC eine eigene Stimme', () => {
    const voices = world.npcs.map((n) => config.voices[n.id]?.voice);
    expect(voices).not.toContain(undefined);
    expect(new Set(voices).size).toBe(voices.length);
  });

  it('spricht nur Knoten, die das Gesprächsfenster zeigt', () => {
    const nodes = spokenLines(dialogs).filter((l) => l.npcId === 'merchant');
    expect(nodes.map((l) => l.node)).toEqual(['root', 'root']); // lang und kurz
  });

  it('hat zu jeder Zeile eine Audiodatei und keine veralteten (sonst: npm run vertonen)', () => {
    expect(files.filter((f) => !existsSync(new URL(f, DIR)))).toEqual([]);
    expect(readdirSync(DIR).filter((f) => !files.includes(f))).toEqual([]);
  });

  it('benennt die Datei neu, wenn sich Text oder Stimme ändern', () => {
    const changed = {
      ...config,
      voices: { ...config.voices, elder: { ...config.voices.elder, voice: 'Puck' } },
    };
    const key = speechKey(config, 'elder', 'Hallo.');
    expect(speechKey(config, 'elder', 'Hallo!')).not.toBe(key);
    expect(speechKey(changed, 'elder', 'Hallo.')).not.toBe(key);
  });
});

describe('Wiedergabe', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const sources = [];
    const node = () => ({ gain: { value: 1 }, connect: vi.fn() });
    class Ctx {
      state = 'running';
      destination = {};
      createGain = node;
      decodeAudioData = async (data) => data;
      createBufferSource() {
        const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
        sources.push(source);
        return source;
      }
    }
    vi.stubGlobal('window', { AudioContext: Ctx, addEventListener: () => {} });
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    return { sound: new Sound(new EventBus()), sources };
  }

  it('spielt über den Lautstärkeregler und bricht beim Weiterklicken ab', async () => {
    const { sound, sources } = setup();
    sound.setVolume(0.3);
    await sound.speak('a.mp3');
    expect(sound.out.gain.value).toBe(0.3);
    expect(sources[0].connect).toHaveBeenCalledWith(sound.out);
    await sound.speak('b.mp3');
    expect(sources[0].stop).toHaveBeenCalled();
    sound.stopSpeech();
    expect(sources[1].stop).toHaveBeenCalled();
  });

  it('startet keine Zeile, die schon während des Ladens verworfen wurde', async () => {
    const { sound, sources } = setup();
    const pending = sound.speak('a.mp3');
    sound.stopSpeech();
    await pending;
    expect(sources).toHaveLength(0);
  });
});
