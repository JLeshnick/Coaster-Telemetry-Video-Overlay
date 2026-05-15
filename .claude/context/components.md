# Component Reference

All components are in `src/components/`. shadcn/ui primitives live in `src/components/ui/` (generated via CLI — do not hand-edit them).

---

## layout/

### `AppShell.tsx`
The root layout component. Owns the `videoRef` (`useRef<HTMLVideoElement>`) that is passed down to VideoPlayer, PlaybackControls, SyncPanel, and ExportPanel.

**Renders based on `useUIStore.step`:**
- `'upload'`: full-screen UploadPanel
- `'sync'`: left sidebar (SyncPanel) + center (VideoPlayer + chart)
- `'play'`: center (VideoPlayer + chart) + right sidebar (HUD/Track/Export tabs)

**Also mounts**: `useKeyboardShortcuts` (enabled during sync + play steps).

### `Header.tsx`
App title bar. Contains: app name + icon, `ThemePicker`, keyboard shortcuts button.

### `StatusBar.tsx`
Bottom strip showing: sensor count, telemetry duration, current sync offset. Only renders when `useTelemetryStore.isReady`.

---

## upload/

### `UploadPanel.tsx`
Two drag-and-drop zones (video + data folder). When the user drops a folder, it passes all files to `detectFiles()` and calls `setDetectedFiles()`.

Clicking **Load & Process**:
1. Creates a temporary `<video>` element to read `videoDuration`
2. Calls `runPipeline(detectedFiles, videoDuration, onProgress)`
3. On success: calls `setData()` on telemetry store, advances step to `'sync'`

### `FileDetector.tsx`
Visual checklist of detected/missing sensor files. Shows `REQUIRED_SENSORS` first (with error state if missing), then `OPTIONAL_SENSORS` (grayed out if not found).

---

## sync/

### `SyncPanel.tsx`
Tab container for the three sync methods. Tabs controlled by `useUIStore.syncPanelTab`. Mounts `AccelerationPreview` above the tabs.

### `OffsetSlider.tsx`
Reads `syncOffset` from `usePlaybackStore`. Slider range: `-30` to `+30` seconds. Step: 0.05s (coarse) or 0.01s (fine mode via Switch toggle). Also has ±step buttons and a "Reset to Zero" button.

### `PointSyncTool.tsx`
Two-step workflow:
1. User clicks "Capture current video time" → saves `videoAnchor = currentTime`, pauses video
2. User clicks a point on an interactive Recharts chart → saves `clickedDataTime`
3. Preview shows `offset = videoAnchor - clickedDataTime`
4. "Apply Sync" calls `setSyncOffset(offset)`

Chart is a small Recharts LineChart showing altitude/G-force/speed (user-selectable).

### `AutoSyncTool.tsx`
Calls `detectAutoSyncPeaks(chartData)` from `src/lib/sync-helpers.ts` to find:
- First G-spike ≥ 2.5G (launch moment)
- Highest altitude point (lift hill top)
- Highest speed point

User pauses video at the matching moment, then clicks "Apply" on a suggestion. Offset = `currentTime - peak.time`.

### `AccelerationPreview.tsx`
SVG waveform of G-force data over full telemetry duration. The playhead line shows `telemetryTime = currentTime - syncOffset`. As the user adjusts the offset slider, peaks shift relative to the playhead. Colors from `--t-primary` and `--t-playhead` CSS vars.

---

## player/

### `VideoPlayer.tsx`
Wraps a `<video>` element. Attaches listeners:
- `timeupdate` → `setCurrentTime`
- `loadedmetadata` → `setDuration`
- `play/pause` → `setPlaying`

Renders `<HUDLayer />` as an absolute overlay inside the same container.

### `PlaybackControls.tsx`
Below-video control bar:
- **Scrubber** (shadcn Slider): `value={[currentTime]}`. `onScrubChange` calls both `setCurrentTime(v)` **and** `video.currentTime = v` to keep them in sync (timeupdate is async).
- **Buttons**: skip ±5s, play/pause
- **Timecode display**: `formatTime(currentTime) / formatTime(duration)`
- **Speed selector**: shadcn Select, sets `video.playbackRate`

---

## overlay/

### `HUDLayer.tsx`
Main overlay compositor. Uses a 30fps tick counter (`useState` incremented by RAF) to trigger re-renders. Reads frame at `usePlaybackStore.getState().getTelemetryTime()` on each render.

Widgets are grouped by `anchor` using a `Map`. For each anchor, renders a flex container with absolute positioning using `ANCHOR_POSITIONS` from `constants.ts`.

Widget type dispatch:
- `'gauge'` → `<CircularGauge />`
- `'readout'` → `<NumericReadout />`
- `'sparkline'` → `<MiniSparkline data={getSparklineData(metric)} />`
- `'orientation'` → `<OrientationIndicator roll={frame.roll} pitch={frame.pitch} />`

`getSparklineData(metric)` slices the last 10 seconds from the timeline array.

### `CircularGauge.tsx`
SVG-based gauge with a 270° arc track and fill. The fill arc is described using SVG path `A` commands with `polarToXY()`. Three sizes (`sm/md/lg`). Glass background, drop-shadow glow on the fill arc.

### `NumericReadout.tsx`
Simple flex card with large value, unit, and label. Color from `w.color`.

### `MiniSparkline.tsx`
Canvas 2D element. Draws the data path using `beginPath/moveTo/lineTo/stroke`. No axis labels. Size: 96×32px, stretches to container width.

### `OrientationIndicator.tsx`
SVG artificial horizon. The horizon line is rotated by `roll` degrees and offset vertically by `pitch`. Orange crosshair in center. Roll value text at bottom.

---

## charts/

### `TelemetryTimeline.tsx`
Recharts `ComposedChart` with `chartData` from telemetry store. Multiple `Line` components, one per visible metric. Click handler (`onClick`) is typed `any` due to Recharts v3 API change. Click calculates `videoTime = dataTime + syncOffset` and seeks the video.

`ReferenceLine` at `telemetryTime` (playhead). Updates via subscription to `usePlaybackStore.currentTime`.

### `MetricSelector.tsx`
Row of `Switch + Label` pairs for each of the 6 chart-visible metrics. Props: `visible: Set<MetricKey>` + `onChange` callback. Purely controlled.

---

## track/

### `TrackMap3D.tsx`
Plotly `scatter3d` trace. Line trace (GPS path colored by speed or G-force), marker trace (current position red dot). 

**Performance pattern**: The full trace is only built on data change. Position updates use `window.Plotly.restyle()` to update only the marker, not the entire plot. The `plotRef` holds the DOM div after `onInitialized` callback.

Colorscale: tuples of `[fraction, hexColor][]`.

### `TrackControls.tsx`
Wrapper around `TrackMap3D` with a Speed / G-Force toggle.

---

## config/

### `HUDConfigPanel.tsx`
Lists all widgets from `useHUDStore`. Each widget row has: visibility toggle, remove button, type selector, anchor selector, max value input, size selector. "Add Widget" at bottom lets user pick metric from dropdown.

Preset buttons call `setPreset('minimal' | 'full' | 'racing' | 'clear')`.

### `ExportPanel.tsx`
Uses `useVideoExport` hook. Shows fps selector, Start/Cancel/Download states based on `status`. Also shows OBS fallback tip.

### `ThemePicker.tsx`
shadcn `DropdownMenu` with list of all 6 themes. Each shows a color swatch, name, and description. Active theme gets a filled dot indicator. Calls `useThemeStore.setTheme()`.

---

## Common Patterns

### Reading theme CSS variables in components
```tsx
// In JSX (preferred):
style={{ color: 'var(--t-primary)' }}
style={{ background: 'var(--t-process-bar)' }}

// In className (Tailwind can't interpolate CSS vars in JIT):
// Use inline style instead of text-[var(--t-primary)]
```

### Accessing store state in RAF / outside React
```typescript
const { currentTime, syncOffset } = usePlaybackStore.getState();
const frame = useTelemetryStore.getState().getFrame(telemetryTime);
```

### Adding a new sidebar panel tab
1. Add value to `UIState.rightPanelTab` union in `useUIStore.ts`
2. Add `TabsTrigger` and `TabsContent` in `AppShell.tsx`
3. Create the panel component in `src/components/config/`
