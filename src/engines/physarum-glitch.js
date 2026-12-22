/**
 * src/engines/physarum-glitch.js
 * ENGINE 02 // PHYSARUM GLITCH [EXACT 1:1 PORT OF APPROVED MCPM HTML]
 * Matches reactor_ctrl_chaos_02_physarum_glitch.html:
 * - 502 x 284 dual-species Float32Array buffers + 3x3 blur diffusion
 * - Well attraction & repelField inside sense()
 * - Logarithmic alpha compression + per-row pixel-buffer scanline tear
 * - Crisp stippled spores overlaid on soft cloudy blooms
 * - Draggable / spawnable (alternating ACID & PURP) / removable WELL nodes
 * - Injects engine-specific control hints under EVENT_LOG // JSON_STREAM
 */

import { state } from '../core/state.js';

const SIM_W = 502;
const SIM_H = 284;
const SIZE = SIM_W * SIM_H;
const NUM_AGENTS = 3200;

const simCanvas = document.createElement('canvas');
simCanvas.width = SIM_W;
simCanvas.height = SIM_H;
const simCtx = simCanvas.getContext('2d', { willReadFrequently: false });
const imgData = simCtx.createImageData(SIM_W, SIM_H);
const pixels = imgData.data;

let trailChartreuse = new Float32Array(SIZE);
let trailChartreuseNext = new Float32Array(SIZE);
let trailPurple = new Float32Array(SIZE);
let trailPurpleNext = new Float32Array(SIZE);
const repelField = new Float32Array(SIZE);

// Packed agent array: [x, y, angle, species (0 = chartreuse, 1 = purple)]
const agents = new Float32Array(NUM_AGENTS * 4);

const wells = [
  { id: 'WELL_01', x: SIM_W * 0.30, y: SIM_H * 0.56, species: 1, r: 44 },
  { id: 'WELL_02', x: SIM_W * 0.66, y: SIM_H * 0.38, species: 0, r: 42 },
  { id: 'WELL_03', x: SIM_W * 0.50, y: SIM_H * 0.68, species: 1, r: 34 },
];

let shockTimer = 0;
const shockDuration = 0.62;
let shockSeed = 0;
let shockX = SIM_W * 0.5;
let shockY = SIM_H * 0.5;
let phase = 0;
let lastTime = performance.now();

// Pointer & well-spawning state
let pointerBound = false;
let dragging = false;
let paintRepel = false;
let activeWell = null;
let lastCanvas = null;
let nextWellSpecies = 0; // 0 = ACID, 1 = PURP (alternates reliably even after shift())
let wellCounter = 4;

function updatePanelHints() {
  if (document.getElementById('physarum-hints')) return;

  // Match ONLY the leaf text node element (n.children.length === 0) so we don't grab an outer wrapper
  const header = Array.from(document.querySelectorAll('div, span, h3, h4, label, p')).find(
    (n) => n.children.length === 0 && n.textContent.trim().includes('EVENT_LOG // JSON_STREAM')
  );

  const hint = document.createElement('div');
  hint.id = 'physarum-hints';
  hint.style.cssText =
    'font-size:9px;line-height:1.5;color:#a3e635;opacity:0.85;margin-top:8px;padding:6px 8px;border:1px solid rgba(163,230,53,0.35);font-family:"JetBrains Mono",monospace;';
  hint.innerHTML =
    'L-Click/Drag: Move or spawn Well.<br/>' +
    'Dbl-Click Well: Remove Well.<br/>' +
    'R-Click/Shift+Drag: Light repulsion.<br/>' +
    'Space: Radial shock + pixel-buffer tear.';

  if (header) {
    const headerRow = header.parentElement;
    const section = headerRow && headerRow.parentElement;
    if (section) {
      section.appendChild(hint);
      return;
    }
  }

  // Fallback: pin visibly at bottom-right above the status bar if DOM layout differs
  hint.style.position = 'fixed';
  hint.style.right = '14px';
  hint.style.bottom = '34px';
  hint.style.zIndex = '9999';
  hint.style.background = 'rgba(10,11,14,0.88)';
  document.body.appendChild(hint);
}

function stampRepel(cx, cy, rad, strength) {
  const r = Math.ceil(rad);
  const r2 = rad * rad;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    const wy = ((y % SIM_H) + SIM_H) % SIM_H;
    const dy = y - cy;
    const row = wy * SIM_W;
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const wx = ((x % SIM_W) + SIM_W) % SIM_W;
        const f = 1 - Math.sqrt(d2) / rad;
        repelField[row + wx] = Math.min(2.2, repelField[row + wx] + strength * f * f);
      }
    }
  }
}

function createWell(x, y) {
  if (wells.length >= 8) wells.shift();
  const idNum = String(wellCounter++).padStart(2, '0');
  const nw = {
    id: `WELL_${idNum}`,
    x,
    y,
    species: nextWellSpecies,
    r: 40,
  };
  nextWellSpecies = 1 - nextWellSpecies;
  wells.push(nw);
  return nw;
}

function bindPointerEvents(canvas) {
  if (pointerBound && lastCanvas === canvas) return;
  lastCanvas = canvas;
  pointerBound = true;

  const toSim = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIM_W,
      y: ((e.clientY - rect.top) / rect.height) * SIM_H,
    };
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (!canvas.offsetParent) return;
    dragging = true;
    paintRepel = e.button === 2 || e.shiftKey;
    const pt = toSim(e);

    if (paintRepel) {
      stampRepel(pt.x, pt.y, 26, 1.2);
      return;
    }

    let best = null;
    let minD = 26;
    for (const w of wells) {
      const d = Math.hypot(w.x - pt.x, w.y - pt.y);
      if (d < minD) {
        minD = d;
        best = w;
      }
    }

    if (best) {
      activeWell = best;
    } else {
      activeWell = createWell(pt.x, pt.y);
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging || !lastCanvas) return;
    const pt = toSim(e);
    if (paintRepel) {
      stampRepel(pt.x, pt.y, 22, 0.9);
    } else if (activeWell) {
      activeWell.x = pt.x;
      activeWell.y = pt.y;
    }
  });

  window.addEventListener('pointerup', () => {
    dragging = false;
    paintRepel = false;
    activeWell = null;
  });

  canvas.addEventListener('dblclick', (e) => {
    const pt = toSim(e);
    for (let i = wells.length - 1; i >= 0; i--) {
      if (Math.hypot(wells[i].x - pt.x, wells[i].y - pt.y) < 18 && wells.length > 1) {
        wells.splice(i, 1);
        return;
      }
    }
  });
}

function sense(x, y, isPurple, crossAffinity) {
  const wx = (((x | 0) % SIM_W) + SIM_W) % SIM_W;
  const wy = (((y | 0) % SIM_H) + SIM_H) % SIM_H;
  const idx = wy * SIM_W + wx;

  const own = isPurple ? trailPurple[idx] : trailChartreuse[idx];
  const opp = isPurple ? trailChartreuse[idx] : trailPurple[idx];

  let val = own + opp * crossAffinity - repelField[idx] * 2.0;

  for (let w = 0; w < wells.length; w++) {
    const well = wells[w];
    const dx = wx - well.x;
    const dy = wy - well.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < well.r * well.r) {
      const pull = 1 - Math.sqrt(d2) / well.r;
      val += pull * (well.species === isPurple ? 0.95 : 0.25);
    }
  }
  return val > 0 ? val : 0;
}

export function initPhysarum() {
  updatePanelHints();
  trailChartreuse.fill(0);
  trailChartreuseNext.fill(0);
  trailPurple.fill(0);
  trailPurpleNext.fill(0);
  repelField.fill(0);

  for (let i = 0; i < NUM_AGENTS; i++) {
    const idx = i * 4;
    agents[idx] = Math.random() * SIM_W;
    agents[idx + 1] = Math.random() * SIM_H;
    agents[idx + 2] = Math.random() * Math.PI * 2;
    agents[idx + 3] = i % 2;
  }
}

export function onPhysarumBeat(beatCount) {
  if (beatCount === 1 || Math.random() < 0.25) {
    if (wells.length < 6) {
      createWell(
        SIM_W * (0.2 + Math.random() * 0.6),
        SIM_H * (0.2 + Math.random() * 0.6)
      );
    }
  }
}

export function triggerPhysarumShock() {
  const cx = SIM_W * (0.28 + Math.random() * 0.44);
  const cy = SIM_H * (0.28 + Math.random() * 0.44);
  shockX = cx;
  shockY = cy;
  shockTimer = shockDuration;
  shockSeed = Math.random() * 1000;

  const radius = 145;
  const r2 = radius * radius;

  for (let i = 0; i < NUM_AGENTS; i++) {
    const idx = i * 4;
    const ax = agents[idx];
    const ay = agents[idx + 1];
    const dx = ax - cx;
    const dy = ay - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r2 && d2 > 0.01) {
      const dist = Math.sqrt(d2);
      const falloff = 1 - dist / radius;
      const outAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.4;
      agents[idx + 2] = outAngle;
      const burst = 10 + falloff * 24;
      agents[idx] = (ax + Math.cos(outAngle) * burst + SIM_W) % SIM_W;
      agents[idx + 1] = (ay + Math.sin(outAngle) * burst + SIM_H) % SIM_H;
    }
  }

  stampRepel(cx, cy, 34, 1.4);
}

export function drawPhysarumGlitch(ctx, p) {
  if (ctx.canvas) bindPointerEvents(ctx.canvas);
  updatePanelHints();
  if (agents[0] === 0 && agents[1] === 0) initPhysarum();

  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const shockFactor = shockTimer > 0 ? shockTimer / shockDuration : 0;
  if (shockTimer > 0) shockTimer = Math.max(0, shockTimer - dt);

  const sub = state.sub || 0.2;
  const hi = state.hi || 0.1;
  const entropy = state.entropy ?? 0.58;
  const similarity = state.similarity ?? 0.16;

  // Shuttle-streaming breathing wave
  phase += 0.04 + sub * 0.08;
  const wave = Math.sin(phase);
  const shuttle = wave > 0 ? wave * 1.05 : wave * 0.48;
  const breathing = 0.52;

  const activeTemp = Math.max(0.18, 0.72 + shockFactor * 1.45);
  const invTemp = 1.0 / activeTemp;
  const eps = 0.028;

  const activeEntropy = entropy + shockFactor * 1.15;
  const crossAffinity = similarity * 0.65;

  const sAngle = 0.48 + hi * 0.14;
  const sDist = 9.5 + shuttle * 2.2 * breathing;
  const turnSpeed = 0.38;
  const moveStep = (1.15 + shuttle * 0.45 * breathing + sub * 0.28) * (1 + shockFactor * 0.75);
  const deposit = 0.26;
  const decay = 0.938;

  // 1. Move agents with 3-sensor MCPM stochastic steering
  for (let i = 0; i < NUM_AGENTS; i++) {
    const idx = i * 4;
    let x = agents[idx];
    let y = agents[idx + 1];
    let angle = agents[idx + 2];
    const isPurple = agents[idx + 3] | 0;

    const vL = sense(
      x + Math.cos(angle - sAngle) * sDist,
      y + Math.sin(angle - sAngle) * sDist,
      isPurple,
      crossAffinity
    );
    const vC = sense(
      x + Math.cos(angle) * sDist,
      y + Math.sin(angle) * sDist,
      isPurple,
      crossAffinity
    );
    const vR = sense(
      x + Math.cos(angle + sAngle) * sDist,
      y + Math.sin(angle + sAngle) * sDist,
      isPurple,
      crossAffinity
    );

    const pL = Math.pow(vL + eps, invTemp);
    const pC = Math.pow(vC + eps, invTemp);
    const pR = Math.pow(vR + eps, invTemp);
    const pick = Math.random() * (pL + pC + pR);

    if (pick < pL) {
      angle -= turnSpeed * (0.7 + Math.random() * 0.6);
    } else if (pick >= pL + pC) {
      angle += turnSpeed * (0.7 + Math.random() * 0.6);
    }

    angle += (Math.random() - 0.5) * activeEntropy * 0.42;

    x = (x + Math.cos(angle) * moveStep + SIM_W) % SIM_W;
    y = (y + Math.sin(angle) * moveStep + SIM_H) % SIM_H;

    agents[idx] = x;
    agents[idx + 1] = y;
    agents[idx + 2] = angle;

    const pIdx = (y | 0) * SIM_W + (x | 0);
    if (isPurple) {
      const nv = trailPurple[pIdx] + deposit;
      trailPurple[pIdx] = nv > 1.35 ? 1.35 : nv;
    } else {
      const nv = trailChartreuse[pIdx] + deposit;
      trailChartreuse[pIdx] = nv > 1.35 ? 1.35 : nv;
    }
  }

  // 2. 3x3 blur diffusion + decay on BOTH species buffers
  for (let y = 0; y < SIM_H; y++) {
    const yU = ((y - 1 + SIM_H) % SIM_H) * SIM_W;
    const yM = y * SIM_W;
    const yD = ((y + 1) % SIM_H) * SIM_W;
    for (let x = 0; x < SIM_W; x++) {
      const xL = (x - 1 + SIM_W) % SIM_W;
      const xR = (x + 1) % SIM_W;

      const cSum =
        trailChartreuse[yU + xL] + trailChartreuse[yU + x] + trailChartreuse[yU + xR] +
        trailChartreuse[yM + xL] + trailChartreuse[yM + x] + trailChartreuse[yM + xR] +
        trailChartreuse[yD + xL] + trailChartreuse[yD + x] + trailChartreuse[yD + xR];

      const pSum =
        trailPurple[yU + xL] + trailPurple[yU + x] + trailPurple[yU + xR] +
        trailPurple[yM + xL] + trailPurple[yM + x] + trailPurple[yM + xR] +
        trailPurple[yD + xL] + trailPurple[yD + x] + trailPurple[yD + xR];

      const idx = yM + x;
      trailChartreuseNext[idx] = cSum * 0.111111 * decay;
      trailPurpleNext[idx] = pSum * 0.111111 * decay;

      if (repelField[idx] > 0.004) repelField[idx] *= 0.945;
      else repelField[idx] = 0;
    }
  }

  let tmp = trailChartreuse;
  trailChartreuse = trailChartreuseNext;
  trailChartreuseNext = tmp;
  tmp = trailPurple;
  trailPurple = trailPurpleNext;
  trailPurpleNext = tmp;

  // 3. Dual-species composite render with per-row scanline tear
  const isDark = state.theme === 'dark';
  const bgR = isDark ? 10 : 244;
  const bgG = isDark ? 11 : 243;
  const bgB = isDark ? 14 : 238;

  for (let y = 0; y < SIM_H; y++) {
    const yM = y * SIM_W;
    let rowShift = 0;
    if (shockFactor > 0.04) {
      const band = Math.sin((y >> 2) * 19.3 + shockSeed) * 43758.5453;
      const frac = band - Math.floor(band);
      if (frac > 0.68) {
        rowShift = ((frac - 0.84) * 90 * shockFactor) | 0;
      }
    }

    for (let x = 0; x < SIM_W; x++) {
      const sx = (x + rowShift + SIM_W) % SIM_W;
      const cRaw = trailChartreuse[yM + sx];
      const pRaw = trailPurple[yM + sx];

      const aC = cRaw > 0.015 ? Math.min(0.88, Math.pow(cRaw * 0.95, 0.72)) : 0;
      const aP = pRaw > 0.015 ? Math.min(0.88, Math.pow(pRaw * 0.95, 0.72)) : 0;

      let r = bgR;
      let g = bgG;
      let b = bgB;

      if (!isDark) {
        if (aC > 0) {
          r -= aC * (244 - 132);
          g -= aC * (243 - 204);
          b -= aC * (238 - 22);
        }
        if (aP > 0) {
          r -= aP * (244 - 124);
          g -= aP * (243 - 58);
          b -= aP * (238 - 237);
        }
      } else {
        if (aC > 0) {
          r += aC * 163;
          g += aC * 230;
          b += aC * 53;
        }
        if (aP > 0) {
          r += aP * 147;
          g += aP * 51;
          b += aP * 234;
        }
      }

      const pOff = (yM + x) * 4;
      pixels[pOff] = r < 0 ? 0 : r > 255 ? 255 : r;
      pixels[pOff + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      pixels[pOff + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      pixels[pOff + 3] = 255;
    }
  }

  simCtx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(simCanvas, 0, 0, state.w, state.h);

  // 4. Crisp stippled swarming spores overlay
  const scaleX = state.w / SIM_W;
  const scaleY = state.h / SIM_H;

  ctx.fillStyle = isDark ? 'rgba(163, 230, 53, 0.78)' : 'rgba(132, 204, 22, 0.72)';
  ctx.beginPath();
  for (let i = 0; i < NUM_AGENTS; i += 2) {
    const idx = i * 4;
    ctx.rect(agents[idx] * scaleX, agents[idx + 1] * scaleY, 1.6, 1.6);
  }
  ctx.fill();

  ctx.fillStyle = isDark ? 'rgba(168, 85, 247, 0.78)' : 'rgba(124, 58, 237, 0.72)';
  ctx.beginPath();
  for (let i = 1; i < NUM_AGENTS; i += 2) {
    const idx = i * 4;
    ctx.rect(agents[idx] * scaleX, agents[idx + 1] * scaleY, 1.6, 1.6);
  }
  ctx.fill();

  // 5. Clinical schematic overlay (FIG.02)
  const cx = state.w * 0.5;
  const cy = state.h * 0.5;
  const fw = Math.min(state.w * 0.52, 560);
  const fh = Math.min(state.h * 0.44, 310);
  const fx = cx - fw * 0.5;
  const fy = cy - fh * 0.5;

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = isDark ? 'rgba(226,232,240,0.22)' : 'rgba(20,22,26,0.22)';
  ctx.strokeRect(fx, fy, fw, fh);
  ctx.restore();

  const bLen = 11;
  ctx.strokeStyle = isDark ? 'rgba(163,230,53,0.75)' : 'rgba(124,58,237,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(fx, fy + bLen); ctx.lineTo(fx, fy); ctx.lineTo(fx + bLen, fy);
  ctx.moveTo(fx + fw - bLen, fy); ctx.lineTo(fx + fw, fy); ctx.lineTo(fx + fw, fy + bLen);
  ctx.moveTo(fx, fy + fh - bLen); ctx.lineTo(fx, fy + fh); ctx.lineTo(fx + bLen, fy + fh);
  ctx.moveTo(fx + fw - bLen, fy + fh); ctx.lineTo(fx + fw, fy + fh); ctx.lineTo(fx + fw, fy + fh - bLen);
  ctx.stroke();

  const statusText = shockFactor > 0.05 ? 'OUTLIER_SHOCK_DISPERSAL' : 'MYCELIAL_HOMEOSTASIS';
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.fillStyle = isDark ? 'rgba(226,232,240,0.68)' : 'rgba(20,22,26,0.68)';
  ctx.textAlign = 'left';
  ctx.fillText(`FIG.02 — DUAL-SPECIES PHYSARUM // AGENTS: ${NUM_AGENTS} // SIM: ${SIM_W}×${SIM_H}`, fx, fy - 7);
  ctx.fillText(`STATUS: ${statusText} // COHESION ${similarity.toFixed(2)}`, fx, fy + fh + 13);

  for (const w of wells) {
    const wx = w.x * scaleX;
    const wy = w.y * scaleY;
    const color = w.species === 1
      ? (isDark ? '#a855f7' : '#7c3aed')
      : (isDark ? '#a3e635' : '#65a30d');
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(wx, wy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx - 11, wy); ctx.lineTo(wx + 11, wy);
    ctx.moveTo(wx, wy - 11); ctx.lineTo(wx, wy + 11);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(`${w.id} [${w.species === 1 ? 'PURP' : 'ACID'}]`, wx + 13, wy + 3);
  }

  if (shockFactor > 0.02) {
    const sx = shockX * scaleX;
    const sy = shockY * scaleY;
    const r = (1 - shockFactor) * 210 + 18;
    ctx.strokeStyle = isDark
      ? `rgba(212, 255, 0, ${shockFactor * 0.55})`
      : `rgba(124, 58, 237, ${shockFactor * 0.55})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}