# Component Reference

All components are in `src/components/`. shadcn/ui primitives live in `src/components/ui/` (generated via CLI — do not hand-edit them).

---

## layout/

### `AppShell.tsx`
Root layout. Owns `videoRef` (`useRef<HTMLVideoElement>`), passed to VideoPlayer, PlaybackControls, SyncPanel, ExportPanel, and TrackMap3D.

**Root element**: `flex flex-col h-screen overflow-hidden`. Main content area is `flex-1 flex overflow-hidden`.

**Play step layout:**
- **Center column** (`flex-1 overflow-y-auto`): scrollable — VideoPlayer → PlaybackControls → TelemetryTimeline → collapsible 3D Track Map header
- **Right sidebar** (w-72): Tabs — HUD Config, Export
- Center column uses `overflow-y-auto` (not `overflow-hidden`) so chart + track map are reachable on small screens.

**3D Track panel**: Collapsible header row below the chart (h-80 = 320px when open). Header has an **"Expand ↗"** button that opens the full-screen modal (`trackModalOpen` state). The full-screen modal is a `fixed inset-0 z-50` overlay with `<TrackControls fullHeight />`.

**Sync step**: Left sidebar (w-80, SyncPanel) + center column. Right sidebar not shown.

**Keyboard shortcuts** activated when `step === 'play' || step === 'sync'`.

### `Header.tsx`
App title bar: Activity icon (themed), app name, ThemePicker dropdown, keyboard shortcuts button.

### `StatusBar.tsx`
Bottom strip: sensor count, telemetry duration, current sync offset. Only renders when `useTelemetryStore.isReady`.

---

## upload/

### `UploadPanel.tsx`
Two drag-and-drop zones (video + data folder). On folder drop, calls `detectFiles()` → `setDetectedFiles()`.

Clicking **Load & Process**:
1. Creates temp `<video>` to get `videoDuration`
2. Calls `runPipeline(detectedFiles, videoDuration, onProgress)`
3. On success: `setData()` on telemetry store, advances step to `'sync'`

### `FileDetector.tsx`
Checklist showing `REQUIRED_SENSORS` (green=found, red=missing) then `OPTIONAL_SENSORS` (grayed when absent). Labels: `location` → "GPS (Watch / Primary)", `locationPhone` → "GPS (iPhone / Secondary)".

---

## sync/

### `SyncPanel.tsx`
Tab container for 3 sync methods. Renders `AccelerationPreview` above the tabs. Works full-width (no sidebar dependency).

### `OffsetSlider.tsx`
Reads `syncOffset` from `usePlaybackStore`. Range: -30 to +30 seconds. Fine/coarse toggle (0.01s vs 0.05s step). Nudge buttons. Reset to Zero.

### `PointSyncTool.tsx`
**Does NOT use Recharts `onClick`** (unreliable without prior hover). Instead:
- The chart container `div` has its own `onClick` handler
- Click X position is converted to data time: `fraction = (clickX - LEFT_MARGIN) / usableWidth`, `dataTime = minT + fraction * (maxT - minT)`
- A CSS hairline div overlays the clicked position as a visual indicator

Workflow:
1. User captures video time (button pauses video, saves `videoAnchor`)
2. User clicks chart → `clickedDataTime` set
3. Preview shows `offset = videoAnchor - clickedDataTime`
4. "Apply Sync" calls `setSyncOffset(offset)`

### `AutoSyncTool.tsx`
Calls `detectAutoSyncPeaks(chartData)` to find first G-spike ≥ 2.5G, altitude peak, speed peak. User pauses at matching video moment and clicks Apply.

### `AccelerationPreview.tsx`
SVG waveform of G-force. Playhead at `telemetryTime = currentTime - syncOffset`. Colors from `--t-primary` and `--t-playhead` CSS vars.

---

## player/

### `VideoPlayer.tsx`
Wraps `<video>` element. Attaches `timeupdate`, `loadedmetadata`, `play`, `pause` listeners. Renders `<HUDLayer />` as absolute overlay.

**Portrait video fix**: Container is `inline-block` (shrinks to the video's natural rendered size). Video uses `className="block max-w-full"` with `style={{ maxHeight: '62vh' }}`. This means:
- Landscape videos fill available width; height is derived naturally (no black bars)
- Portrait videos height-constrain at 62vh; width is derived naturally (no pillar bars)
- `object-contain` is NOT used — container and video are always the same size
- `HUDLayer` with `absolute inset-0` covers exactly the video content area

On `loadedmetadata`, stores `videoWidth / videoHeight` in `usePlaybackStore.videoAspectRatio` for the export pipeline.

### `PlaybackControls.tsx`
**Critical scrubber fix**: `onScrubChange` calls both `setCurrentTime(value)` AND `video.currentTime = value`. Without the `setCurrentTime` call, the slider snaps back because `timeupdate` fires asynchronously.

Includes: skip ±5s, play/pause, timecode, speed selector (0.25x–2x).

---

## overlay/

### `HUDLayer.tsx`
30fps tick counter (`useState` incremented by RAF every ~33ms) triggers re-renders. Reads frame via `usePlaybackStore.getState().getTelemetryTime()` then `useTelemetryStore.getState().getFrame(t)`.

Groups widgets by anchor → renders a `div` per anchor using `ANCHOR_POSITIONS` flex classes. Widget type dispatch: gauge → CircularGauge, readout → NumericReadout, sparkline → MiniSparkline, orientation → OrientationIndicator.

`absolute inset-0` positions the overlay exactly over the video content (works correctly because VideoPlayer's `inline-block` container matches the video's rendered size).

### `CircularGauge.tsx`
SVG 270° arc. `polarToXY()` for arc endpoints. Three sizes (sm/md/lg). Glass background, drop-shadow glow on fill.

### `NumericReadout.tsx`
Large number + unit + label in a glass card. Color from `w.color`.

### `MiniSparkline.tsx`
Canvas 2D, 96×32px. `beginPath/moveTo/lineTo/stroke` for the trailing line. `getSparklineData(metric)` in HUDLayer slices the last 10s from the timeline array.

### `OrientationIndicator.tsx`
SVG artificial horizon. Horizon line rotated by `roll` degrees, offset vertically by `pitch`. Orange crosshair in center.

---

## charts/

### `TelemetryTimeline.tsx`
Recharts `ComposedChart` with `chartData`. Features:
- **Height**: S/M/L/XL buttons stored in `useUIStore.chartHeight`; container in AppShell uses `CHART_HEIGHT_PX[chartHeight] + 36` pixels
- **Custom tooltip**: Flips to left side when `coordinate.x > viewBox.width * 0.65` to prevent off-screen clipping
- **Click-to-seek**: `onClick` handler reads `activePayload[0].payload.t`, computes `videoTime = dataTime + syncOffset`, seeks video
- `isAnimationActive={false}` on all Lines for performance

### `MetricSelector.tsx`
Row of `Switch + Label` pairs for 6 chart metrics. Purely controlled.

---

## track/

### `TrackMap3D.tsx`
Plotly `scatter3d`. Two traces:
1. **Line trace**: GPS path colored by speed or G-force via colorscale
2. **Marker trace**: Position dot (index 1)

**Props**: `colorBy: 'speed' | 'gForce'`, `fullHeight?: boolean`

**Container sizing**: outer `<div style={{ height: plotHeight }}>` gives Plotly an explicit pixel height. `plotHeight = fullHeight ? max(400, window.innerHeight - 80) : 320`. **Do not** use `height: '100%'` on the Plot without an explicit pixel height on the parent — it won't work.

**Marker animation**: RAF loop only calls `Plotly.restyle(div, { x, y, z }, [1])` **when the closest GPS index changes** (`prevClosestRef`). This avoids fighting user drag interactions — previously calling `restyle` every frame at 60fps prevented the user from rotating the view.

**Rotation**: Plotly 3D scatter supports click-drag orbit natively. Do NOT set `dragmode: 'orbit'` inside the `scene` object — that's a 2D layout property and causes rendering issues. Just leave the scene defaults; rotation works out of the box.

`onInitialized` callback stores the DOM div in `divRef` for the restyle calls. `scrollZoom: true` in config enables scroll-to-zoom.

Plotly is imported as `import Plotly from 'plotly.js-dist-min'` (not `window.Plotly`).

### `TrackControls.tsx`
Wrapper around TrackMap3D with Speed/G-Force color-by toggle.

**Props**: `fullHeight?: boolean` — when true, uses flex column layout so the map fills the modal. Passes `fullHeight` through to `TrackMap3D`.

---

## config/

### `HUDConfigPanel.tsx`
Lists widgets from `useHUDStore`. Per-widget: visibility toggle, remove, type selector, anchor selector, max value, size. Preset buttons (`setPreset`). Add-widget picker.

### `ExportPanel.tsx`
Uses `useVideoExport` hook. FPS selector (24/30/60). Start/Cancel/Download state machine. OBS fallback tip.

### `ThemePicker.tsx`
shadcn `DropdownMenu` listing 7 themes (Cyber, Neon, Racing, Ice, Void, Amber, Light). Each has a color swatch. Calls `useThemeStore.setTheme()`.

---

## Common Patterns

### Reading theme CSS variables
```tsx
style={{ color: 'var(--t-primary)' }}
style={{ background: 'var(--t-process-bar)' }}
// For hover states, use inline style — Tailwind JIT can't interpolate CSS vars reliably
```

### Reading store state in RAF / outside React
```typescript
const { currentTime, syncOffset } = usePlaybackStore.getState();
const frame = useTelemetryStore.getState().getFrame(telemetryTime);
```

### Adding a new right-panel tab
1. Add value to `UIState.rightPanelTab` union in `useUIStore.ts`
2. Add `TabsTrigger` and `TabsContent` in `AppShell.tsx`
3. Create panel component in `src/components/config/`

### Plotly imports
```typescript
import Plot from 'react-plotly.js/factory';   // factory pattern (used with plotly.js-dist-min)
import Plotly from 'plotly.js-dist-min';       // for imperative calls (restyle, etc.)
// Never: window.Plotly — doesn't exist with ES module bundling
// Never: dragmode inside scene{} — it's a 2D property and breaks 3D scenes
```
