/**
 * HUD: Lebens- und Ausdauerbalken, Goldanzeige, Interaktionshinweis,
 * kurze Meldungen und die Abblendung beim Tod.
 */
export class Hud {
  constructor() {
    this.hpFill = document.getElementById('hp-fill');
    this.staminaFill = document.getElementById('stamina-fill');
    this.gold = document.getElementById('gold');
    this.clock = document.getElementById('clock');
    this.lastClock = null;
    this.prompt = document.getElementById('prompt');
    this.toastEl = document.getElementById('toast');
    this.fade = document.getElementById('fade');
    this.toastTimer = 0;
    this.lastPrompt = null;
  }

  /**
   * @param {import('../characters/Stats.js').Stats} stats
   * @param {number} gold
   */
  update(stats, gold) {
    this.hpFill.style.width = `${(stats.hp / stats.maxHp) * 100}%`;
    this.staminaFill.style.width = `${(stats.stamina / stats.maxStamina) * 100}%`;
    this.gold.textContent = `${gold} Gold`;
  }

  /** @param {string} text Uhrzeit, z. B. „Tag 1 · 08:00“. */
  setClock(text) {
    if (text === this.lastClock) return;
    this.lastClock = text;
    this.clock.textContent = text;
  }

  /** @param {string | null} text */
  setPrompt(text) {
    if (text === this.lastPrompt) return;
    this.lastPrompt = text;
    this.prompt.textContent = text ?? '';
    this.prompt.classList.toggle('visible', Boolean(text));
  }

  /**
   * @param {string} text
   * @param {number} [seconds=2.5]
   */
  toast(text, seconds = 2.5) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    this.toastTimer = seconds;
  }

  /** @param {number} dt */
  tick(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
  }

  /** @param {boolean} on */
  setFade(on) {
    this.fade.classList.toggle('visible', on);
  }
}
