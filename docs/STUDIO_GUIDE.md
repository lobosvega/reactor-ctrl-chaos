# REACTOR // CTRL-CHAOS — Batch Plan & Technical Glossary

This guide breaks the project into **organic, portfolio-ready Git batches** and maps your creative descriptions ("blotchy Rorschach", "dancing lava lamp", "electric bleed") to their exact **computer graphics & creative coding terminology**.

---

## 1. Recommended Git Commit Batches

Instead of one giant commit, break the repo into milestones that show your engineering progression:

### Batch 1 — Core Signal Router & Brutalist Shell (Current Checkpoint)
- **Files:** `reactor-ctrl-chaos.html`
- **What it proves:** Clean single-file architecture, Web Audio API (`AnalyserNode` FFT bands), decoupled state management, themeable CSS tokens (`Obsidian Dark` / `Archival Bone Light`), and PNG export.
- **Suggested commit message:**
  ```bash
  git commit -m "feat: add signal router, HUD shell, and electric inkblots metaball engine"
  ```

### Batch 2 — Engine 03 Refinement (Electric Inkblots / Bilateral Metaballs)
- Lock in current state or tweak `threshold` / `capillary bleed` bands.
- **Future upgrade ideas:** Migrate the pixel loop to a **GLSL Fragment Shader** (`WebGL`) so it runs at full 4K 60fps with zero CPU overhead.

### Batch 3 — Engine 02 Refactor (Physarum Glitch Proportions)
- Adjust **canvas padding / aspect containment** (Specimen Plate framing) vs. **high-res `SIM_SCALE`** for delicate mycelial lace veins.
- **Suggested commit message:**
  ```bash
  git commit -m "refactor(physarum): refine specimen plate proportions and trail diffusion"
  ```

### Batch 4 — Engine 01 Refactor (Telemetry Deck)
- Add **parametric grid distortion**, **audio-reactive typography kerning**, and a **real WebSocket listener hook** ready to connect to your Python/FastAPI `fermata-recommender-architecture` backend.
- **Suggested commit message:**
  ```bash
  git commit -m "feat(telemetry): add WebSocket stream hook and kinetic FFT ribbons"
  ```

---

## 2. Creative-to-Technical Glossary (How to Ask for It Properly)

Next time you want to tweak or rebuild these effects in Canvas, WebGL/GLSL, or TouchDesigner, use these exact terms:

### What you said → The proper technical term

| Your Description | Proper Technical Term | What It Actually Does |
| :--- | :--- | :--- |
| **"Mirrored Rorschach / true reflection"** | **Bilateral Symmetry / Domain Folding** (`abs(uv.x - 0.5)`) | Folds the coordinate space across the center axis so the left and right pixels evaluate the exact same math—zero seams. |
| **"Dancing lava lamp blobs that merge & split"** | **2D Metaballs / Implicit Scalar Field** (`r² / (dx² + dy²)`) | Each blob emits a smooth mathematical "gravity" value. When two blobs get close, their values *add together* and smoothly bridge like liquid wax. |
| **"Not flowers / no petals"** | **Avoid Polar Sine Modulation** | Flowers happen when you distort a circle using `sin(angle * N)`. Metaballs use Cartesian `(x, y)` distance fields instead, creating organic, non-radial shapes. |
| **"Blotchy, splattery edges"** | **Procedural Noise Displacement** (or **Domain Warping**) | Adding high-frequency sine/Perlin/Simplex noise to the scalar field *before* thresholding so the edges tear and look like ink hitting wet paper. |
| **"Electric purple & acid chartreuse bleed around black ink"** | **Multi-Band Iso-Contouring / Smoothstep Ramp** | Instead of a hard black/white cutoff, you slice the scalar field into distinct value bands (e.g., `> 2.25` = ink core, `1.55–2.25` = purple halo, `1.15–1.55` = acid rim). |
| **"Proportion / too big / one giant amoeba"** | **Isosurface Threshold & Radius Distribution** | Raising the threshold shrinks the ink footprint; mixing **primary anchors + medium clusters + micro satellites** prevents everything from fusing into one mass. |
| **"Slime mold veins following trails"** | **Physarum Polycephalum Agent-Based Model (ABM)** | Thousands of autonomous agents sample a **pheromone trail map** using 3 forward sensors (Left, Center, Right), turn toward stronger trails, and deposit pheromone behind them. |
| **"Spacebar shock / toxic wave"** | **Radial Repulsion Force / Impulse Shockwave** | An expanding ring where any agent inside the band overrides its heading vector to point away from the origin. |
| **"Finer, more delicate veins"** | **Higher Simulation Resolution (`SIM_SCALE`) + Shorter Step Size** | Increasing the trail buffer resolution while reducing agent `stepSpeed` and `sensorDist` turns thick strokes into high-res mycelial lace. |

---

## 3. Ready for TouchDesigner Later?
Every concept above maps 1:1 into TouchDesigner nodes:
- **Bilateral Metaballs** → `GLSL TOP` (one fragment shader) or `Metaball SOP`
- **Multi-Band Ink Bleed** → `Lookup TOP` driven by a `Ramp TOP` (Acid Chartreuse → Electric Purple → Obsidian)
- **Physarum Trail Map** → `Feedback TOP` + `Blur TOP` + `Level TOP` (decay)
- **Audio / FERMATA Stream** → `WebSocket DAT` → `JSON DAT` → `CHOP`