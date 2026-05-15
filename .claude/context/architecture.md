# Architecture Overview

## Project Type

Single-page React application (SPA). No backend server. All computation happens in the browser. Files are read via the browser File API — no server uploads.

## Folder Structure

```
src/
├── App.tsx                        # Entry: just renders <AppShell />
├── main.tsx                       # React root mount
├── index.css                      # Tailwind imports + theme CSS variables
│
├── stores/                        # Zustand state (6 stores)
│   ├── useProjectStore.ts         # Video file, CSV files, loading/error state
│   ├── useTelemetryStore.ts       # Processed TelemetryFrame[], chartData, trackPoints
│   ├── usePlaybackStore.ts        # currentTime, syncOffset, isPlaying, duration
│   ├── useHUDStore.ts             # Widget configs (type, position, color, max)
│   ├── useUIStore.ts              # Workflow step, panel tabs, keyboard help
│   └── useThemeStore.ts           # Active color theme, persisted to localStorage
│
├── lib/                           # Pure logic — no React, no JSX
│   ├── types.ts                   # All TypeScript interfaces & type aliases
│   ├── constants.ts               # METRICS map, ANCHOR_POSITIONS, TIMELINE_HZ=10, etc.
│   ├── utils.ts                   # cn(), formatTime(), formatOffset(), clamp(), lerp()
│   ├── csv-parser.ts              # PapaParse wrapper, column normalization, time extraction
│   ├── file-detection.ts          # Matches filenames → SensorType enum
│   ├── metrics.ts                 # Per-sensor math: G-force, lean angle, speed conversion, etc.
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
    │   ├── AppShell.tsx           # Workflow state machine + 3-column grid layout
    │   ├── Header.tsx             # App title + ThemePicker + keyboard shortcut button
    │   └── StatusBar.tsx          # Bottom bar: sensor count, duration, sync offset readout
    ├── upload/
    │   ├── UploadPanel.tsx        # Video drop + data folder drop + process button
    │   └── FileDetector.tsx       # Checklist of detected/missing sensor files
    ├── sync/
    │   ├── SyncPanel.tsx          # Tabs container for 3 sync methods
    │   ├── OffsetSlider.tsx       # ±30s drag slider with fine/coarse modes
    │   ├── PointSyncTool.tsx      # Pause video → click chart → calculate offset
    │   ├── AutoSyncTool.tsx       # Detects G-spikes & altitude peaks, suggests offset
    │   └── AccelerationPreview.tsx # SVG waveform of G-force for visual alignment
    ├── player/
    │   ├── VideoPlayer.tsx        # <video> element + HUDLayer overlay
    │   └── PlaybackControls.tsx   # Play/pause, scrubber, time display, speed selector
    ├── overlay/
    │   ├── HUDLayer.tsx           # Reads widget store, positions widgets, 30fps tick loop
    │   ├── CircularGauge.tsx      # SVG arc gauge (speed, G-force, HR, etc.)
    │   ├── NumericReadout.tsx     # Large number + unit display
    │   ├── MiniSparkline.tsx      # Canvas 2D trailing line chart (last 10s)
    │   └── OrientationIndicator.tsx # SVG artificial horizon (roll + pitch)
    ├── charts/
    │   ├── TelemetryTimeline.tsx  # Recharts ComposedChart, multi-metric, click-to-seek
    │   └── MetricSelector.tsx     # Toggle switches for each chart line
    ├── track/
    │   ├── TrackMap3D.tsx         # Plotly scatter3d of GPS track, animated marker
    │   └── TrackControls.tsx      # Color-by toggle (speed vs G-force)
    └── config/
        ├── HUDConfigPanel.tsx     # Add/remove/configure HUD widgets, preset buttons
        ├── ExportPanel.tsx        # Export settings, progress, download link
        └── ThemePicker.tsx        # Dropdown for selecting color theme
```

## State Flow

```
User uploads files
        │
        ▼
useProjectStore    ←── holds File refs, loading state
        │
        ▼
data-pipeline.ts   ←── parses CSVs → processes metrics → builds timeline
        │
        ▼
useTelemetryStore  ←── holds TelemetryFrame[], chartData, trackPoints
        │
        ▼
VideoPlayer        ←── <video> fires timeupdate → usePlaybackStore.currentTime
        │
        ▼
HUDLayer RAF loop  ←── reads getState() (non-reactive) every ~33ms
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
State is in Zustand stores, not Context. This matters because:
- The HUD RAF loop needs to read state imperatively (`getState()`) without triggering re-renders
- Components only re-render when their subscribed slice changes

### 10Hz Interpolated Timeline
All sensors are merged into a single `TelemetryFrame[]` array at 10Hz:
- Index math: `i = Math.floor(seconds * 10)` gives O(1) lookup per frame
- Built once during processing, stored in `useTelemetryStore.timeline`
- Chart display uses a downsampled subset (`chartData`, max 2500 points)

### CSS Variable Theming
Themes use `[data-theme="xxx"]` on `<html>` with CSS custom properties (`--t-primary`, `--t-secondary`, etc.). Applied via `document.documentElement.setAttribute(...)` in `useThemeStore.setTheme()`. Saved to `localStorage`.

### No Backend
All file reading uses browser APIs. The video is loaded via `URL.createObjectURL(file)`. CSVs are read via PapaParse. Video export uses `canvas.captureStream()` + `MediaRecorder`.
