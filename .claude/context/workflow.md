# Workflow & Project Persistence

The single source of truth for the app's navigation and how projects are saved/loaded.
(Supersedes the older "upload → sync → play" description — the real app has **5 steps**.)

## The 5-Step Wizard

Driven entirely by `useUIStore.step` (`WorkflowStep` in `src/lib/types.ts`):

```
'start' → 'upload' → 'sync' → 'design' → 'export'
```

| Step | Component(s) | What happens |
|------|-------------|--------------|
| `start` | `upload/StartScreen.tsx` | Full-bleed landing (no header/sidebar). "New Project" resets stores + wipes `localStorage`; "Load Project" opens `ProjectModal`. |
| `upload` | `upload/UploadPanel.tsx`, `FileDetector.tsx` | Pick video + CSV folder (File System Access API, `<input>` fallback), enter a **required project name**, run `runPipeline`, auto-save to IndexedDB, advance to `sync`. |
| `sync` | `sync/SyncPanel.tsx` (+ tabs) | Left 400px panel; align telemetry to video (offset / point / auto). |
| `design` | `config/HUDConfigPanel.tsx` | Right 420px panel; add/configure HUD widgets, presets, canvas/layout mode. |
| `export` | `config/ExportPanel.tsx` | Right 420px panel; render the final video. |

### Layout (`src/components/layout/AppShell.tsx`)
- `start`: `StartScreen` only.
- All other steps: `Header` (top) + `WizardSidebar` (left, `w-64`) + `StatusBar` (bottom).
- `sync`/`design`/`export` share one center column (video → `PlaybackControls` →
  `TelemetryTimeline` → collapsible 3D track). A left panel shows only in `sync`; a
  right panel shows in `design`/`export`.
- The **3D track** has a collapsible inline panel (`h-80`) and an "Expand ↗" button
  that opens a `fixed inset-0 z-50` full-screen modal with `<TrackControls fullHeight />`.

### Step gating
`WizardSidebar.tsx` disables every step after `upload` until `isReady`
(`useTelemetryStore.isReady`) is true. Forward navigation also uses inline
"Next"/"Export" buttons in the panel headers.

> Note: `WizardSidebar` currently hardcodes `purple-*` Tailwind colors instead of the
> theme `--t-*` vars — a known inconsistency slated for Phase 5.

## HUD Layout Modes (`useHUDStore.layoutMode`)

- `docked` — widgets snap to 9 anchors (`WidgetAnchor`), positioned over the video.
- `freeform` — widgets are free-positioned on a fixed canvas (`canvasWidth` × `canvasHeight`, default 1920×1080) with a configurable `canvasBgColor`.
- `grid` — grid-snapped free positioning.

In freeform/grid, export renders onto the configured canvas and draws the video centered/scaled; in docked, export renders at the video's native resolution.

## Project Persistence

Three storage mechanisms (a known inconsistency; Phase 4 may unify):

1. **Zustand `persist`** → `localStorage`
   - `hud-storage` (`useHUDStore`) — all widget/canvas config.
   - `playback-storage` (`usePlaybackStore`) — **only** `syncOffset`, `trimStart`,
     `trimEnd`, `isTrimming` (per-video values; see caveat below).
2. **Manual `localStorage`** — `coaster-theme` (`useThemeStore`).
3. **IndexedDB** (`src/lib/db.ts`, DB `coaster-hud-db`, store `projects`) — named
   projects: `{ id, name, updatedAt, hudState, playbackState, videoHandle, dataDirHandle }`.
   `hudState`/`playbackState` are the raw JSON strings from the two `localStorage`
   slices at save time; `videoHandle`/`dataDirHandle` are **File System Access API
   handles** persisted so a project can re-open its files without re-picking.

### Save / Load flow (`src/components/config/ProjectModal.tsx`)
- **Save**: snapshot `localStorage['hud-storage']` + `['playback-storage']` + the
  stored handles → `saveProject()`.
- **Load**: request read permission on the stored handles, re-read video + CSVs,
  re-run `runPipeline`, then write the saved JSON back into `localStorage` and call
  `useHUDStore.persist.rehydrate()` / `usePlaybackStore.persist.rehydrate()`.
  On file failure it falls back to loading just the HUD state and sends the user to
  `upload` to re-pick files.

### Caveat — per-video state in a global slice
`syncOffset`/`trim` are per-video but persist in the single global `playback-storage`
slice. "New Project" clears it, and `UploadPanel.handleProcess` now resets
`syncOffset`/`trim` when a fresh video is processed (Phase 1 fix) so a new video does
not inherit stale alignment. A saved project still carries its own values via its
IndexedDB `playbackState`.
