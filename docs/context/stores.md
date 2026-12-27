# State Management (Zustand Stores)

All state lives in Zustand stores at `src/stores/`. There are 6 stores.

> **⚠️ Some fields have grown since this was written.** Current highlights not fully
> captured below: `useUIStore` adds `step: 'start'|'upload'|'sync'|'design'|'export'`
> and `chartHeight`; `usePlaybackStore` adds `trimStart`/`trimEnd`/`isTrimming` and
> **persists** `syncOffset`+trim to `localStorage` (`playback-storage`); `useHUDStore`
> adds `layoutMode` (`docked`/`freeform`/`grid`), `canvasWidth/Height/BgColor`,
> `valueAnimation`, and persists to `hud-storage`. See **[workflow.md](workflow.md)**
> for how these persist and interact with the IndexedDB project layer.

## Why Zustand?

- Non-reactive reads: `useXxxStore.getState()` reads state without subscribing (used in RAF loops)
- No provider wrapper needed
- Granular subscriptions: `useXxxStore(s => s.someField)` only re-renders when that field changes

## Store Reference

---

### `useProjectStore` (`src/stores/useProjectStore.ts`)

Holds raw file references and loading state during the upload phase.

```typescript
State:
  videoFile: File | null           // the selected video
  videoUrl: string                 // createObjectURL result (for <video> src)
  detectedFiles: DetectedFile[]    // [{ sensor, file }] pairs
  isProcessing: boolean
  processingProgress: number       // 0–100
  error: string | null

Actions:
  setVideoFile(file)               // also creates and stores object URL
  setDetectedFiles(files)
  setProcessing(bool, progress?)
  setError(msg)
  reset()                          // revokes object URL, clears everything
  getFile(sensor)                  // helper: get File for a specific sensor
```

---

### `useTelemetryStore` (`src/stores/useTelemetryStore.ts`)

Holds the fully processed telemetry data. Written once after pipeline runs, read constantly during playback.

```typescript
State:
  timeline: TelemetryFrame[]       // 10Hz interpolated frames
  chartData: ChartPoint[]          // downsampled for Recharts
  trackPoints: TrackPoint[]        // GPS points for Plotly
  duration: number                 // total telemetry duration (seconds)
  sensorCoverage: Record<SensorType, number>  // row counts
  isReady: boolean                 // true once data is loaded

Actions:
  setData(ProcessedTelemetry)      // called by data-pipeline after processing
  clear()
  getFrame(telemetryTime)          // O(1) lookup: timeline[floor(t * 10)]
```

**Critical note**: `getFrame()` is called at 60fps from `HUDLayer`. It uses non-reactive `getState()` internally (safe, no render trigger). The O(1) index formula is `Math.floor(t * 10)` — only works because the timeline is exactly 10Hz.

---

### `usePlaybackStore` (`src/stores/usePlaybackStore.ts`)

Video playback state. `currentTime` updates every `timeupdate` event (~10–30fps) from the video element.

```typescript
State:
  currentTime: number              // video.currentTime in seconds
  duration: number                 // video.duration
  isPlaying: boolean
  playbackRate: number             // 0.25–2
  syncOffset: number               // seconds; telemetryTime = currentTime - syncOffset
  isScrubbing: boolean             // true during slider drag
  videoAspectRatio: number | null  // videoWidth/videoHeight, set on loadedmetadata

Derived (not stored):
  getTelemetryTime()               // max(0, currentTime - syncOffset)

Actions:
  setCurrentTime(t)                // called by video timeupdate + scrubber onScrubChange
  setDuration(d)
  setPlaying(bool)
  setPlaybackRate(r)
  setSyncOffset(offset)            // set absolute value
  adjustSyncOffset(delta)          // nudge by ±delta (used by keyboard shortcuts)
  setIsScrubbing(bool)
  setVideoAspectRatio(ratio)       // called by VideoPlayer on loadedmetadata
  reset()                          // also resets videoAspectRatio to null
```

**Scrubber fix note**: `setCurrentTime` must be called in `PlaybackControls.onScrubChange` **in addition to** setting `video.currentTime`, because `timeupdate` fires asynchronously and the slider would visually snap back otherwise.

**`videoAspectRatio`**: Used by the export pipeline to know the video's native dimensions. The `VideoPlayer` container does NOT use this for sizing — it uses `inline-block` shrink-wrapping instead (see `components.md` → VideoPlayer).

---

### `useHUDStore` (`src/stores/useHUDStore.ts`)

Widget configuration for the HUD overlay.

```typescript
State:
  widgets: HUDWidget[]             // array of configured widgets
  watermarkText: string            // optional watermark string
  showTrackOverlay: boolean        // mini 2D map overlay
  trackOverlayAnchor: WidgetAnchor

interface HUDWidget {
  id: string                       // random ID
  metric: MetricKey                // 'speed' | 'gForce' | 'lateralG' | 'longitudinalG' | 'verticalG' | etc.
  type: WidgetType                 // 'gauge' | 'readout' | 'sparkline' | 'orientation'
  anchor: WidgetAnchor             // 'top-left' | 'mid-center' | 'bottom-right' | etc.
  visible: boolean
  color: string                    // hex color for gauge/readout accent
  maxValue: number                 // gauge scale maximum
  size: 'sm' | 'md' | 'lg'
}

Actions:
  addWidget(metric, type?, anchor?)
  removeWidget(id)
  updateWidget(id, partial)
  toggleWidget(id)
  setPreset('minimal' | 'full' | 'racing' | 'clear')
  setWatermark(text)
  setTrackOverlay(bool)
  setTrackOverlayAnchor(anchor)
```

**Presets** are defined in `PRESETS` map inside the store file. `clear` removes all widgets.

**Default**: Speed (top-left), G-Force (top-right), Altitude (bottom-left).

---

### `useUIStore` (`src/stores/useUIStore.ts`)

UI navigation state.

```typescript
State:
  step: WorkflowStep               // 'upload' | 'sync' | 'play'
  rightPanelTab: 'hud' | 'track' | 'export'
  syncPanelTab: 'offset' | 'point' | 'auto'
  isFullscreen: boolean
  showKeyboardHelp: boolean

Actions:
  setStep(step)
  setRightPanelTab(tab)
  setSyncPanelTab(tab)
  setFullscreen(bool)
  setShowKeyboardHelp(bool)
```

The workflow progresses: `upload` → `sync` (set when processing completes in UploadPanel) → `play` (set when user clicks "Done" in AppShell).

---

### `useThemeStore` (`src/stores/useThemeStore.ts`)

Color theme selection. Persisted to `localStorage` as `'coaster-theme'`.

```typescript
State:
  themeId: ThemeId  // 'cyber' | 'neon' | 'racing' | 'ice' | 'void' | 'amber'

Actions:
  setTheme(id)     // sets data-theme attribute on <html> + saves to localStorage
```

Theme is applied by `document.documentElement.setAttribute('data-theme', id)`.  
CSS picks up `[data-theme="xxx"]` selectors defined in `src/index.css`.  
Theme is loaded from localStorage on store initialization (before first render).

## Reading State Outside React (in RAF loops)

Use `getState()` to read state imperatively without subscribing:

```typescript
const time = usePlaybackStore.getState().getTelemetryTime();
const frame = useTelemetryStore.getState().getFrame(time);
```

This pattern is used in `HUDLayer.tsx` and `TrackMap3D.tsx`.
