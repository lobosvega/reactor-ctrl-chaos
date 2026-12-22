/**
 * src/engines/telemetry-deck.js
 * ENGINE 01 // TELEMETRY DECK
 * Brutalist shifting grid, oscillating FFT wireframe ribbons, and kinetic track HUD.
 *
 * Reads ONLY from central `state` (src/core/state.js) — never touches the DOM or audio API.
 */

import { state, TRACK_TITLES } from '../core/state.js';

/**
 * Renders one frame of the Telemetry Deck visual engine.
 * @param {CanvasRenderingContext2D} ctx - Main stage 2D rendering context
 * @param {Object} p - Active color palette returned by getPalette()
 */
export function drawTelemetryDeck(ctx, p) {
  // 1. Clear background with active theme color (Obsidian or Archival Bone)
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, state.w, state.h);

  // 2. Grid resolution & distortion strength
  //    Tweak `cols` / `rows` to make the background grid denser or sparser.
  const cols = 12;
  const rows = 8;
  const gw = state.w / cols;
  const gh = state.h / rows;
  // Low similarity = grid lines drift further out of alignment
  const jitter = state.entropy * 14 + state.shock * 28;

  ctx.strokeStyle = p.fgDim;
  ctx.lineWidth = 1;

  // Vertical grid lines
  for (let i = 1; i < cols; i++) {
    const x = i * gw + Math.sin(state.time * 1.8 + i) * jitter * (1 - state.similarity);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, state.h);
    ctx.stroke();
  }

  // Horizontal grid lines
  for (let j = 1; j < rows; j++) {
    const y = j * gh + Math.cos(state.time * 1.5 + j) * jitter * (1 - state.similarity);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(state.w, y);
    ctx.stroke();
  }

  // 3. Oscillating FFT Wireframe Ribbons
  const cx = state.w * 0.5;
  const cy = state.h * 0.5;
  const ribbons = 5; // Tweak to add/remove stacked wave lines

  for (let r = 0; r < ribbons; r++) {
    // Ribbon 0 = primary acid chartreuse, Ribbon 1 = accent purple, rest = soft foreground
    ctx.strokeStyle = r === 0 ? p.primary : r === 1 ? p.accent : p.fgSoft;
    ctx.lineWidth = r < 2 ? 2.2 : 1;
    ctx.beginPath();

    // Amplitude scales with sub-bass energy and shock spikes
    const amp = (40 + state.sub * 110 + state.shock * 90) * (1 - r * 0.14);

    for (let x = 0; x <= state.w; x += 12) {
      const norm = x / state.w; // 0..1 across screen width
      const wave =
        Math.sin(norm * Math.PI * (4 + r) + state.time * (2.2 + r * 0.5)) *
          amp *
          (0.4 + state.entropy * 0.9) +
        Math.cos(norm * Math.PI * 10 - state.time * 3.1) * (state.high * 38);

      const y = cy + wave + (r - 2) * 28;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 4. Center targeting crosshair
  ctx.strokeStyle = p.primary;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy);
  ctx.lineTo(cx + 28, cy);
  ctx.moveTo(cx, cy - 28);
  ctx.lineTo(cx, cy + 28);
  ctx.stroke();

  // 5. Kinetic Track Title & Telemetry Readout
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(32 + state.sub * 26)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(TRACK_TITLES[state.trackIndex], cx, cy - 110);

  ctx.fillStyle = p.primary;
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(
    `BPM ${state.bpm} // LOG1P ${state.dampening.toFixed(3)} // SIM ${state.similarity.toFixed(2)}`,
    cx,
    cy + 140
  );
}