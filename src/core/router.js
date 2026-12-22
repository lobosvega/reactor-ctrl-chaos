/**
 * src/core/router.js
 * SIGNAL ROUTER — Decouples WHERE data comes from (Mock FERMATA, Live Mic,
 * or a future FastAPI WebSocket) from the visual engines that consume it.
 */

import { state, TRACK_TITLES } from './state.js';

/**
 * Advances the beat clock and updates FFT bands (sub, mid, high)
 * plus derived recommender metrics (entropy, similarity, dampening).
 * @param {number} dt - Delta time in seconds since the last frame
 * @param {Function} onBeat - Optional callback fired on each new beat
 */
export function updateSignal(dt, onBeat) {
  // Convert BPM to beats-per-second (e.g. 120 BPM = 2 beats/sec)
  const beatsPerSec = state.bpm / 60;
  const prevBeat = Math.floor(state.beatPhase);
  state.beatPhase += dt * beatsPerSec;
  const currBeat = Math.floor(state.beatPhase);

  // Detect when we cross into a new beat
  if (currBeat > prevBeat) {
    state.beatCount = (currBeat % 4) + 1;
    if (state.beatCount === 1) state.barCount++;
    state.transient = Math.min(1, state.transient + 0.75);

    if (typeof onBeat === 'function') {
      onBeat(state.beatCount, state.barCount);
    }
  }

  // Pull real FFT energy if Microphone is active, otherwise simulate it
  if (state.micActive && state.analyser && state.freqData) {
    state.analyser.getByteFrequencyData(state.freqData);

    // Helper: average a slice of frequency bins and normalize to 0..1
    const avg = (startBin, endBin) => {
      let sum = 0;
      for (let i = startBin; i < endBin; i++) sum += state.freqData[i];
      return sum / Math.max(1, endBin - startBin) / 255;
    };

    state.sub = avg(0, 8);     // Low-end sub bass
    state.mid = avg(8, 32);    // Midrange body
    state.high = avg(32, 96);  // High-frequency shimmer
  } else {
    // Exponential pulse synced to the current beat fraction
    const pulse = Math.pow(1 - (state.beatPhase % 1), 2.5);
    state.sub = Math.min(1, 0.22 + pulse * 0.72 + Math.sin(state.time * 1.4) * 0.08);
    state.mid = Math.min(1, 0.25 + 0.32 * (0.5 + 0.5 * Math.sin(state.time * 2.8)) + state.transient * 0.2);
    state.high = Math.min(1, 0.28 + 0.35 * (0.5 + 0.5 * Math.cos(state.time * 5.2)) + state.chaosBase * 0.22);
  }

  // Smooth exponential decay for one-shot impulses
  state.transient = Math.max(0, state.transient - dt * 2.6);
  state.shock = Math.max(0, state.shock - dt * 1.35);

  // Combine user slider baselines with temporary shock spikes
  state.entropy = Math.min(1, state.chaosBase + state.shock * 0.55);
  state.similarity = Math.max(0, state.simBase - state.shock * 0.45);

  // log1p curve mirrors FERMATA's replay-dampening math
  state.dampening = Math.log1p(state.sub * 1.2 + state.entropy * 0.8);
}

/**
 * Triggers a dramatic Outlier / Shock impulse and advances the mock track.
 * @param {Function} onShock - Optional callback so the active engine can react
 */
export function triggerShock(onShock) {
  state.shock = 1.0;
  state.transient = 1.0;
  state.sub = 1.0;
  state.trackIndex = (state.trackIndex + 1) % TRACK_TITLES.length;

  if (typeof onShock === 'function') {
    onShock(TRACK_TITLES[state.trackIndex]);
  }
}

/**
 * Toggles the browser Web Audio API Microphone input.
 * @param {Function} onStatus - Callback(isActive, message) for updating UI badges
 */
export async function toggleMic(onStatus) {
  if (state.micActive) {
    state.micActive = false;
    if (state.audioCtx) {
      state.audioCtx.close().catch(() => {});
      state.audioCtx = null;
    }
    if (typeof onStatus === 'function') onStatus(false, 'SIM_ACTIVE');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = state.audioCtx.createMediaStreamSource(stream);
    state.analyser = state.audioCtx.createAnalyser();
    state.analyser.fftSize = 256; // 128 frequency bins
    src.connect(state.analyser);
    state.freqData = new Uint8Array(state.analyser.frequencyBinCount);
    state.micActive = true;
    if (typeof onStatus === 'function') onStatus(true, 'MIC_LIVE');
  } catch (err) {
    if (typeof onStatus === 'function') onStatus(false, `MIC_ERROR: ${err.message}`);
  }
}