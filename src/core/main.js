/**
 * src/core/main.js
 * ENTRY POINT — Wires together state, signal router, DOM controls,
 * and the three isolated visual engines in src/engines/.
 */

import { state, TRACK_TITLES, getPalette } from './state.js';
import { updateSignal, triggerShock, toggleMic } from './router.js';
import { drawTelemetryDeck } from '../engines/telemetry_deck.js';
import {
  initPhysarum,
  onPhysarumBeat,
  triggerPhysarumShock,
  drawPhysarumGlitch,
} from '../engines/physarum-glitch.js';
import {
  initInkblots,
  spawnInkSplatter,
  drawElectricInkblots,
} from '../engines/electric-inkblots.js';

// --- Canvas Bootstrap ---
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

// --- UI Helpers ---
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.style.opacity = '0';
  }, 1600);
}

function pushLog(type, payload = {}) {
  const consoleEl = document.getElementById('json-console');
  const countEl = document.getElementById('log-count');
  if (!consoleEl) return;
  state.logCount++;
  const entry = {
    t: new Date().toISOString().split('T')[1].slice(0, 8),
    evt: type,
    ...payload,
  };
  consoleEl.textContent = (JSON.stringify(entry) + '\n' + consoleEl.textContent).slice(0, 1800);
  if (countEl) countEl.textContent = `${state.logCount} EVTS`;
}

// --- Responsive Canvas Resize ---
function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  state.w = Math.max(1, Math.floor(rect.width));
  state.h = Math.max(1, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = state.w * dpr;
  canvas.height = state.h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const resEl = document.getElementById('hud-res');
  if (resEl) resEl.textContent = `${state.w}×${state.h}`;

  if (state.mode === 'physarum') initPhysarum();
  if (state.mode === 'editorial') initInkblots();
}

// --- Engine Mode Switcher ---
function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const labelMap = {
    telemetry: 'TELEMETRY_DECK_01',
    physarum: 'PHYSARUM_GLITCH_02',
    editorial: 'ELECTRIC_INKBLOTS_03',
  };
  document.getElementById('hud-engine-name').textContent = labelMap[mode];

  if (mode === 'physarum') initPhysarum();
  else if (mode === 'editorial') initInkblots();

  pushLog('ENGINE_SWAP', { mode });
}

// --- Shock Dispatch (delegates to whichever engine is active) ---
function handleShock() {
  triggerShock((newTrack) => {
    if (state.mode === 'physarum') triggerPhysarumShock();
    else if (state.mode === 'editorial') spawnInkSplatter(10);

    pushLog('OUTLIER_SHOCK', {
      track: newTrack,
      bpm: state.bpm,
      entropy: Number(state.entropy.toFixed(2)),
    });
  });
}

// --- Telemetry Footer & Mini FFT Bars ---
function updateTelemetryUI() {
  document.getElementById('tel-bpm').textContent = state.bpm;
  document.getElementById('tel-sim').textContent = state.similarity.toFixed(2);
  document.getElementById('tel-entropy').textContent = state.entropy.toFixed(2);
  document.getElementById('tel-damp').textContent = state.dampening.toFixed(3);
  document.getElementById('tel-beat').textContent = `${String(state.barCount).padStart(3, '0')}.${state.beatCount}`;
  document.getElementById('tel-track').textContent = `TRK: "${TRACK_TITLES[state.trackIndex]}"`;

  const statusEl = document.getElementById('tel-status');
  if (state.shock > 0.2) {
    statusEl.textContent = '▲ OUTLIER_SPIKE';
    statusEl.className = 'text-[#C8FF00] font-bold';
  } else {
    statusEl.textContent = '● LOCKED';
    statusEl.className = state.theme === 'dark' ? 'text-[#9D4EDD] font-bold' : 'text-[#7B2CBF] font-bold';
  }

  document.getElementById('bar-sub').style.height = `${Math.round(state.sub * 100)}%`;
  document.getElementById('bar-mid').style.height = `${Math.round(state.mid * 100)}%`;
  document.getElementById('bar-high').style.height = `${Math.round(state.high * 100)}%`;
  document.getElementById('num-sub').textContent = state.sub.toFixed(2);
  document.getElementById('num-mid').textContent = state.mid.toFixed(2);
  document.getElementById('num-high').textContent = state.high.toFixed(2);
  document.getElementById('val-dampening').textContent = `LOG1P: ${state.dampening.toFixed(3)}`;
}

// --- Main 60fps Animation Loop ---
function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;

  // FPS counter
  state.frameCount++;
  state.fpsTimer += dt;
  if (state.fpsTimer >= 0.5) {
    state.fps = Math.round(state.frameCount / state.fpsTimer);
    document.getElementById('hud-fps').textContent = state.fps;
    state.frameCount = 0;
    state.fpsTimer = 0;
  }

  if (!state.running) return;

  state.time += dt;
  updateSignal(dt, (beatCount) => {
    if (state.mode === 'physarum') onPhysarumBeat(beatCount);
  });

  const p = getPalette();
  if (state.mode === 'telemetry') {
    drawTelemetryDeck(ctx, p);
  } else if (state.mode === 'physarum') {
    drawPhysarumGlitch(ctx, p);
  } else {
    drawElectricInkblots(ctx, p);
  }

  updateTelemetryUI();
}

// --- Bind DOM Events ---
window.addEventListener('resize', resize);
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});
document.getElementById('btn-shock').addEventListener('click', handleShock);
document.getElementById('btn-play-pause').addEventListener('click', (e) => {
  state.running = !state.running;
  e.currentTarget.textContent = state.running ? 'PAUSE STREAM' : 'RESUME STREAM';
  pushLog('STREAM_STATE', { running: state.running });
});
document.getElementById('btn-mic').addEventListener('click', () => {
  toggleMic((active, msg) => {
    document.getElementById('btn-mic').textContent = active ? 'LIVE MIC: ON' : 'LIVE MIC: OFF';
    document.getElementById('stream-badge').textContent = active ? 'MIC_LIVE' : 'SIM_ACTIVE';
    showToast(active ? 'LIVE MICROPHONE CONNECTED' : msg);
    pushLog('MIC_ROUTING', { active, status: msg });
  });
});
document.getElementById('btn-theme').addEventListener('click', () => {
  const html = document.documentElement;
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  html.classList.toggle('dark', state.theme === 'dark');
  html.classList.toggle('light', state.theme === 'light');
  pushLog('THEME_SWAP', { theme: state.theme });
});
document.getElementById('btn-drawer-toggle').addEventListener('click', () => {
  state.drawerOpen = !state.drawerOpen;
  document.getElementById('control-drawer').style.transform = state.drawerOpen ? 'translateX(0)' : 'translateX(100%)';
});
document.getElementById('btn-snapshot').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `reactor-${state.mode}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('PNG SNAPSHOT EXPORTED');
});

// Sliders
document.getElementById('slider-bpm').addEventListener('input', (e) => {
  state.bpm = parseInt(e.target.value, 10);
  document.getElementById('val-bpm').textContent = state.bpm;
});
document.getElementById('slider-chaos').addEventListener('input', (e) => {
  state.chaosBase = parseInt(e.target.value, 10) / 100;
  document.getElementById('val-chaos').textContent = state.chaosBase.toFixed(2);
});
document.getElementById('slider-sim').addEventListener('input', (e) => {
  state.simBase = parseInt(e.target.value, 10) / 100;
  document.getElementById('val-sim').textContent = state.simBase.toFixed(2);
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    handleShock();
  } else if (e.key === '1') {
    setMode('telemetry');
  } else if (e.key === '2') {
    setMode('physarum');
  } else if (e.key === '3') {
    setMode('editorial');
  }
});

// --- Boot ---
resize();
pushLog('SYSTEM_BOOT', { engines: 3, theme: state.theme });
requestAnimationFrame(animate);