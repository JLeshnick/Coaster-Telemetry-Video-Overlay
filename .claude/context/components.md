# Component Reference

All components are in `src/components/`. shadcn/ui primitives live in `src/components/ui/` (generated via CLI — do not hand-edit them).

---

## layout/

### `AppShell.tsx`
Root layout. Owns `videoRef` (`useRef<HTMLVideoElement>`), passed to VideoPlayer, PlaybackControls, SyncPanel, ExportPanel, and TrackMap3D.

**Play step layout (left → right):**
- **Center column** (flex-1): VideoPlayer → PlaybackControls → TelemetryTimeline → collapsible 3D Track Map
- **Right sidebar** (w-72): Tabs — HUD Config, Export

**Track map visibility**: A clickable header row `▼ 3D Track Map` below the chart. `useState(trackOpen)` toggles the 288px Plotly panel. GPS point count shown in the header so the user knows data loaded.

**Sync step**: Left sidebar (SyncPanel) + center column. Right sidebar not shown.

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
Checklist showing `REQUIRED_SENSORS` (green=found, red=missing) then `OPTIONAL_SENSORS` (grayed when absent).

---

## sync/

### `SyncPanel.tsx`
Tab container for 3 sync methods. Renders `AccelerationPreview` above the tabs.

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

### `PlaybackControls.tsx`
**Critical scrubber fix**: `onScrubChange` calls both `setCurrentTime(value)` AND `video.currentTime = value`. Without the `setCurrentTime` call, the slider snaps back because `timeupdate` fires asynchronously.

Includes: skip ±5s, play/pause, timecode, speed selector (0.25x–2x).

---

## overlay/

### `HUDLayer.tsx`
30fps tick counter (`useState` incremented by RAF every ~33ms) triggers re-renders. Reads frame via `usePlaybackStore.getState().getTelemetryTime()` then `useTelemetryStore.getState().getFrame(t)`.

Groups widgets by anchor → renders a `div` per anchor using `ANCHOR_POSITIONS` flex classes. Widget type dispatch: gauge → CircularGauge, readout → NumericReadout, sparkline → MiniSparkline, orientation → OrientationIndicator.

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

**Marker animation**: RAF loop calls `Plotly.restyle(div, { x, y, z }, [1])` — updates only the marker, not the full trace. Plotly is imported directly as `import Plotly from 'plotly.js'`. **Do NOT use `window.Plotly`** — it doesn't exist when Plotly loads as an ES module via Vite.

`onInitialized` callback stores the DOM div in `divRef` for the restyle calls.

### `TrackControls.tsx`
Wrapper around TrackMap3D with Speed/G-Force color-by toggle.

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
import Plot from 'react-plotly.js';      // React wrapper
import Plotly from 'plotly.js';           // For imperative calls (restyle, etc.)
// Never: window.Plotly — doesn't exist with ES module bundling
```
