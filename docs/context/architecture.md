# Architecture Overview

> **⚠️ Partially stale.** The workflow is now **5 steps** (`start → upload → sync →
> design → export`), not `upload → sync → play`, and there is a `WizardSidebar` +
> project persistence layer (IndexedDB + File System Access handles). For the current
> flow, layout modes, and save/load, see **[workflow.md](workflow.md)**. For the export
> engine see **[video-export.md](video-export.md)**. The Plotly `buffer`/polyfill notes
> below are **obsolete** — `vite.config.ts` has no such config (see CLAUDE.md). Treat
> the folder-structure and state-flow sections below as a good-but-dated map.

## Project Type

Single-page React application (SPA). No backend server. All computation happens in the browser. Files are read via the browser File API — no server uploads.

## Folder Structure

```
src/
├── App.tsx                        # Entry: just renders <AppShell />
├── main.tsx                       # React root mount; also adds class="dark" to <html>
├── index.css                      # Tailwind imports + theme CSS variables (--t-*)
│
├── stores/                        # Zustand state (6 stores)
│   ├── useProjectStore.ts         # Video file, CSV files, loading/error state
│   ├── useTelemetryStore.ts       # Processed TelemetryFrame[], chartData, trackPoints
│   ├── usePlaybackStore.ts        # currentTime, syncOffset, isPlaying, duration
│   ├── useHUDStore.ts             # Widget configs (type, position, color, max)
│   ├── useUIStore.ts              # Workflow step, panel tabs, chartHeight
│   └── useThemeStore.ts           # Active color theme (7 themes), persisted to localStorage
│
├── lib/                           # Pure logic — no React, no JSX
│   ├── types.ts                   # All TypeScript interfaces & type aliases
│   ├── constants.ts               # METRICS map, ANCHOR_POSITIONS, TIMELINE_HZ=10, etc.
│   ├── utils.ts                   # cn(), formatTime(), formatOffset(), clamp(), lerp()
│   ├── csv-parser.ts              # PapaParse wrapper + column normalization + nanosecond
│   │                              #   timestamp detection + row deduplication
│   ├── file-detection.ts          # Matches filenames → SensorType; WatchLocation preferred
│   │                              #   over Location when both present
│   ├── metrics.ts                 # Per-sensor math (G-force, lean angle, speed, etc.)
│   │                              #   NOTE: filters speed < 0 (iOS -1 = invalid)
│   ├── sensor-fusion.ts           # IMU sensor fusion: accel + orientation quaternions
│   │                              #   + GPS correction → accurate speed, position, g-forces
│   ├── quaternion.ts              # Quaternion math: rotateVec3, slerp, conjugate, normalize
│   ├── interpolation.ts           # Merges all sources into 10Hz TelemetryFrame[]
│   ├── data-pipeline.ts           # Orchestrates full pipeline; called by UploadPanel
│   └── sync-helpers.ts            # Finds prominent peaks for auto-sync suggestions
│
├── hooks/
│   ├── useAnimationFrame.ts       # RAF loop with active/inactive toggle
│   ├── useKeyboardShortcuts.ts    # Space/arrows/brackets for playback + sync nudge
│   └── useVideoExport.ts          # Canvas frame-capture → MediaRecorder → WebM download
│
└── components/
    ├── ui/                        # shadcn/ui primitives (generated via CLI, do not hand-edit)
    ├── layout/
    │   ├── AppShell.tsx           # Workflow state machine + layout
    │   │                          #   Center column: video → chart → collapsible 3D track
    │   │                          #   Right sidebar (play step): HUD config + Export tabs
    │   ├── Header.tsx             # App title + ThemePicker + keyboard shortcut button
    │   └── StatusBar.tsx          # Bottom bar: sensor count, duration, sync offset readout
    ├── upload/
    │   ├── UploadPanel.tsx        # Video drop + data folder drop + process button
    │   └── FileDetector.tsx       # Checklist of detected/missing sensor files
    ├── sync/
    │   ├── SyncPanel.tsx          # Tabs container for 3 sync methods
    │   ├── OffsetSlider.tsx       # ±30s drag slider with fine/coarse modes
    │   ├── PointSyncTool.tsx      # Pause video → click chart div directly (X-pos math)
    │   ├── AutoSyncTool.tsx       # Detects G-spikes & altitude peaks, suggests offset
    │   └── AccelerationPreview.tsx # SVG waveform of G-force for visual alignment
    ├── player/
    │   ├── VideoPlayer.tsx        # <video> element + HUDLayer overlay
    │   └── PlaybackControls.tsx   # Play/pause, scrubber, time display, speed selector
    │                              #   IMPORTANT: setCurrentTime called in onScrubChange
    │                              #   to avoid slider snap-back (timeupdate is async)
    ├── overlay/
    │   ├── HUDLayer.tsx           # Reads widget store, positions widgets, 30fps tick loop
    │   ├── CircularGauge.tsx      # SVG arc gauge (speed, G-force, HR, etc.)
    │   ├── NumericReadout.tsx     # Large number + unit display
    │   ├── MiniSparkline.tsx      # Canvas 2D trailing line chart (last 10s)
    │   └── OrientationIndicator.tsx # SVG artificial horizon (roll + pitch)
    ├── charts/
    │   ├── TelemetryTimeline.tsx  # Recharts ComposedChart, multi-metric, click-to-seek
    │   │                          #   Height adjustable S/M/L/XL via useUIStore.chartHeight
    │   │                          #   Custom tooltip flips left when near right edge
    │   └── MetricSelector.tsx     # Toggle switches for each chart line
    ├── track/
    │   ├── TrackMap3D.tsx         # Plotly scatter3d; imports Plotly directly (not window.Plotly)
    │   │                          #   for Plotly.restyle() marker animation
    │   └── TrackControls.tsx      # Color-by toggle (speed vs G-force) wrapping TrackMap3D
    └── config/
        ├── HUDConfigPanel.tsx     # Add/remove/configure HUD widgets, preset buttons
        ├── ExportPanel.tsx        # Export settings, progress, download link
        └── ThemePicker.tsx        # Dropdown for selecting color theme
```

## Screen Layout (single-column, scrollable)

All steps use a scrollable single-column layout (`overflow-y-auto`). No right sidebar.

**Play step (max-w-5xl centered):**
```
┌──────────────────────────────────────────────────┐
│  Toolbar: [← Re-sync] [⚙ HUD Config▾] [↓ Export▾] [🗺 3D Track]  │
├──────────────────────────────────────────────────┤
│  HUD Config panel (collapsible, toggled by toolbar button)        │
│  Export panel    (collapsible, toggled by toolbar button)         │
├──────────────────────────────────────────────────┤
│  Video player (inline-block, shrinks to video's natural size)     │
│  ┌── HUD overlay (absolute inset-0 = exact video area) ────────┐ │
│  └──────────────────────────────────────────────────────────────┘ │
│  [playback controls / scrubber]                                   │
├──────────────────────────────────────────────────┤
│  Telemetry Timeline chart (S/M/L/XL height)                      │
└──────────────────────────────────────────────────┘
```

**Sync step (max-w-3xl centered):**
```
[← Back]  "Sync Telemetry to Video"  [Done →]
Video player
Playback controls
──── Sync tools panel (full-width, SyncPanel component) ────
```

**3D Track:** Opens as a `fixed inset-0 z-50` full-screen overlay with a large Plotly scatter3d scene. Orbit drag + scroll zoom enabled.

**VideoPlayer portrait fix:** Container is `inline-block` (shrinks to video content). Video uses `max-w-full` + `maxHeight: 62vh`. No black bars for any aspect ratio.

## State Flow

```
User uploads files
        │
        ▼
useProjectStore    ←── holds File refs, loading state
        │
        ▼
data-pipeline.ts   ←── parses CSVs → sensor fusion → processes metrics → builds timeline
  (sensor-fusion.ts fuses accel+orientation+GPS for accurate speed)
  (prefers WatchLocation.csv over Location.csv when both present)
        │
        ▼
useTelemetryStore  ←── holds TelemetryFrame[], chartData, trackPoints
        │
        ▼
VideoPlayer        ←── <video> fires timeupdate → usePlaybackStore.currentTime
        │
        ▼
HUDLayer 30fps loop ←── reads getState() (non-reactive)
        │
        ▼
        index = Math.floor((currentTime - syncOffset) * 10)
        frame = timeline[index]
        │
        ▼
Gauge/Readout/Sparkline/OrientationIndicator renders frame values
```

## Key Design Decisions

### Zustand over React Context
State is in Zustand stores, not Context:
- The HUD/track RAF loops read state imperatively (`getState()`) without triggering re-renders
- Components only re-render when their subscribed slice changes

### Sensor Fusion (IMU + GPS)
`sensor-fusion.ts` fuses 100Hz accelerometer data with iOS orientation quaternions to derive velocity by integration, corrected by 1Hz GPS. This produces accurate speed (GPS alone underreports by ~50% on fast coasters due to low sampling rate). Also outputs directional g-forces (lateral, longitudinal, vertical) and integrated position for a smoother 3D track. Falls back gracefully to GPS-only if orientation data is missing.

### 10Hz Interpolated Timeline
All sensors merge into a single `TelemetryFrame[]` array at 10Hz:
- Index: `i = Math.floor(seconds * 10)` — O(1) lookup per frame
- Built once during processing, stored in `useTelemetryStore.timeline`
- Chart display uses a downsampled subset (`chartData`, max 2500 points)
- Speed, position, and directional g-forces come from sensor fusion when available

### WatchLocation preferred over Location
`file-detection.ts` pattern-matches `WatchLocation.csv` before `Location.csv`. The Apple Watch GPS runs at ~3 Hz vs iPhone's ~1 Hz, giving 4× more GPS data points. WatchLocation's `seconds_elapsed` column exports nanosecond Unix timestamps (not actual elapsed seconds) — `csv-parser.ts` detects values > 1e12 and converts them.

### CSS Variable Theming
Themes use `[data-theme="xxx"]` on `<html>` with CSS custom properties (`--t-primary`, `--t-secondary`, etc.). Applied via `document.documentElement.setAttribute(...)` in `useThemeStore.setTheme()`. Saved to `localStorage`.

### No Backend
All file reading uses browser APIs. The video is loaded via `URL.createObjectURL(file)`. CSVs are parsed by PapaParse. Video export uses `canvas.captureStream()` + `MediaRecorder`.

### Plotly + Vite Polyfill
Plotly.js uses `require('buffer/').Buffer` (CommonJS Node.js built-in). Fix in `vite.config.ts`:
- `resolve.alias: { 'buffer/': path.resolve('node_modules/buffer/') }` — maps the trailing-slash require to the browser-compatible `buffer` npm package
- `optimizeDeps.include: ['plotly.js']` — forces Vite to pre-bundle Plotly with esbuild (which handles CommonJS better than Rollup)
- `define: { global: 'globalThis' }` — covers any remaining `global.xxx` usage

**Do NOT use `vite-plugin-node-polyfills`** — it causes a blank-screen runtime error by interfering with React's `process.env.NODE_ENV` detection.

Plotly is imported as an ES module (`import Plotly from 'plotly.js'`) — **never use `window.Plotly`** as it doesn't exist with ES module bundling.
