import { heightAt, WATER_LEVEL } from '../world/Terrain.js';

const FOG = '#141a22';
const WATER = '#2f7fa8';
const SAND = '#d8c48a';
const GRASS = '#7fb35a';
const ROCK = '#8c7f6a';
const SNOW = '#eef2f5';

/**
 * Farbe einer Zelle nach Höhe: Wasser, Strand, Gras, Fels, Schnee.
 * @param {number} h Höhe in Metern
 * @returns {string}
 */
export function terrainColor(h) {
  if (h < WATER_LEVEL) return WATER;
  if (h < WATER_LEVEL + 0.9) return SAND;
  if (h > 15) return SNOW;
  if (h > 6) return ROCK;
  return GRASS;
}

/**
 * Zeichnet die Weltkarte: entdeckte Zellen nach Gelände, der Rest im Nebel.
 * Oben ist Norden (negative z). Orte und Regionen erscheinen nur, wenn sie entdeckt sind.
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts
 * @param {import('../gameplay/Exploration.js').Exploration} opts.exploration
 * @param {{ x: number, z: number }} opts.player
 * @param {{ x: number, z: number, label: string }[]} opts.places
 */
export function drawWorldMap(canvas, { exploration, player, places }) {
  const ctx = canvas.getContext('2d');
  const { half, cell, n } = exploration;
  const w = canvas.width;
  const h = canvas.height;
  const toPx = (x) => ((x + half) / (2 * half)) * w;
  const toPy = (z) => ((z + half) / (2 * half)) * h;
  const cellPx = w / n;

  ctx.fillStyle = FOG;
  ctx.fillRect(0, 0, w, h);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (exploration.known[j * n + i] !== 1) continue;
      const cx = -half + (i + 0.5) * cell;
      const cz = -half + (j + 0.5) * cell;
      ctx.fillStyle = terrainColor(heightAt(cx, cz));
      ctx.fillRect(i * cellPx, j * cellPx, cellPx + 0.5, cellPx + 0.5);
    }
  }

  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.fillStyle = '#f3efe4';
  for (const p of places) {
    if (!exploration.isKnown(p.x, p.z)) continue;
    const px = toPx(p.x);
    const py = toPy(p.z);
    ctx.beginPath();
    ctx.fillStyle = '#f3efe4';
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeText(p.label, px, py - 7);
    ctx.fillText(p.label, px, py - 7);
  }

  // Spielfigur
  ctx.beginPath();
  ctx.fillStyle = '#d64541';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.arc(toPx(player.x), toPy(player.z), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Nordpfeil
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3efe4';
  ctx.strokeText('N', 6, 4);
  ctx.fillText('N', 6, 4);
}
