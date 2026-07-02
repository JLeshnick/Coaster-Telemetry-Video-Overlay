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
| [.claude/context/workflow.md](.claude/context/workflow.md) | Touching the wizard flow (5 steps), layout modes, or project save/load |
| [.claude/context/video-export.md](.claude/context/video-export.md) | Changing how the HUD is burned into the exported video |

> **Improvement roadmap:** see [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) at the repo root for the phased plan (Phase 1 done; Phases 2–5 pending) with checkboxes.
>
> **⚠️ Some facts below have drifted from the code.** Where this file and the `.claude/context/*` files disagree, trust the context files and the actual source. Known stale spots are flagged inline with **[STALE]**.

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
- **Plotly**: Always `import Plotly from 'plotly.js-dist-min'` — never `window.Plotly`. The `-dist-min` pre-bundled build avoids the Node `buffer`/`global` requirements of the `plotly.js` source, so **no polyfill is needed** and `vite.config.ts` is minimal (react + tailwind plugins + `@` alias only). **[STALE]** Earlier versions of this file described a mandatory `buffer` alias / `optimizeDeps.include: ['plotly.js']` / `define: { global }` / `vite-plugin-node-polyfills` setup — **none of that exists in the current `vite.config.ts`, and re-adding it can reintroduce the blank-screen bug.** Do not follow those instructions.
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

The app has **five** linear workflow steps controlled by `useUIStore.step` (see
[.claude/context/workflow.md](.claude/context/workflow.md) for the authoritative version):
1. `'start'` — landing screen (New / Load project)
2. `'upload'` — user selects video + data folder, names the project, triggers processing
3. `'sync'` — user aligns telemetry timing with video
4. `'design'` — user configures HUD widgets
5. `'export'` — user renders the final video

> **[STALE elsewhere]** Older notes in this file and `architecture.md`/`components.md`
> refer to a single `'play'` step — that has been split into `'design'` + `'export'`,
> and a `'start'` step was added.

## Do Not

- Import from `@base-ui/react` — it was removed; use shadcn/ui (`@/components/ui/`)
- Import from `@google/genai` — removed, not used
- Edit `src/components/HUDOverlay.tsx` — it was deleted and replaced by `src/components/overlay/`
- Edit `src/lib/data-processing.ts` — deleted, replaced by modular `src/lib/` files
- Use hardcoded colors like `text-cyan-400` for themed UI — use CSS vars (`var(--t-primary)`, etc.)
- Use `window.Plotly` — it doesn't exist; import `Plotly from 'plotly.js-dist-min'` directly
- Set `dragmode` inside a Plotly `scene{}` object — it's a 2D-only property; use scene defaults for 3D rotation
- ~~Remove `vite-plugin-node-polyfills`~~ — **[STALE]** this plugin is NOT installed and `plotly.js-dist-min` does not need it; ignore this rule
