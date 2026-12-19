/**
 * Entdeckte Teile der Insel als Raster aus Zellen. Unentdeckte Zellen bleiben im Nebel.
 * Die Zellen werden um die Figur herum aufgedeckt, der Stand wird mit dem Spielstand gespeichert.
 */
export class Exploration {
  /**
   * @param {{ half: number, cell: number }} opts
   *   half: halbe Kantenlänge der Insel in Metern, cell: Kantenlänge einer Zelle in Metern.
   */
  constructor({ half, cell }) {
    this.half = half;
    this.cell = cell;
    /** Zellen pro Kante. */
    this.n = Math.ceil((half * 2) / cell);
    /** @type {Uint8Array} 1 = entdeckt */
    this.known = new Uint8Array(this.n * this.n);
  }

  /**
   * Index der Zelle an Weltposition (x, z), oder -1 außerhalb der Insel.
   * @param {number} x
   * @param {number} z
   * @returns {number}
   */
  indexAt(x, z) {
    const i = Math.floor((x + this.half) / this.cell);
    const j = Math.floor((z + this.half) / this.cell);
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return -1;
    return j * this.n + i;
  }

  /** @param {number} x @param {number} z */
  isKnown(x, z) {
    const k = this.indexAt(x, z);
    return k >= 0 && this.known[k] === 1;
  }

  /**
   * Deckt alle Zellen im Umkreis auf.
   * @param {number} x
   * @param {number} z
   * @param {number} [radius=12] Sichtweite in Metern
   * @returns {number} Anzahl der neu entdeckten Zellen
   */
  reveal(x, z, radius = 12) {
    const r = Math.ceil(radius / this.cell);
    const ci = Math.floor((x + this.half) / this.cell);
    const cj = Math.floor((z + this.half) / this.cell);
    let added = 0;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= this.n || j >= this.n) continue;
        // Mittelpunkt der Zelle prüfen, damit der Kreis sauber aufgedeckt wird.
        const cx = -this.half + (i + 0.5) * this.cell;
        const cz = -this.half + (j + 0.5) * this.cell;
        if (Math.hypot(cx - x, cz - z) > radius) continue;
        const k = j * this.n + i;
        if (this.known[k] === 0) {
          this.known[k] = 1;
          added += 1;
        }
      }
    }
    return added;
  }

  /** Liste der entdeckten Zellenindizes, für den Spielstand. */
  toJSON() {
    const out = [];
    for (let k = 0; k < this.known.length; k++) if (this.known[k] === 1) out.push(k);
    return out;
  }

  /** @param {number[] | undefined} list */
  restore(list) {
    this.known.fill(0);
    for (const k of list ?? []) {
      if (Number.isInteger(k) && k >= 0 && k < this.known.length) this.known[k] = 1;
    }
  }
}
