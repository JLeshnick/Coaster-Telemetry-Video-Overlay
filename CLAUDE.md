# Coaster HUD Studio — Claude Context

This is the project root for Coaster HUD Studio, a React/TypeScript SPA that overlays roller coaster telemetry data on POV videos.

## Quick Reference

Before making changes, read the relevant context file:

| Context File | Read When... |
|---|---|
| [.claude/context/architecture.md](.claude/context/architecture.md) | Starting any new work — understand the full structure |
| [.claude/context/data-pipeline.md](.claude/context/data-pipeline.md) | Changing how sensor data is parsed, processed, or merged |
| [.claude/context/stores.md](.claude/context/stores.md) | Touching state management or adding new state |
| [.claude/context/components.md](.claude/context/components.md) | Adding or modifying UI components |
| [.claude/context/theming.md](.claude/context/theming.md) | Changing colors, themes, or visual styling |

## Essential Facts

- **Tech stack**: React 19, Vite, TypeScript, Tailwind CSS v4, Zustand, Recharts, Plotly.js, PapaParse, shadcn/ui
- **No backend** — 100% client-side SPA; all file processing happens in the browser
- **Dev server**: `npm run dev` → http://localhost:3000
- **Type check**: `npm run lint` (runs `tsc --noEmit`)
- **Path alias**: `@/` maps to `src/` (configured in `tsconfig.json` and `vite.config.ts`)
- **Sensor data**: Coaster Logger iOS app exports ~20 CSV files; app uses 11 of them (including both GPS files)
- **Sensor fusion**: `sensor-fusion.ts` integrates 100Hz accelerometer data (rotated to world-frame via iOS AHRS quaternions from Orientation.csv) to derive accurate speed. GPS alone at 1Hz underreports by ~50% on fast coasters. Key features: adaptive complementary filter (lower GPS trust at high speed), 2Hz LP filter for vibration rejection, barometer vertical constraint, energy ceiling/floor from altitude (prevents physics violations), descent detection (reduces GPS trust during drops when GPS lags), friction-decay cap during GPS gaps. Energy floor only applies during active descents — disabled on brake runs.
- **Dual GPS merging**: `file-detection.ts` detects `WatchLocation.csv` as `location` (primary, ~3 Hz) AND `Location.csv` as `locationPhone` (secondary, ~1 Hz). `data-pipeline.ts` time-aligns both using `epochSeconds` from each `ParsedCSV`, then merges + deduplicates before calling `processLocation` once. This gives a denser, more accurate GPS track.
- **WatchLocation mixed-format bug**: WatchLocation.csv has rows in two formats — Type A with nanosecond `seconds_elapsed` and Type B with pre-converted seconds. `csv-parser.ts` detects this **per-row** (not globally) so only Type A rows are divided by 1e9. The global-min approach caused all pre-converted rows to collapse to t≈0.
- **Cross-sensor timing**: `csv-parser.ts` preserves original `seconds_elapsed` values (relative to the common recording start button press) for non-nanosecond sensors. Do NOT independently zero each sensor file — that loses cross-sensor alignment.
- **Timeline duration**: `interpolation.ts` uses the full telemetry duration (not video duration). The video may be shorter or longer than the telemetry; the sync offset handles alignment. Truncating to video length would discard ride data.
- **GPS track smoothing**: When sensor fusion is unavailable, `interpolation.ts` applies outlier rejection (>100 m/s implied speed), Gaussian smoothing (sigma=2.5 on X/Y/Z), and proximity dedup (>0.5m) to `trackPoints`. When sensor fusion IS available, fused positions (100Hz, already smooth) are used directly for the 3D track.
- **Telemetry timeline**: All sensors are interpolated to a unified 10Hz array (`TelemetryFrame[]`)
- **Directional g-forces**: `sensor-fusion.ts` decomposes world-frame acceleration into lateral G (side-to-side), longitudinal G (braking/acceleration), and vertical G (airtime/positive-G). Available as `lateralG`, `longitudinalG`, `verticalG` in TelemetryFrame.
- **Sync offset**: `telemetryTime = videoCurrentTime - syncOffset` (stored in `usePlaybackStore`)
- **Portrait video support**: `VideoPlayer` uses an `inline-block` container (no fixed aspect ratio) so the container shrinks to the video's natural rendered size. `HUDLayer absolute inset-0` then covers exactly the video — no black bars for any orientation.
- **Plotly polyfill**: `buffer` npm package + `resolve.alias` maps `buffer/` → the buffer package. `optimizeDeps.include: ['plotly.js']` forces esbuild pre-bundling. `define: { global: 'globalThis' }` covers any remaining global refs. Always `import Plotly from 'plotly.js-dist-min'` — never `window.Plotly`. Do NOT use `vite-plugin-node-polyfills` — it causes a blank-screen runtime error.
- **3D track rotation**: Do NOT add `dragmode` inside `scene{}` — it's a 2D layout property and causes glitches. Plotly 3D supports orbit drag natively. Only call `Plotly.restyle()` when the closest GPS index changes (not every RAF frame) to avoid fighting user drags.
- **Themes**: 7 themes (Cyber, Neon, Racing, Ice, Void, Amber, Light) via CSS `--t-*` vars on `[data-theme]`; shadcn dark tokens activated by `class="dark"` added in `main.tsx`
- **3D track**: Collapsible panel (h-80) below telemetry chart with "Expand ↗" button → opens `fixed inset-0 z-50` full-screen modal with `<TrackControls fullHeight />`

## Key Entry Points

- `src/App.tsx` — thin shell, just renders `<AppShell />`
- `src/components/layout/AppShell.tsx` — workflow state machine (upload → sync → play) + overall layout
- `src/lib/data-pipeline.ts` — main orchestrator for CSV → telemetry pipeline
- `src/lib/sensor-fusion.ts` — IMU sensor fusion algorithm (accel + orientation + GPS → accurate speed)
- `src/lib/quaternion.ts` — quaternion math utilities (rotation, SLERP, conjugate)
- `src/stores/` — all 6 Zustand stores

## Workflow Steps

The app has three linear workflow steps controlled by `useUIStore.step`:
1. `'upload'` — user selects video + data folder, triggers processing
2. `'sync'` — user aligns telemetry timing with video
3. `'play'` — video playback with live HUD overlay + config panels

## Do Not

- Import from `@base-ui/react` — it was removed; use shadcn/ui (`@/components/ui/`)
- Import from `@google/genai` — removed, not used
- Edit `src/components/HUDOverlay.tsx` — it was deleted and replaced by `src/components/overlay/`
- Edit `src/lib/data-processing.ts` — deleted, replaced by modular `src/lib/` files
- Use hardcoded colors like `text-cyan-400` for themed UI — use CSS vars (`var(--t-primary)`, etc.)
- Use `window.Plotly` — it doesn't exist; import `Plotly from 'plotly.js-dist-min'` directly
- Set `dragmode` inside a Plotly `scene{}` object — it's a 2D-only property; use scene defaults for 3D rotation
- Remove `vite-plugin-node-polyfills` from vite.config.ts — Plotly requires it for `buffer`/`process`
