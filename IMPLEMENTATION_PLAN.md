# Coaster HUD Studio — Improvement Implementation Plan

Phased plan from the full app evaluation (July 2026). Each phase is independently
shippable. Check items off as they land. Full rationale lives in each phase's
intro; see `.claude/context/` for how the app works.

**Status legend:** `[x]` done · `[ ]` todo

---

## Phase 1 — Correctness quick wins ✅ COMPLETE

Branch: `improve/phase1-correctness-fixes` (commit `7d7a4d4`, pushed to origin).

- [x] **Export sync-offset bug** — `ExportPanel.tsx` hardcoded `syncOffset: 0` into
  `useVideoExport`, so exported overlays were misaligned by exactly the tuned
  offset. Now subscribes to `usePlaybackStore(s => s.syncOffset)`.
- [x] **Blob URL leak** — `useVideoExport.ts` now revokes the prior object URL
  before each export and on unmount (`downloadUrlRef` + cleanup `useEffect`).
- [x] **`framer-motion` → `motion/react`** — 6 overlay widgets imported a package
  present only transitively; switched to the declared `motion` entry point.
- [x] **Dead keyboard-help button** — added `KeyboardHelpDialog.tsx` (Radix dialog:
  focus trap, Esc, `role=dialog`) that reads `showKeyboardHelp`; mounted in `Header`.
- [x] **Stale alignment on new upload** — `UploadPanel.handleProcess` resets
  `syncOffset`/`trim` so a fresh video no longer inherits prior project values.

**Verify:** `npm run lint` clean; `vite build` succeeds. Manual: set a non-zero
sync offset, export, confirm burned-in overlay matches the live preview.

---

## Phase 2 — Video export rewrite

Replace real-time `play()` + RAF + `MediaRecorder` capture with deterministic
offscreen frame-stepping, and delete the ~760-line duplicate canvas widget code.
Land 2a first (safe refactor), then 2b, then 2c.

### 2a. Shared widget renderer (kills duplication)
- [x] Extract a single canvas renderer `src/lib/hud-render.ts` — signature roughly
  `(ctx, frame, widgets, layout, dims)` — as the one source of truth for widget
  drawing. Move the per-type sizing table (`useVideoExport.ts:451-482`) here.
- [x] Fix `drawPlotOverlay` hardcoding `['speed','gForce','altitude']`
  (`useVideoExport.ts:576`) — read the widget's configured `plotMetrics`.
- [x] Have the exporter call `hud-render.ts`; optionally add a live canvas preview
  that uses the same module so preview and export can't drift.

### 2b. Deterministic frame stepping
- [x] Replace the play+RAF loop: for each output frame `n`, set
  `video.currentTime = trimStart + n/fps`, await `seeked` (or
  `requestVideoFrameCallback`), draw video + HUD, feed the encoder.
- [x] Makes export speed independent of ride length, frame-accurate, and immune to
  tab backgrounding. Honors the real target FPS.
- [x] Exact `n/total` progress bar + clean cancellation (no orphaned recorder).

### 2c. Audio + MP4/H.264 via ffmpeg.wasm
- [x] Add the original video's audio track for the trimmed range (exports are
  currently silent).
- [x] Add `@ffmpeg/ffmpeg` + `@ffmpeg/util`; encode frames + audio to MP4/H.264
  (source footage is `.MOV`; MP4 plays in QuickTime/Safari/iOS/editors). Keep
  WebM/`MediaRecorder` as a fast path.
- [x] Quality selector (resolution + bitrate/CRF) in `ExportPanel` (currently a
  hardcoded 12 Mbps at `useVideoExport.ts`).
- [x] Feature-detect and message unsupported browsers; stream writes instead of
  accumulating `chunks[]` in memory (OOMs on long rides).

**Files:** new `src/lib/hud-render.ts`, rewritten `src/hooks/useVideoExport.ts`,
`src/components/config/ExportPanel.tsx`.

**Verify:** export at 30/60 fps — wall-clock far below real-time; MP4 opens in
QuickTime; audio in sync; plot overlay shows user-selected metrics; a preview
frame is pixel-identical to the exported frame at the same timestamp.

---

## Phase 3 — Performance & architecture

- [x] **Pipeline → Web Worker** — `runPipeline` (`data-pipeline.ts`) runs on the main
  thread and freezes the UI on large rides (`fuseSensors` + `buildTimeline` iterate
  100k+ rows). Wrap in `new Worker(new URL('./pipeline.worker.ts', import.meta.url),
  {type:'module'})`; post `File`s in, `ProcessedTelemetry` out, forward `onProgress`.
- [x] **Code-split the ~5.9 MB single bundle** — `React.lazy` the Plotly
  `TrackMap3D` (behind a collapsible panel) and the export hook/ffmpeg (behind a
  tab); add `build.rollupOptions.manualChunks` (plotly/recharts/vendor) and
  `chunkSizeWarningLimit` in `vite.config.ts`.
- [x] **Drop the 97 MB `plotly.js` peer** — only `react-plotly.js/factory` +
  `plotly.js-dist-min` are used (`TrackMap3D.tsx`). Instantiate Plotly directly
  against the dist build and remove `react-plotly.js`.
- [x] **HUD render loop** — `HUDLayer.tsx` forces a full 60 fps React re-render even
  when paused and runs `document.querySelector('video')` every frame. Gate the tick
  on `isPlaying`/seeking; pass `videoRef` in instead of DOM-querying. Adopt or delete
  the unused `src/hooks/useAnimationFrame.ts`.
- [x] **Fusion micro-perf** — dedupe the 3× baro sort in `sensor-fusion.ts`; replace
  `Math.max(...allTimes)` spread in `interpolation.ts:101` with a reduce loop.

**Verify:** process a >20 min ride — UI stays responsive; main JS chunk materially
smaller; 3D track still renders after the Plotly refactor.

---

## Phase 4 — Code health & safety net

- [x] **TS strict mode** — `tsconfig.json` has no strict flags. Enable `"strict": true`
  (start with `strictNullChecks` + `noImplicitAny`). Introduce a typed `RawRow`
  accessor to replace the `as number ?? 0` cast pattern in `metrics.ts` /
  `sensor-fusion.ts`.
- [x] **ESLint + Prettier** — none today; `lint` is just `tsc --noEmit`. Add `eslint`,
  `@typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`; real
  `lint` script.
- [x] **Unit tests (Vitest)** — cover pure/heuristic code first: `quaternion.ts`,
  `csv-parser.ts` (nanosecond per-row detection, dedup), `metrics.ts`, and
  characterization tests around `fuseSensors` **before** decomposing it.
- [x] **Decompose `fuseSensors`** (336-line function, `sensor-fusion.ts:253`) into
  named stages; lift magic constants into a named config object. Do after tests exist.
- [x] **Consolidate duplication** — one shared binary-search interpolator (`interp` +
  `altAtTime` + `interpBaroVz`); one lat/lon projection; one MPH constant.
- [x] **Reconcile stale docs** — `CLAUDE.md` documents a Plotly `buffer` /
  `vite-plugin-node-polyfills` setup that is NOT in the real `vite.config.ts` and
  would reintroduce the blank-screen bug if followed. `.claude/context/*` updated in
  this pass; keep them current.
- [x] **Housekeeping** — remove `shadcn` CLI from `dependencies` (unused); move
  `vite`/`@vitejs/plugin-react`/`@types/papaparse` to `devDependencies`; add explicit
  `@types/react`/`@types/react-dom`; delete vestigial AI-Studio `.env.example` +
  `metadata.json`; add favicon/meta description/theme-color to `index.html`; stop
  committing `dist/` (git-ignored yet checked in).

**Verify:** `npm test` green; `tsc` clean under strict; fusion characterization tests
byte-match a sample ride's `timeline` before/after decomposition.

---

## Phase 5 — UI/UX polish (opportunistic)

- [x] **Accessibility** — add `aria-label` to icon-only buttons (`PlaybackControls`);
  replace the hand-rolled `fixed inset-0` modals (3D track modal in `AppShell`,
  `ProjectModal`) with the Radix `ui/dialog` (focus trap + Esc + `role=dialog`); give
  the click-to-seek div in `PointSyncTool` a keyboard handler; swap `window.confirm`/
  `alert` (`Header`, `ProjectModal`) for themed dialogs.
- [x] **Theming consistency** — `WizardSidebar.tsx` hardcodes `purple-*`; route through
  `var(--t-*)`. Audit other hardcoded Tailwind colors.
- [x] **Global error boundary** — a throw in a RAF loop or export blanks the app; add a
  boundary at `AppShell`.
- [x] **Component decomposition** — split `HUDConfigPanel.tsx` (349 lines) into
  `WidgetRow` / `CanvasConfig` / `PresetBar`; extract drag/resize math out of
  `HUDLayer.tsx` into a hook.
- [x] **State dedup** — `duration` lives in both `usePlaybackStore` and
  `useTelemetryStore`; trim mode is toggled from two places (`PlaybackControls` vs
  `SyncPanel`) with divergent side effects. Pick one source of truth each.

---
## Deployment (optional — decide later)

- [ ] Static deploy (`dist/`) to GitHub Pages / Vercel / Netlify + CI
  (`npm ci && npm run lint && npm run build`).
- [ ] Responsive layout (fixed `w-[400px]`/`w-[420px]` panels are desktop-only) and
  PWA/offline — only if hosting for others.

---

## Phase 6 — Widget Sizing, Export Glassmorphism, & Themes 

Improve telemetry plot resizing logic, layout spacing, export visual fidelity, and customization options.

- [x] **Fix Plot & Widget natural sizing wrapper** — Replace the hardcoded `100x100` fallback in the wrapper div of `HUDLayer.tsx` with the widget's actual layout-dependent default size (e.g. 600x100 for plot, 104x104 for gauge, etc.) so that the resize handle sits precisely on the corner.
- [x] **Smooth widget resizing & aspect lock** — Update aspect ratio tracking in `useWidgetInteraction.ts` so aspect ratio constraints are initialized correctly on pointerdown, preventing wild aspect distortion and jumpiness.
- [x] **Exact export glassmorphism** — Upgrade `drawCard` in `src/lib/hud-render.ts` to draw a blurred/saturated sub-rectangle of the video background beneath the card before overlaying the glass gradient, mimicking `backdrop-filter: blur()`.
- [x] **Pass background reference** — Update the frame-export and real-time canvas export loops to feed the background frame/video source into the renderer's `drawHUD` call.
- [x] **New Aesthetic Themes** — Add `synthwave`, `dracula`, `forest`, and `midnight` theme color variables to `src/index.css` and register them in the settings panel theme picker.

---

## Phase 7 — Standalone Packaging & Release Automation

Construct a zero-terminal standalone production pipeline for macOS and Windows.

- [x] **CI release builder** — Create `.github/workflows/release.yml` using `electron-builder` to compile macOS dmg/zip and Windows exe files.
- [x] **Tag-triggered releases** — Automatically push built binaries as assets to GitHub Releases upon git tag push.
- [x] **Verify updates** — Confirm that the `autoUpdater` in `main-electron.cjs` is ready to query github releases for the new build versions.

---

## Phase 8 — UI/Flow revamp & HUD renderer unification

Full write-up: [UI_FLOW_REVAMP.md](UI_FLOW_REVAMP.md). Nine sub-phases, all implemented &
compile-verified (see that doc for how it was verified given the blocked `npm install`).

- [x] **Navigation** — shared `StepNav` (Back + Next/Export), `lib/workflow.ts` single step source, persisted `syncConfirmed`, per-step checkmarks, dead `rightPanelTab` removed.
- [x] **Project load dedupe** — `lib/project-loader.ts` used by Header + ProjectModal; smart landing step.
- [x] **Theming** — `--t-on-primary`/`--t-success` in all 11 themes; `primary` button variant; hardcoded colors routed through vars.
- [x] **Editor UX + undo** — full-snapshot undo (updateWidget coalesced + layout/canvas), selection, drag-reorder, z-order; undo test.
- [x] **Shared geometry** — `lib/hud-geometry.ts` + `lib/format-timestamp.ts`; `drawHUD` rewired (byte-identical); geometry snapshot test.
- [x] **Canvas live renderer** — `HUDCanvasLayer` via `drawHUD` behind `previewRenderer` flag (default `react`) + Appearance toggle.
- [x] **Canvas interaction** — `HUDInteractionLayer` reusing `useWidgetInteraction` + `computeAllBoxes`.
- [x] **Sync live-preview** — `drawSyncOverlay`, sync step shows live telemetry on the video, "Confirm Alignment" → `syncConfirmed`.
- [x] **Bundle** — `TelemetryTimeline` lazy-loaded out of first paint.

### Still to do (next session)
- [ ] Restore toolchain: `npm login` → `npm install` → `npm run typecheck && lint && test` (2 new tests should pass).
- [ ] **Visual A/B soak** of the canvas renderer vs export across all widget types × layout modes.
- [ ] After soak passes: flip `previewRenderer` default to `canvas`, then (separate revertible commit) **delete the legacy React overlays** (`HUDLayer.tsx` + 14 `overlay/*.tsx` widgets) — permanently removes the dual-renderer drift risk.
- [ ] Bundle measurement with `rollup-plugin-visualizer` on a real `vite build`.
- [ ] Add real `build/icon.png` (electron-builder currently warns + falls back to default).
- [ ] Multi-select widgets (deferred).
