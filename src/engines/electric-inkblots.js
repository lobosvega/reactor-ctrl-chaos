/**
 * src/engines/electric-inkblots.js
 * ENGINE 03 // ELECTRIC INKBLOTS
 * Bilateral mirrored 2D Metaballs (implicit scalar field) with
 * procedural noise tearing and multi-band iso-contour bleed.
 */

import { state } from '../core/state.js';

// --- Tunable Constants ---
const INK_SCALE = 0.28; // Pixel buffer resolution (higher = sharper edges, heavier CPU)
const BLOB_COUNT = 16;  // Total lava-lamp blobs evaluated per half

let inkW = 220;
let inkH = 140;
const inkCanvas = document.createElement('canvas');
const inkCtx = inkCanvas.getContext('2d');
let inkImg = null;

const inkBlobs = [];
const inkSplatters = [];

/**
 * Initializes the offscreen buffer and distributes blobs across 3 size tiers
 * (primary anchors, medium clusters, micro satellites) so they don't fuse into 1 amoeba.
 */
export function initInkblots() {
  inkW = Math.max(160, Math.floor((state.w || window.innerWidth) * INK_SCALE));
  inkH = Math.max(110, Math.floor((state.h || window.innerHeight) * INK_SCALE));
  inkCanvas.width = inkW;
  inkCanvas.height = inkH;
  inkImg = inkCtx.createImageData(inkW, inkH);

  inkBlobs.length = 0;
  for (let i = 0; i < BLOB_COUNT; i++) {
    let r;
    if (i < 3) r = 0.048 + Math.random() * 0.022;      // Primary anchor blobs
    else if (i < 9) r = 0.026 + Math.random() * 0.018; // Medium clusters
    else r = 0.012 + Math.random() * 0.012;            // Micro satellites

    inkBlobs.push({
      x: 0.03 + Math.random() * 0.24, // Right half coordinates (mirrored onto left)
      y: (Math.random() - 0.5) * 0.56,
      vx: (Math.random() - 0.5) * 0.14,
      vy: (Math.random() - 0.5) * 0.22,
      r,
      phase: Math.random() * Math.PI * 2,
    });
  }
}

/**
 * Ejects detached ink droplets outward on strong beats or shock triggers.
 */
export function spawnInkSplatter(amount = 10) {
  for (let i = 0; i < amount; i++) {
    const angle = (Math.random() - 0.5) * Math.PI * 1.4;
    const speed = 0.18 + Math.random() * 0.5;
    inkSplatters.push({
      x: 0.02 + Math.random() * 0.16,
      y: (Math.random() - 0.5) * 0.42,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 0.008 + Math.random() * 0.02,
      life: 1.0,
    });
  }
  if (inkSplatters.length > 48) {
    inkSplatters.splice(0, inkSplatters.length - 48);
  }
}

/**
 * Renders one frame of the mirrored metaball inkblot field.
 */
export function drawElectricInkblots(ctx, p) {
  if (!inkImg || inkBlobs.length === 0) initInkblots();

  const dt = 0.016;
  const speedMul = (0.45 + (state.bpm - 70) / 90) * (0.7 + state.entropy * 1.6 + state.shock * 2.2);

  // Automatic transient splatter ejection
  if (state.shock > 0.45 && Math.random() < 0.7) {
    spawnInkSplatter(3);
  } else if (state.transient > 0.72 && Math.random() < 0.25 + state.entropy * 0.4) {
    spawnInkSplatter(2);
  }

  // Update blob convection physics
  for (const b of inkBlobs) {
    b.phase += dt * (1.2 + state.entropy * 2.4);
    b.vy += Math.sin(b.phase * 0.8 + b.x * 6) * 0.2 * dt;
    b.vx += Math.cos(b.phase * 0.6 + b.y * 5) * 0.14 * dt;

    // Gentle spring tether keeping blobs framed in negative space
    b.vx -= (b.x - 0.14) * 0.34 * dt;
    b.vy -= b.y * 0.38 * dt;
    b.vx *= 0.985;
    b.vy *= 0.985;

    b.x += b.vx * speedMul * dt;
    b.y += b.vy * speedMul * dt;

    // Soft containment bounds
    if (b.x < 0.01) { b.x = 0.01; b.vx = Math.abs(b.vx) * 0.8; }
    if (b.x > 0.34) { b.x = 0.34; b.vx = -Math.abs(b.vx) * 0.8; }
    if (b.y < -0.36) { b.y = -0.36; b.vy = Math.abs(b.vy) * 0.8; }
    if (b.y > 0.36) { b.y = 0.36; b.vy = -Math.abs(b.vy) * 0.8; }
  }

  // Update detached splatter droplets
  for (let i = inkSplatters.length - 1; i >= 0; i--) {
    const s = inkSplatters[i];
    s.x += s.vx * dt * (1 + state.entropy);
    s.y += s.vy * dt * (1 + state.entropy);
    s.vx *= 0.96;
    s.vy *= 0.96;
    s.life -= dt * (0.45 + (1 - state.similarity) * 0.35);
    if (s.life <= 0) inkSplatters.splice(i, 1);
  }

  // Evaluate bilateral mirrored metaball scalar field pixel-by-pixel
  const data = inkImg.data;
  const [br, bg, bb] = p.bgRgb;
  const [ar, ag, ab] = p.primaryRgb;
  const [pr, pg, pb] = p.accentRgb;
  const [fr, fg, fb] = state.theme === 'dark' ? [244, 243, 239] : [10, 10, 11];

  const aspect = inkW / inkH;
  const tearAmp = state.entropy * 0.24 + state.shock * 0.32;
  const scalePulse = 1 + state.sub * 0.12 + state.shock * 0.15;

  for (let py = 0; py < inkH; py++) {
    const ny = py / inkH - 0.5;
    for (let px = 0; px < inkW; px++) {
      // Exact bilateral domain folding: zero center seam
      const ax = Math.abs(px / inkW - 0.5) / scalePulse;
      const ay = ny / scalePulse;

      let field = 0;
      for (let i = 0; i < inkBlobs.length; i++) {
        const b = inkBlobs[i];
        const dx = (ax - b.x) * aspect;
        const dy = ay - b.y;
        const r = b.r * (0.9 + 0.14 * Math.sin(b.phase));
        field += (r * r) / (dx * dx + dy * dy + 0.0009);
      }
      for (let i = 0; i < inkSplatters.length; i++) {
        const s = inkSplatters[i];
        const dx = (ax - s.x) * aspect;
        const dy = ay - s.y;
        const r = s.r * s.life;
        field += (r * r) / (dx * dx + dy * dy + 0.0005);
      }

      // Procedural noise displacement for blotchy organic edges
      const blotNoise =
        Math.sin(ax * 42 + state.time * 2.1) *
        Math.cos(ay * 38 - state.time * 1.8) *
        tearAmp;
      const val = field + blotNoise;

      // Multi-band iso-contouring (Ink Core -> Purple Halo -> Acid Rim -> Background)
      const o = (py * inkW + px) * 4;
      if (val > 2.25) {
        const coreMix = Math.min(1, (val - 2.25) * 1.2);
        data[o] = Math.round(fr * (1 - coreMix * 0.08));
        data[o + 1] = Math.round(fg * (1 - coreMix * 0.08));
        data[o + 2] = Math.round(fb * (1 - coreMix * 0.08));
      } else if (val > 1.55) {
        const t = (val - 1.55) / 0.7;
        data[o] = Math.round(pr * t + ar * (1 - t) * 0.35 + br * (1 - t) * 0.65);
        data[o + 1] = Math.round(pg * t + ag * (1 - t) * 0.35 + bg * (1 - t) * 0.65);
        data[o + 2] = Math.round(pb * t + ab * (1 - t) * 0.35 + bb * (1 - t) * 0.65);
      } else if (val > 1.15) {
        const t = (val - 1.15) / 0.4;
        data[o] = Math.round(br + (ar - br) * t);
        data[o + 1] = Math.round(bg + (ag - bg) * t);
        data[o + 2] = Math.round(bb + (ab - bb) * t);
      } else {
        data[o] = br;
        data[o + 1] = bg;
        data[o + 2] = bb;
      }
      data[o + 3] = 255;
    }
  }

  inkCtx.putImageData(inkImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(inkCanvas, 0, 0, state.w, state.h);

  // Subtle center fold spine line
  ctx.strokeStyle = p.fgDim;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.moveTo(state.w * 0.5, 0);
  ctx.lineTo(state.w * 0.5, state.h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Minimal telemetry footer stamp
  ctx.fillStyle = p.fgSoft;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `FIG.03 // ELECTRIC_INKBLOTS // BLOBS: ${inkBlobs.length} // SPLATTER: ${inkSplatters.length} // SIM: ${state.similarity.toFixed(2)}`,
    state.w * 0.5,
    state.h - 24
  );
}