/**
 * Einfache Klangeffekte, synthetisch mit der Web Audio API erzeugt.
 * Keine Audiodateien nötig. Der Kontext startet erst nach der ersten Eingabe,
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
