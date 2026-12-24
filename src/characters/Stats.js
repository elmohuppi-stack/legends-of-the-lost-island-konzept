/**
 * Lebenspunkte und Ausdauer. Reine Logik ohne Three.js, dadurch testbar.
 */
export class Stats {
  /**
   * @param {object} opts
   * @param {number} opts.maxHp
   * @param {number} opts.maxStamina
   * @param {number} [opts.staminaRegen=18] Ausdauer pro Sekunde im Ruhezustand
   * @param {number} [opts.hpRegenShare=0.04] Selbstheilung pro Sekunde als Anteil von maxHp
   * @param {number} [opts.hpRegenPause=6] Sekunden ohne Schaden, bevor die Heilung einsetzt
   */
  constructor({ maxHp, maxStamina, staminaRegen = 18, hpRegenShare = 0.04, hpRegenPause = 6 }) {
    this.maxHp = maxHp;
    this.maxStamina = maxStamina;
    this.staminaRegen = staminaRegen;
    this.hp = maxHp;
    this.stamina = maxStamina;
    /** Sekunden bis zur nächsten Regeneration, damit Ausdauer nach Verbrauch kurz pausiert. */
    this.regenDelay = 0;
    this.hpRegenShare = hpRegenShare;
    this.hpRegenPause = hpRegenPause;
    /** Sekunden bis zur Selbstheilung; jeder Treffer startet die Pause neu. */
    this.hpDelay = 0;
  }

  get isDead() {
    return this.hp <= 0;
  }

  /**
   * Ausdauer ausgeben, wenn genug vorhanden ist.
   * @param {number} amount
   * @returns {boolean} true, wenn die Ausdauer reichte
   */
  spendStamina(amount) {
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    this.regenDelay = 0.8;
    return true;
  }

  /**
   * Ausdauer dauerhaft verbrauchen (z. B. Sprint pro Sekunde). Verbraucht nie unter 0.
   * @param {number} amountPerSecond
   * @param {number} dt
   */
  drainStamina(amountPerSecond, dt) {
    this.stamina = Math.max(0, this.stamina - amountPerSecond * dt);
    this.regenDelay = 0.8;
  }

  /** @param {number} dt */
  update(dt) {
    const hurtPause = Math.min(this.hpDelay, dt);
    this.hpDelay -= hurtPause;
    if (!this.isDead) this.heal(this.maxHp * this.hpRegenShare * (dt - hurtPause));
    // Die Pause zuerst abbauen, der Rest der Zeit regeneriert schon.
    const pause = Math.min(this.regenDelay, dt);
    this.regenDelay -= pause;
    const regenTime = dt - pause;
    if (regenTime > 0) {
      this.stamina = Math.min(this.maxStamina, this.stamina + this.staminaRegen * regenTime);
    }
  }

  /**
   * @param {number} amount
   * @returns {number} tatsächlich abgezogener Schaden
   */
  damage(amount) {
    const before = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    if (amount > 0) this.hpDelay = this.hpRegenPause;
    return before - this.hp;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  reset() {
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.regenDelay = 0;
    this.hpDelay = 0;
  }
}
