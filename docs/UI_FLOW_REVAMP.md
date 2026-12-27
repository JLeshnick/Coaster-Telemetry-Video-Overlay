# UI / Flow Revamp + HUD Renderer Unification (July 2026)

Comprehensive multi-phase pass focused on **UI/UX & workflow**, a **unified sync live-preview**,
and collapsing the **two hand-synced HUD renderers into one** (true WYSIWYG). All nine phases below
are implemented. See the phased design + rationale in
[`../.claude/plans/do-a-full-analysis-fizzy-oasis.md`](../.claude/plans/do-a-full-analysis-fizzy-oasis.md).

> **Status:** code complete and compile-verified. Two items are intentionally **deferred to a
> visual soak** (see "Deferred / follow-ups" at the bottom) and one is blocked by the local
> environment (`npm install`).

---

## How it was verified

`npm install` is currently blocked (expired Artifactory token), so `node_modules` is missing
`vitest`, `@ffmpeg/*`, and `@types/react-dom`. Verification was therefore done by:
- `npx tsc --noEmit` filtered to touched files — **no new type errors** (only the pre-existing
  missing-dependency errors remain).
- Transform-checking every changed module through a running `npx vite` dev server (Vite surfaces
  any import/syntax error on transform) — **all 28 changed files transform cleanly**.
- The Phase 5 geometry extraction was additionally **verified numerically** against the original
  inline math (identical output).

Full `npm test` and a visual export diff require the user to `npm login` + reinstall.

---

## Phase-by-phase

### Phase 1 — Navigation & workflow correctness
- **New** `src/components/layout/StepNav.tsx` — shared Back + Next/Export control used in every
  wizard panel header (previously there were no Back buttons and Export had no in-panel nav).
- **New** `src/lib/workflow.ts` — single ordered source of the wizard steps (`WORKFLOW_STEPS`,
  `prevStep`, `nextStep`). Fixes the sidebar "Media" vs step-id `upload` label drift.
- `src/stores/useUIStore.ts` — removed dead `rightPanelTab`/`setRightPanelTab`; added
  `exportCompleted` (drives the export checkmark) and later `previewRenderer` (Phase 6).
- `src/stores/usePlaybackStore.ts` — added persisted **`syncConfirmed`** so a legitimately-correct
  `0.0s` offset can be marked done. Set by the sync tools + adjust; cleared by "Reset to Zero".
- `src/components/layout/WizardSidebar.tsx` — reads `WORKFLOW_STEPS`; completion checkmarks now for
  all four steps (sync = `syncConfirmed || syncPoint`; design = has a visible widget; export =
  `exportCompleted`).
- `src/components/layout/AppShell.tsx` — panel headers use `StepNav`.

### Phase 2 — De-duplicated project load
- **New** `src/lib/project-loader.ts` — `rehydrateProject(payload, opts)` is the single load path
  (video/duration, telemetry, detected files, localStorage slices, store rehydrate). Preserves the
  `File.path` reconstruction that native export depends on. Lands on the furthest sensible step
  (synced → `design`, else `sync`, or `upload` on file failure).
- `src/components/config/ProjectModal.tsx` + `src/components/layout/Header.tsx` — both call it
  (removed the duplicated inline rehydration logic).

### Phase 3 — Theming consistency
- `src/index.css` — added `--t-on-primary` and `--t-success` to **all 11 theme blocks**.
- `src/components/ui/button.tsx` — new `primary` variant (`var(--t-primary)` bg + `--t-on-primary`
  text) fixing low-contrast `text-black` buttons on light/void/gray themes.
- Routed hardcoded colors through theme vars: `StartScreen.tsx` (purple/blue), `ExportPanel.tsx`
  (blue/green actions → primary + `--t-success`), `WidgetRow.tsx` (`accent-[var(--t-primary)]`),
  `SyncPanel.tsx` status dots (`--t-success`/`--t-warn`), `ProjectsTab.tsx` + `UploadPanel.tsx` +
  `PointSyncTool.tsx` primary buttons.

### Phase 4 — Editor UX gaps + uneven undo
- `src/stores/useHUDStore.ts` — history now stores **full editor snapshots** (widgets + layout +
  canvas config), so `updateWidget` (coalesced into one undo per logical edit), `setLayoutMode`,
  and `setCanvasConfig` are all undoable. Added `selectedWidgetId`, `reorderWidget` (z-order),
  `moveWidgetToIndex` (drag-reorder).
- `src/components/config/WidgetRow.tsx` — selection highlight/click, up/down z-order buttons, grip.
- `src/components/config/HUDConfigPanel.tsx` — HTML5 drag-reorder of the widget list.
- **New** `src/stores/__tests__/useHUDStore.undo.test.ts` — asserts one-undo-step-per-mutation.

### Phase 5 — Shared geometry + timestamp (keystone)
- **New** `src/lib/hud-geometry.ts` — `computeWidgetBox` / `computeAllBoxes`, the single source of
  truth for widget boxes. Extracted **byte-identical** from `drawHUD`'s inline math (verified
  numerically); `getWidgetDefaultSizes` is now canonical.
- **New** `src/lib/format-timestamp.ts` — the `formatTimestamp` that was copy-pasted in both
  `hud-render.ts` and `HUDLayer.tsx`; both now import it.
- `src/lib/hud-render.ts` + `src/components/overlay/HUDLayer.tsx` — call the shared modules.
- **New** `src/lib/__tests__/hud-geometry.test.ts` — pins exact boxes across docked/freeform + scales.

### Phase 6 — Canvas live renderer (WYSIWYG), flag-gated
- **New** `src/components/overlay/HUDCanvasLayer.tsx` — renders the live preview with the **same
  `drawHUD`** used by export. DPR-capped canvas sized to the video content area; redraws on a 60fps
  RAF while playing, and on store changes while paused. Passes the live `<video>` as
  `backgroundSource` so glassmorphism matches export.
- `src/stores/useUIStore.ts` — `previewRenderer: 'react' | 'canvas'` (persisted to localStorage,
  **default `react`**).
- `src/components/config/settings/AppearanceTab.tsx` — "HUD Preview Engine" toggle.
- `src/components/player/VideoPlayer.tsx` — picks the layer by the flag.

### Phase 7 — Canvas interaction layer
- **New** `src/components/overlay/HUDInteractionLayer.tsx` — transparent layer over the canvas that
  reuses `useWidgetInteraction` (unchanged) + `computeAllBoxes` hit-testing for select / drag /
  8-handle resize / snap guides / grid. Docked = click-select only (no free drag, by design).
  Selection is linked both ways via `useHUDStore.selectedWidgetId`.
- `src/components/player/VideoPlayer.tsx` — mounts it when `interactive` (design step) + canvas
  renderer active.

### Phase 8 — Unified sync live-preview (on the canvas)
- `src/lib/hud-render.ts` — **new** `drawSyncOverlay`: a minimal glass card of live **speed + G**
  for the sync step (not the full HUD).
- `HUDCanvasLayer.tsx` — `hudMode: 'sync' | 'design'`.
- `src/components/player/VideoPlayer.tsx` — sync step always shows the minimal canvas overlay
  (independent of the renderer flag), so telemetry moves on the actual frame while aligning.
- `src/components/layout/AppShell.tsx` — sync step passes `hudMode="sync"`.
- `src/components/sync/SyncPanel.tsx` — **"Confirm Alignment"** button sets `syncConfirmed` and
  advances to Design (makes a correct 0.0s a valid completable state).

### Phase 9 — Bundle / config cleanup
- `src/components/layout/AppShell.tsx` — `TelemetryTimeline` is now `React.lazy` + `Suspense`, so
  the recharts chunk no longer loads on first paint.

---

## Full file inventory

**New files**
- `src/lib/workflow.ts`
- `src/lib/project-loader.ts`
- `src/lib/hud-geometry.ts`
- `src/lib/format-timestamp.ts`
- `src/components/layout/StepNav.tsx`
- `src/components/overlay/HUDCanvasLayer.tsx`
- `src/components/overlay/HUDInteractionLayer.tsx`
- `src/lib/__tests__/hud-geometry.test.ts`
- `src/stores/__tests__/useHUDStore.undo.test.ts`

**Modified files**
- `src/index.css`
- `src/lib/hud-render.ts`
- `src/stores/useUIStore.ts`, `usePlaybackStore.ts`, `useHUDStore.ts`
- `src/components/layout/AppShell.tsx`, `Header.tsx`, `WizardSidebar.tsx`
- `src/components/overlay/HUDLayer.tsx`
- `src/components/player/VideoPlayer.tsx`
- `src/components/config/HUDConfigPanel.tsx`, `WidgetRow.tsx`, `ExportPanel.tsx`, `ProjectModal.tsx`
- `src/components/config/settings/AppearanceTab.tsx`, `ProjectsTab.tsx`
- `src/components/sync/SyncPanel.tsx`, `OffsetSlider.tsx`, `PointSyncTool.tsx`, `AutoSyncTool.tsx`
- `src/components/upload/StartScreen.tsx`, `UploadPanel.tsx`
- `src/components/ui/button.tsx`

---

## Deferred / follow-ups (next session)

1. **Restore the toolchain** — run `npm login` against Artifactory, `npm install`, then
   `npm run typecheck && npm run lint && npm test`. The two new tests
   (`hud-geometry.test.ts`, `useHUDStore.undo.test.ts`) should pass.
2. **Visual A/B soak of the canvas renderer** — enable Settings → Appearance → HUD Preview Engine →
   *Canvas (WYSIWYG)*, drive the design step (add/select/drag/resize/snap/reorder/z-order across all
   14 widget types × docked/freeform/grid), and compare a live frame against the exported frame at
   the same timestamp.
3. **After the soak passes:** flip `previewRenderer` default to `'canvas'`, then in a separate,
   easily-revertible commit **delete the legacy React overlays** (`HUDLayer.tsx` + the 14
   `src/components/overlay/*.tsx` widget components + React `PlotOverlay`/`TrackOverlay`). This is
   what permanently eliminates the dual-renderer drift risk.
4. **Bundle measurement** — add `rollup-plugin-visualizer` (dev dep), run `npx vite build`, confirm
   the entry chunk dropped after the TelemetryTimeline lazy-split, and identify any remaining heavy
   eager import (plotly is already lazy; recharts is still pulled by `PointSyncTool`/`ProjectsTab`).
5. **Electron icon** — `package.json` `build.mac.icon`/`build.win.icon` point at `build/icon.png`,
   which does not exist (electron-builder warns and falls back to the default icon — non-fatal).
   Add a real `build/icon.png` or update the paths.
6. **Multi-select** widgets — intentionally out of scope this pass; revisit after the renderer
   switch.
