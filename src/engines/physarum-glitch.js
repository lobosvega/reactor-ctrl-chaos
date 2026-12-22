/**
 * src/engines/physarum-glitch.js
 * ENGINE 02 // PHYSARUM GLITCH
 * Dual-species Physarum Polycephalum Agent-Based Model (ABM).
 *
 * 2,600 autonomous agents sense, turn toward, and deposit pheromone trails
 * on two competing grids (Acid Chartreuse vs. Vibrant Purple).
 */

import { state } from '../core/state.js';

// --- Tunable Simulation Constants ---
const NUM_AGENTS = 2600; // Total autonomous slime mold agents
const SIM_SCALE = 0.25;  // Buffer resolution (higher = finer veins, more CPU work)

// --- Internal Offscreen Simulation State ---
let simW = 240;
let simH = 160;
const simCanvas = document.createElement('canvas');
const simCtx = simCanvas.getContext('2d');
let simImg = null;
let trailA = null; // Species 0 (Acid Chartreuse) pheromone map
let trailB = null; // Species 1 (Vibrant Purple) pheromone map

const agents = [];
const nutrientWells = [];
const toxicWave = { active: false, x: 0, y: 0, radius: 0, strength: 0 };

/**
 * Samples the pheromone trail at a point ahead of an agent.
 * Agents are attracted to their own species' trail and mildly repelled by the other.
 */
function senseTrail(x, y, angle, dist, species) {
  const sx = Math.floor((x + Math.cos(angle) * dist + simW) % simW);
  const sy = Math.floor((y + Math.sin(angle) * dist + simH) % simH);
  const idx = sy * simW + sx;
  const own = species === 0 ? trailA[idx] : trailB[idx];
  const other = species === 0 ? trailB[idx] : trailA[idx];
  return own - other * 0.35;
}

/**
 * Initializes (or resets on resize) the trail buffers, agents, and starter wells.
 */
export function initPhysarum() {
  simW = Math.max(120, Math.floor((state.w || window.innerWidth) * SIM_SCALE));
  simH = Math.max(90, Math.floor((state.h || window.innerHeight) * SIM_SCALE));
  simCanvas.width = simW;
  simCanvas.height = simH;
  simImg = simCtx.createImageData(simW, simH);
  trailA = new Float32Array(simW * simH);
  trailB = new Float32Array(simW * simH);

  // Spawn agents in a ring facing inward toward the center
  agents.length = 0;
  for (let i = 0; i < NUM_AGENTS; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * Math.min(simW, simH) * 0.36;
    agents.push({
      x: simW * 0.5 + Math.cos(angle) * rad,
      y: simH * 0.5 + Math.sin(angle) * rad,
      angle: angle + Math.PI,
      species: i % 2, // Alternate between species 0 and 1
    });
  }

  // Starter nutrient wells
  nutrientWells.length = 0;
  nutrientWells.push(
    { x: simW * 0.34, y: simH * 0.45, species: 0, life: 1.0 },
    { x: simW * 0.66, y: simH * 0.55, species: 1, life: 1.0 }
  );
}

/**
 * Called on beats by the main loop to occasionally drop fresh nutrient wells.
 */
export function onPhysarumBeat(beatCount) {
  if ((beatCount === 1 || Math.random() < 0.35) && nutrientWells.length < 4) {
    nutrientWells.push({
      x: simW * (0.2 + Math.random() * 0.6),
      y: simH * (0.2 + Math.random() * 0.6),
      species: Math.random() < 0.5 ? 0 : 1,
      life: 1.0,
    });
  }
}

/**
 * Called when the user hits Spacebar or clicks Outlier / Shock.
 */
export function triggerPhysarumShock() {
  toxicWave.active = true;
  toxicWave.x = simW * (0.35 + Math.random() * 0.3);
  toxicWave.y = simH * (0.35 + Math.random() * 0.3);
  toxicWave.radius = 6;
  toxicWave.strength = 1.0;
}

/**
 * Advances the simulation by one frame and draws it with the clinical overlay.
 */
export function drawPhysarumGlitch(ctx, p) {
  if (!trailA || trailA.length !== simW * simH) initPhysarum();

  // 1. Evaporate / decay pheromone trails (higher similarity = longer-lasting veins)
  const decay = 0.89 + state.similarity * 0.085;
  for (let i = 0; i < trailA.length; i++) {
    trailA[i] *= decay;
    trailB[i] *= decay;
  }

  // 2. Deposit radial nutrient wells
  for (let k = nutrientWells.length - 1; k >= 0; k--) {
    const nw = nutrientWells[k];
    nw.life *= 0.992;
    const rad = 5;
    const tArr = nw.species === 0 ? trailA : trailB;

    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = Math.floor(nw.x + dx);
        const py = Math.floor(nw.y + dy);
        if (px >= 0 && px < simW && py >= 0 && py < simH) {
          const d = Math.hypot(dx, dy);
          if (d <= rad) {
            tArr[py * simW + px] = Math.min(1, tArr[py * simW + px] + 0.14 * (1 - d / rad));
          }
        }
      }
    }
    if (nw.life < 0.08) nutrientWells.splice(k, 1);
  }

  // 3. Expand toxic repulsion shockwave ring
  if (toxicWave.active) {
    toxicWave.radius += 5.5 + state.sub * 4;
    toxicWave.strength *= 0.94;
    if (toxicWave.strength < 0.04) toxicWave.active = false;
  }

  // 4. Steer & move all 2,600 autonomous agents
  const sensorAngle = 0.35 + state.entropy * 0.65;
  const sensorDist = 7 + state.similarity * 10;
  const turnSpeed = 0.22 + state.entropy * 0.35;
  const stepSpeed = 1.15 + state.sub * 1.35 + state.shock * 1.6;

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];

    // Sample 3 forward sensors: Front, Left, Right
    const f = senseTrail(a.x, a.y, a.angle, sensorDist, a.species);
    const l = senseTrail(a.x, a.y, a.angle - sensorAngle, sensorDist, a.species);
    const r = senseTrail(a.x, a.y, a.angle + sensorAngle, sensorDist, a.species);

    if (f > l && f > r) {
      // Keep moving straight along the vein
    } else if (l > r) {
      a.angle -= turnSpeed;
    } else if (r > l) {
      a.angle += turnSpeed;
    } else {
      a.angle += (Math.random() - 0.5) * turnSpeed * 2.2;
    }

    // Override heading if hit by the toxic repulsion ring
    if (toxicWave.active) {
      const dx = a.x - toxicWave.x;
      const dy = a.y - toxicWave.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dist - toxicWave.radius) < 28) {
        a.angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.8;
      }
    }

    // Advance & wrap around edges (toroidal space)
    a.x += Math.cos(a.angle) * stepSpeed;
    a.y += Math.sin(a.angle) * stepSpeed;
    if (a.x < 0) a.x += simW;
    if (a.x >= simW) a.x -= simW;
    if (a.y < 0) a.y += simH;
    if (a.y >= simH) a.y -= simH;

    // Deposit pheromone behind the agent
    const idx = Math.floor(a.y) * simW + Math.floor(a.x);
    if (a.species === 0) trailA[idx] = Math.min(1, trailA[idx] + 0.55);
    else trailB[idx] = Math.min(1, trailB[idx] + 0.55);
  }

  // 5. Render pheromone arrays into the ImageData pixel buffer
  const data = simImg.data;
  const [br, bg, bb] = p.bgRgb;
  const [ar, ag, ab] = p.primaryRgb;
  const [pr, pg, pb] = p.accentRgb;

  for (let i = 0; i < trailA.length; i++) {
    const va = Math.min(1, trailA[i]);
    const vb = Math.min(1, trailB[i]);
    const o = i * 4;

    if (state.theme === 'dark') {
      // Additive glow on Obsidian background
      data[o] = Math.min(255, br + va * ar + vb * pr);
      data[o + 1] = Math.min(255, bg + va * ag + vb * pg);
      data[o + 2] = Math.min(255, bb + va * ab + vb * pb);
    } else {
      // Subtractive ink blending on Archival Bone background
      const mixA = va * 0.85;
      const mixB = vb * 0.85;
      data[o] = Math.max(0, Math.min(255, br - mixA * (br - ar) - mixB * (br - pr)));
      data[o + 1] = Math.max(0, Math.min(255, bg - mixA * (bg - ag) - mixB * (bg - pg)));
      data[o + 2] = Math.max(0, Math.min(255, bb - mixA * (bb - ab) - mixB * (bb - pb)));
    }
    data[o + 3] = 255;
  }

  simCtx.putImageData(simImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(simCanvas, 0, 0, state.w, state.h);

  // 6. Clinical dissection-style schematic overlay
  const sx = state.w / simW;
  const sy = state.h / simH;
  const cx = state.w * 0.5;
  const cy = state.h * 0.5;
  const boxW = Math.min(state.w * 0.68, 620);
  const boxH = Math.min(state.h * 0.62, 410);
  const bx = cx - boxW * 0.5;
  const by = cy - boxH * 0.5;

  ctx.strokeStyle = p.fgSoft;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(bx, by, boxW, boxH);
  ctx.setLineDash([]);

  // Corner L-brackets
  const brk = 16;
  ctx.strokeStyle = toxicWave.active ? p.primary : p.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, by + brk); ctx.lineTo(bx, by); ctx.lineTo(bx + brk, by);
  ctx.moveTo(bx + boxW - brk, by); ctx.lineTo(bx + boxW, by); ctx.lineTo(bx + boxW, by + brk);
  ctx.moveTo(bx, by + boxH - brk); ctx.lineTo(bx, by + boxH); ctx.lineTo(bx + brk, by + boxH);
  ctx.moveTo(bx + boxW - brk, by + boxH); ctx.lineTo(bx + boxW, by + boxH); ctx.lineTo(bx + boxW, by + boxH - brk);
  ctx.stroke();

  if (toxicWave.active) {
    ctx.strokeStyle = p.primary;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toxicWave.x * sx, toxicWave.y * sy, toxicWave.radius * sx, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Nutrient well targeting reticles
  ctx.font = '600 9px "JetBrains Mono", monospace';
  nutrientWells.forEach((nw, idx) => {
    const wx = nw.x * sx;
    const wy = nw.y * sy;
    ctx.strokeStyle = nw.species === 0 ? p.primary : p.accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(wx, wy, 10 + state.transient * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx - 16, wy); ctx.lineTo(wx + 16, wy);
    ctx.moveTo(wx, wy - 16); ctx.lineTo(wx, wy + 16);
    ctx.stroke();
    ctx.fillStyle = p.fg;
    ctx.textAlign = 'left';
    ctx.fillText(`WELL_0${idx + 1} [${nw.species === 0 ? 'ACID' : 'PURP'}]`, wx + 18, wy + 3);
  });

  ctx.fillStyle = p.fg;
  ctx.textAlign = 'left';
  ctx.fillText(
    `FIG.02 — DUAL-SPECIES PHYSARUM // AGENTS: ${NUM_AGENTS} // SIM: ${simW}×${simH}`,
    bx,
    by - 10
  );
  ctx.fillStyle = toxicWave.active ? p.primary : p.fgSoft;
  ctx.fillText(
    toxicWave.active
      ? 'STATUS: TOXIC_REPULSION_WAVE_ACTIVE'
      : `STATUS: MYCELIAL_HOMEOSTASIS // COHESION ${state.similarity.toFixed(2)}`,
    bx,
    by + boxH + 16
  );
}