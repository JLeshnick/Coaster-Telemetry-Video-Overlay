# Coaster HUD Studio: Full Application Audit & Action Plan

Audit date: August 21, 2026  
Status: In Progress 🚀

---

## Executive Summary

Coaster HUD Studio is substantially better engineered than its "vibe coded" origin
suggests. It has strict TypeScript, a worker-based telemetry pipeline, modular Zustand
stores, lazy-loaded heavy features, a shared canvas HUD renderer, a useful desktop
workflow, and a small passing unit-test suite.

It is not yet release-reliable. The largest risks are correctness and data integrity,
not visual polish:

1. Starting or loading a project can retain telemetry or video from the previous
   project, allowing the wrong data to be previewed or exported.
2. CSV parsing silently converts malformed or missing sensor values to zero and hides
   required-file parse failures.
3. Browser MP4 trim uses the wrong FFmpeg audio offset and can produce badly
   misaligned audio.
4. Browser export retains the source video, every rendered JPEG, encoder state, and
   final output in memory at once. Long HD/4K exports can crash the tab.
5. Sensor fusion contains coordinate-frame and initialization issues that can corrupt
   derived speed and track position under some phone orientations and ride starts.
6. Persisted telemetry has no schema, timeline-rate, or pipeline version, so old or
   malformed caches can be loaded as current data.
7. Mobile/narrow-screen use, keyboard operation, and several accessibility basics are
   incomplete.
8. Documentation and the completed implementation plan have drifted from the source.

The recommended strategy is not a ground-up rewrite. Preserve the current React,
TypeScript, Zustand, worker, and canvas-renderer foundations; repair the project/data
boundaries first, then export, physics, tests, responsiveness, and maintainability.

---

## Master Implementation Roadmap & Checklist

Work is organized into sequential phases grouped by technical coupling and effort level (Low, Medium, High). Each phase contains granular sub-tasks that can be tracked and checked off incrementally.

### 📦 Phase A: Stabilize Project & Input Boundaries (Effort: Medium) — *COMPLETED ✅*
> **Goal:** Eliminate cross-project leakage, validate all input data strictly, version persisted schemas, and guard async tasks against race conditions.

- [x] **A1. Canonical Session Reset & Staging** `[Effort: Medium]`
  - [x] Implement centralized `resetProjectSession()` that clears project-scoped stores (`useProjectStore`, `useTelemetryStore`, `usePlaybackStore`, `useHUDStore`) and revokes transient blob/object URLs.
  - [x] Update `StartScreen.tsx`, `Header.tsx`, and project loader to invoke `resetProjectSession()`.
  - [x] Implement transactional project loading (stage rehydrated data in a validated temporary object and only commit to live stores when all required assets pass validation).
  - [x] Prevent stale `isReady` state from permitting invalid navigation.
- [x] **A2. Versioned Project DTO & Schema Validation** `[Effort: Low-Medium]`
  - [x] Define explicit `ProjectDTO` with `schemaVersion`, `pipelineVersion`, `timelineHz`, unit metadata, and timestamp.
  - [x] Add runtime validation on project import and IndexedDB loads (e.g. validating structure before applying).
  - [x] Invalidate / trigger reprocessing for outdated or corrupt telemetry caches.
  - [x] Clean up `project-saver.ts`, `project-loader.ts`, `db.ts`, `UploadPanel.tsx`, and `ProjectModal.tsx` to use versioned contracts.
- [x] **A3. Worker Cancellation & Stale-Result Guards** `[Effort: Low-Medium]`
  - [x] Add monotonic session/load token (`sessionToken` / `loadId`) to pipeline worker and async project loading.
  - [x] Add cancellation / abort mechanisms so in-flight parsing/fusion results from a previous project are discarded if a new project/session was started.
  - [x] Guard video metadata probes and asynchronous decoders with load tokens.
- [x] **A4. Strict CSV Parsing & Error Reporting** `[Effort: Medium]`
  - [x] Stop converting blank/malformed cells to `0` via `parseFloat(...) || 0`; preserve invalidity as `null`/`NaN`.
  - [x] Validate required columns and finite values per sensor type (`validateSensorCSV`).
  - [x] Fail and report errors explicitly when required files (accelerometer, location) are empty, missing columns, or unparseable.
  - [x] Collect non-fatal errors in optional sensor files (gyroscope, magnetometer, barometer, etc.) as structured user warnings instead of silently ignoring them.
- [x] **A5. GPS Timestamp-Unit & Epoch Alignment** `[Effort: Low-Medium]`
  - [x] Implement explicit unit detection for timestamp columns (seconds vs milliseconds vs microseconds vs nanoseconds via `detectTimestampUnit` and `normalizeTimestampToSeconds`).
  - [x] Robustly estimate sensor epoch alignment (`absoluteSeconds - seconds_elapsed`) using median calculation across valid rows rather than relying solely on the first row.
  - [x] Validate epoch disagreement tolerance across sensor files and warn/reject inconsistent merges.
- [x] **A6. Phase A Test Suite (Tier 1 Tests)** `[Effort: Medium]`
  - [x] Unit tests for `resetProjectSession()` ensuring complete store isolation and cleanup (`session.test.ts`).
  - [x] Tests for failed/partial project loads ensuring clean rollback to Upload state (`project-loader.test.ts`).
  - [x] Tests for CSV parser: malformed cells, missing headers, empty files, optional sensor warnings (`csv-parser.test.ts`).
  - [x] Tests for timestamp unit detection and epoch alignment calculation (`csv-parser.test.ts`).
  - [x] Tests for versioned project schema serialization, migration, and cache invalidation (`project-schema.test.ts`).

---

### 🧮 Phase B: Telemetry & Sensor-Fusion Correctness (Effort: High) — *NEXT BATCH*
> **Goal:** Ensure mathematical, physical, and geometric correctness of derived telemetry across all phone orientations and ride conditions.

- [ ] **B1. Timeline Interpolation Boundaries & Signed Angles** `[Effort: Medium]`
  - [ ] Do not hold first/last sensor values indefinitely outside coverage; return unavailable/null outside source range or large sensor gaps.
  - [ ] Keep headings in `[0, 360)` domain and roll/pitch in signed `[-180, 180)` domain.
  - [ ] Preserve negative elapsed time / establish a single normalized epoch starting from 0 relative to true start.
  - [ ] Update widgets to handle unavailable/null telemetry gracefully.
- [ ] **B2. Coordinate-Frame & Bias Consistency in Sensor Fusion** `[Effort: High]`
  - [ ] Rotate raw acceleration into the world coordinate frame before subtracting world-frame bias, or maintain all bias strictly in body coordinates.
  - [ ] Add synthetic orientation tests (static at identity, roll 90°, pitch 45°, dynamic rotations) to prove orientation invariance.
- [ ] **B3. Sensor-Fusion Initialization & Physical Energy Bounds** `[Effort: High]`
  - [ ] Initialize velocity reliably from valid GPS velocity vector (speed + bearing/direction) rather than assuming 0 when GPS starts at speed.
  - [ ] Fix energy ceiling heuristic: derive launch energy around reference peak and apply consistent 3D/horizontal energy bounds.
  - [ ] Standardize all spatial coordinates in one internal unit (meters for X, Y, Z).
  - [ ] Replace brittle GPS outlier rejection with local-window / predecessor-successor filter.
- [ ] **B4. Phase B Test Suite** `[Effort: Medium]`
  - [ ] Unit tests for interpolation coverage boundaries and gap handling.
  - [ ] Unit tests for signed angle and heading wrap-around.
  - [ ] Physics unit tests for sensor fusion under synthetic stationary and dynamic ride profiles.
  - [ ] Unit tests for coordinate-frame transformations and energy conservation bounds.

---

### 🎥 Phase C: Video Export Reliability & Audio Alignment (Effort: High)
> **Goal:** Fix audio trim sync, eliminate memory crashes on long exports, and provide robust cancellation.

- [ ] **C1. Audio Trim Alignment & Subpath URLs (Quick Wins)** `[Effort: Low]`
  - [ ] Fix MP4 trim audio offset in FFmpeg command: seek source input with `-ss <trimStart>`, normalize timestamps, constrain clip duration with `-shortest`.
  - [ ] Fix FFmpeg asset URLs to resolve via `import.meta.env.BASE_URL` rather than absolute root `/ffmpeg/...`.
- [ ] **C2. Export Settings & Geometry Parity** `[Effort: Medium]`
  - [ ] Unify preview, interaction, and export geometries with a shared `usesConfiguredCanvas()` helper and output-geometry model.
  - [ ] Separate format-specific settings (MP4 vs WebM) and validate settings at export initialization.
  - [ ] Ensure WebM export accurately handles source audio and matches UI quality/bitrate claims.
- [ ] **C3. Bounded-Memory Incremental Video Encoding** `[Effort: High]`
  - [ ] Replace unbounded all-frames-in-memory JPEG array buffering with streaming / bounded chunk processing.
  - [ ] Integrate WebCodecs encoder/muxer where supported for hardware-accelerated, zero-copy encoding.
  - [ ] Provide bounded ffmpeg.wasm segment encoding fallback.
  - [ ] Always cleanup temporary files and WASM FS memory in `finally` blocks.
- [ ] **C4. Export Seeking, Error Handling & Cancellation** `[Effort: Medium]`
  - [ ] Add timeout, media-error, and abort handling to `seekVideo()`.
  - [ ] Ensure cancellation immediately halts rendering and FFmpeg processing, and cleanly disposes resources.
  - [ ] Snapshot an immutable render model at export initiation to prevent mid-export setting mutations.
- [ ] **C5. Phase C Test Suite** `[Effort: Medium]`
  - [ ] Test audio/video alignment on trimmed fixtures.
  - [ ] Test geometry parity across docked, freeform, grid, split-screen, landscape, and portrait modes.
  - [ ] Test export cancellation and retry without memory leaks.

---

### ⚡ Phase D: Rendering Consolidation & Performance (Effort: Medium)
> **Goal:** Single unified canvas HUD renderer, zero idle CPU overhead, and optimized data processing.

- [ ] **D1. Canvas Renderer Unification** `[Effort: Medium]`
  - [ ] Verify visual parity between canvas preview and exported output across all widgets.
  - [ ] Set Canvas HUD renderer as the default renderer and deprecate/remove duplicate React DOM HUD overlay renderer.
  - [ ] Ensure `hud-render.ts` is completely pure, taking an immutable frame render model.
- [ ] **D2. Telemetry Processing & Smoothing Optimization** `[Effort: Medium]`
  - [ ] Calculate smoothed timeline lazily on-demand rather than duplicating full arrays unconditionally.
  - [ ] Fix smoothing window sample count to dynamically derive from `TIMELINE_HZ` (10 Hz).
  - [ ] Precompute dataset summary statistics (min/max/averages) inside the worker pipeline.
- [ ] **D3. Elimination of Idle Loops & Full-Array Scans** `[Effort: Medium]`
  - [ ] Stop RAF loops in `TrackMap3D.tsx` and charts when video playback is paused.
  - [ ] Use binary search / monotonic cursors for time-to-sample lookups instead of scanning entire point arrays.
  - [ ] Narrow Zustand store selectors across UI components to prevent unnecessary re-renders.
  - [ ] Use LTTB (Largest-Triangle-Three-Buckets) or min/max bucketing for chart downsampling.

---

### 📱 Phase E: UI, Accessibility & Responsive Experience (Effort: Medium)
> **Goal:** Fully responsive layout for mobile/tablet, keyboard accessibility, and consistent workflow UX.

- [ ] **E1. Responsive Layout & Mobile Support** `[Effort: Medium]`
  - [ ] Replace fixed 340-640px desktop sidebar with responsive drawer / tabs below video on narrow viewports (<1024px).
  - [ ] Refactor dense header into responsive navigation with overflow menu for secondary actions.
  - [ ] Test and optimize layouts for 320px, 375px, 768px, 1024px, and desktop widths.
- [ ] **E2. Workflow Gating & Navigation** `[Effort: Low-Medium]`
  - [ ] Centralize prerequisite enforcement in navigation actions (prevent skipping to Design or Export without loaded video & telemetry).
  - [ ] Repair Sync tab confirmation workflow and live overlay preview.
- [ ] **E3. Accessibility & Keyboard Navigation** `[Effort: Medium]`
  - [ ] Remove `user-scalable=no` and `maximum-scale=1.0` from `index.html` to restore browser zoom.
  - [ ] Scope keyboard shortcuts to player workspace only; avoid capturing space/arrows when editing inputs, sliders, or menus.
  - [ ] Enable `eslint-plugin-jsx-a11y` recommended rules and resolve violations.
  - [ ] Make upload drop zones, project cards, and widget reordering accessible via keyboard semantics.
  - [ ] Make export progress modal a focus-trapped accessible dialog.
  - [ ] Honor `prefers-reduced-motion` in animations.
- [ ] **E4. Unit Formatting & Consistency** `[Effort: Low-Medium]`
  - [ ] Create a single unified unit conversion utility (metric/imperial) applied consistently across charts, HUD widgets, status bar, and export.

---

### 🧹 Phase F: Security, Architecture & Release Polish (Effort: Low-Medium)
> **Goal:** Production hygiene, clean dependencies, self-hosted assets, and accurate documentation.

- [ ] **F1. Target Clarification & Dead Code Removal** `[Effort: Low-Medium]`
  - [ ] Clarify web vs Electron desktop target: clean up orphaned Electron branches or cleanly isolate desktop adapters.
  - [ ] Remove dead state, obsolete settings, and unreferenced components.
- [ ] **F2. Dependencies & Security** `[Effort: Low]`
  - [ ] Refresh lockfile, resolve `npm audit` findings (nanoid, postcss).
  - [ ] Standardize CI and deployment to use consistent Node LTS version and `npm ci`.
- [ ] **F3. Privacy, Assets & Documentation** `[Effort: Low-Medium]`
  - [ ] Self-host required font subsets instead of remote Google Fonts requests.
  - [ ] Add explicit UI notice and "Clear all local data" button for IndexedDB project storage.
  - [ ] Update `README.md` and agent context files to reflect actual codebase architecture.

---

## Validation Snapshot

| Check | Baseline Result | Current Status |
|---|---|---|
| `npm run typecheck` | Passed | ✅ Passed (0 errors) |
| `npm run lint` | 6 warnings | ✅ Passed (0 errors, 0 warnings) |
| `npm test` | 6 files, 25 tests passed | ✅ Passed (9 files, 37 tests passed) |
| `npm run build` | Passed | ✅ Passed (Production build in 11.6s) |
| `npm audit --omit=dev` | 2 high-severity findings | ⏳ Scheduled for Phase F |
