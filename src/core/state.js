/**
 * src/core/state.js
 * SINGLE SOURCE OF TRUTH — Every visual engine reads from this object.
 * No engine should invent its own BPM, theme, or FFT numbers.
 */

// Rotating mock track identifiers (mirrors FERMATA recommender metadata)
export const TRACK_TITLES = [
  'VOID_INDEX_09',
  'FERMATA_DRIFT_04',
  'ACID_MYCELIUM_12',
  'SUB_BASS_RUPTURE',
  'KINETIC_FOLD_07',
];

// Global reactive state object
export const state = {
  // --- Active View & Viewport ---
  mode: 'telemetry',         // 'telemetry' | 'physarum' | 'editorial'
  theme: 'dark',             // 'dark' (Obsidian) | 'light' (Archival Bone)
  running: true,             // Pause / resume animation loop
  drawerOpen: true,          // Control drawer visibility
  w: window.innerWidth,      // Canvas CSS width (px)
  h: window.innerHeight,     // Canvas CSS height (px)

  // --- Timing & Performance ---
  time: 0,
  lastTime: performance.now(),
  frameCount: 0,
  fpsTimer: 0,
  fps: 60,

  // --- Musical & Recommender Parameters (User Sliders) ---
  bpm: 124,                  // Tempo (70–160)
  chaosBase: 0.38,           // Base Entropy slider (0.0–1.0)
  simBase: 0.82,             // Base Similarity Lock slider (0.0–1.0)

  // --- Derived Reactive Values (Updated every frame by router.js) ---
  entropy: 0.38,             // Effective chaos = chaosBase + shock spike
  similarity: 0.82,          // Effective cohesion = simBase - shock dip
  dampening: 0.412,          // log1p curve simulating FERMATA replay dampening
  beatPhase: 0,              // Continuous beat counter
  beatCount: 1,              // Beat within bar (1–4)
  barCount: 1,               // Total bars elapsed
  trackIndex: 0,             // Index into TRACK_TITLES

  // --- Normalized FFT Audio Bands (0.0–1.0) ---
  sub: 0.45,                 // Bass / kick energy
  mid: 0.30,                 // Vocals / snare / body
  high: 0.60,                // Hi-hats / air / transients
  transient: 0.0,            // Sharp beat-hit impulse that decays quickly
  shock: 0.0,                // One-shot Outlier / Spacebar shockwave (0.0–1.0)

  // --- Live Microphone Routing ---
  micActive: false,
  audioCtx: null,
  analyser: null,
  freqData: null,

  // --- Event Console Counter ---
  logCount: 0,
};

/**
 * Returns the active color palette in both Hex (for Canvas 2D strokes)
 * and RGB array form (for fast ImageData pixel loops).
 */
export function getPalette() {
  if (state.theme === 'dark') {
    return {
      bg: '#0A0A0B',
      bgRgb: [10, 10, 11],
      fg: '#F4F3EF',
      fgSoft: 'rgba(244, 243, 239, 0.55)',
      fgDim: 'rgba(244, 243, 239, 0.14)',
      primary: '#C8FF00',
      primaryRgb: [200, 255, 0],
      accent: '#9D4EDD',
      accentRgb: [157, 78, 221],
    };
  }
  return {
    bg: '#F4F3EF',
    bgRgb: [244, 243, 239],
    fg: '#0A0A0B',
    fgSoft: 'rgba(10, 10, 11, 0.58)',
    fgDim: 'rgba(10, 10, 11, 0.14)',
    primary: '#7AA800',
    primaryRgb: [122, 168, 0],
    accent: '#7B2CBF',
    accentRgb: [123, 44, 191],
  };
}