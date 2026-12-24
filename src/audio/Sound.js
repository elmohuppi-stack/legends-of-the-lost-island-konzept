/**
 * Einfache Klangeffekte, synthetisch mit der Web Audio API erzeugt, und die vorab
 * vertonten Dialogzeilen. Beides läuft durch denselben Lautstärkeregler. Der Kontext startet erst nach der ersten Eingabe,
 * weil Browser Audio sonst blockieren.
 */
export class Sound {
  /** @param {import('../engine/EventBus.js').EventBus} bus */
  constructor(bus) {
    /** @type {AudioContext | null} */
    this.ctx = null;
    this.enabled = true;
    /** Lautstärke 0..1, im Menü einstellbar. */
    this.volume = 0.7;
    /** @type {GainNode | null} */
    this.out = null;
    /** Dauerklänge (Wind, Brandung), entstehen beim ersten Aufruf von ambient(). */
    this.beds = null;
    this.chirpIn = 2;
    this.time = 0;
    /** @type {AudioBufferSourceNode | null} Laufende Dialogzeile. */
    this.voice = null;
    /** Zählt jeden Abbruch; so startet keine Zeile, die während des Ladens verworfen wurde. */
    this.speechId = 0;

    const unlock = () => this.#ensureContext();
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });

    bus.on('player:swing', ({ heavy }) => this.play(heavy ? 'heavySwing' : 'swing'));
    bus.on('player:jump', () => this.play('jump'));
    bus.on('player:roll', () => this.play('roll'));
    bus.on('player:blocked', () => this.play('block'));
    bus.on('player:damaged', ({ blocked }) => {
      if (!blocked) this.play('hurt');
    });
    bus.on('player:died', () => this.play('death'));
    bus.on('combat:hit', ({ heavy, kill }) =>
      this.play(kill ? 'kill' : heavy ? 'heavyHit' : 'hit'),
    );
    bus.on('chest:opened', () => this.play('chest'));
    bus.on('dungeon:key', () => this.play('key'));
    bus.on('dungeon:lever', () => this.play('lever'));
    bus.on('dungeon:door', () => this.play('door'));
  }

  /** @param {number} v 0..1 */
  setVolume(v) {
    this.volume = v;
    if (this.out) this.out.gain.value = v;
  }

  /**
   * Spielt eine vertonte Dialogzeile und bricht die vorige ab.
   * Fehlt die Datei, bleibt es still; der Text steht ohnehin im Fenster.
   * @param {string} url
   */
  async speak(url) {
    this.stopSpeech();
    if (!this.enabled) return;
    this.#ensureContext();
    const ctx = this.ctx;
    if (!ctx) return;
    const id = this.speechId;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      if (id !== this.speechId) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.out);
      source.start();
      this.voice = source;
    } catch (err) {
      console.warn('Dialogzeile nicht abspielbar', url, err);
    }
  }

  stopSpeech() {
    this.speechId++;
    this.voice?.stop();
    this.voice = null;
  }

  /**
   * Naturgeräusche: Wind und Brandung dauerhaft, Vögel am Tag, Grillen in der Nacht.
   * @param {number} dt
   * @param {{ night: number, indoors: boolean, coast: number }} env coast: 0 im Inland, 1 am Meer
   */
  ambient(dt, { night, indoors, coast }) {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    this.time += dt;
    this.beds ??= { wind: this.#noiseBed('lowpass', 420), surf: this.#noiseBed('lowpass', 900) };
    const t = ctx.currentTime;
    const gust = 0.65 + 0.35 * Math.sin(this.time * 0.23) * Math.sin(this.time * 0.11);
    const wave = Math.max(0, Math.sin(this.time * 0.8)) ** 2;
    this.beds.wind.gain.setTargetAtTime((indoors ? 0.02 : 0.07) * gust, t, 0.4);
    this.beds.surf.gain.setTargetAtTime(indoors ? 0 : coast * (0.03 + 0.14 * wave), t, 0.3);

    this.chirpIn -= dt;
    if (this.chirpIn > 0 || indoors) return;
    if (night < 0.5) {
      // Vogelruf: kurze Folge schneller Tonsprünge.
      const base = 2200 + Math.random() * 1800;
      const notes = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < notes; i++) {
        const f = base * (0.9 + Math.random() * 0.25);
        this.#tone(t + i * 0.11, f, 0.08, 0.018, 'sine', f * (Math.random() < 0.5 ? 1.3 : 0.75));
      }
      this.chirpIn = 1.5 + Math.random() * 5;
    } else {
      for (let i = 0; i < 4; i++) this.#tone(t + i * 0.05, 4300, 0.03, 0.012, 'sine');
      this.chirpIn = 0.5 + Math.random() * 0.8;
    }
  }

  /** Endloses, gefiltertes Rauschen; die Lautstärke regelt der zurückgegebene Knoten. */
  #noiseBed(type, frequency) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.out);
    source.start();
    return gain;
  }

  #ensureContext() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.volume;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /**
   * @param {string} name
   */
  play(name) {
    if (!this.enabled) return;
    this.#ensureContext();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'swing':
        this.#sweep(t, 520, 180, 0.12, 0.08, 'triangle');
        break;
      case 'heavySwing':
        this.#sweep(t, 300, 90, 0.28, 0.14, 'sawtooth');
        break;
      case 'hit':
        this.#tone(t, 220, 0.09, 0.18, 'square', 90);
        break;
      case 'heavyHit':
        this.#tone(t, 160, 0.18, 0.25, 'square', 50);
        break;
      case 'kill':
        this.#tone(t, 180, 0.25, 0.22, 'sawtooth', 40);
        break;
      case 'block':
        this.#tone(t, 1400, 0.08, 0.12, 'sine', 1100);
        break;
      case 'hurt':
        this.#tone(t, 260, 0.18, 0.18, 'triangle', 120);
        break;
      case 'jump':
        this.#sweep(t, 300, 520, 0.1, 0.06, 'sine');
        break;
      case 'roll':
        this.#sweep(t, 200, 120, 0.2, 0.05, 'triangle');
        break;
      case 'chest':
        [523, 659, 784, 1046].forEach((f, i) =>
          this.#tone(t + i * 0.09, f, 0.14, 0.12, 'triangle'),
        );
        break;
      case 'key':
        this.#tone(t, 990, 0.1, 0.1, 'triangle', 1480);
        break;
      case 'lever':
        this.#tone(t, 140, 0.12, 0.2, 'square', 70);
        break;
      case 'door':
        this.#sweep(t, 110, 45, 0.7, 0.14, 'sawtooth');
        break;
      case 'death':
        this.#sweep(t, 300, 60, 0.9, 0.16, 'sawtooth');
        break;
      default:
        break;
    }
  }

  /**
   * @param {number} t Startzeit
   * @param {number} freq
   * @param {number} dur
   * @param {number} vol
   * @param {OscillatorType} type
   * @param {number} [slideTo] Zielfrequenz am Ende
   */
  #tone(t, freq, dur, vol, type, slideTo) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Klang mit Tonhöhen-Schwung (z. B. Schwertschwung). */
  #sweep(t, from, to, dur, vol, type) {
    this.#tone(t, from, dur, vol, type, to);
  }
}
