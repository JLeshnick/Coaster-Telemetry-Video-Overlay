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
- **Sensor data**: Coaster Logger iOS app exports ~20 CSV files; app uses 10 of them
- **WatchLocation preferred**: `file-detection.ts` picks `WatchLocation.csv` over `Location.csv` — Apple Watch GPS runs at ~3 Hz vs iPhone ~1 Hz
- **WatchLocation time bug**: Coaster Logger exports `seconds_elapsed` as nanosecond Unix timestamps in WatchLocation. `csv-parser.ts` detects values > 1e12 and converts them
- **Telemetry timeline**: All sensors are interpolated to a unified 10Hz array (`TelemetryFrame[]`)
- **Sync offset**: `telemetryTime = videoCurrentTime - syncOffset` (stored in `usePlaybackStore`)
- **Plotly polyfill**: `buffer` npm package + `resolve.alias` maps `buffer/` → the buffer package. `optimizeDeps.include: ['plotly.js']` forces esbuild pre-bundling which handles Plotly's CommonJS. `define: { global: 'globalThis' }` covers any remaining global refs. Always `import Plotly from 'plotly.js'` — never `window.Plotly`. Do NOT use `vite-plugin-node-polyfills` — it causes a blank-screen runtime error.
- **Themes**: 7 themes (Cyber, Neon, Racing, Ice, Void, Amber, Light) via CSS `--t-*` vars on `[data-theme]`; shadcn dark tokens activated by `class="dark"` added in `main.tsx`
- **3D track**: Collapsible panel below the telemetry chart (click `▼ 3D Track Map` header)

## Key Entry Points

- `src/App.tsx` — thin shell, just renders `<AppShell />`
- `src/components/layout/AppShell.tsx` — workflow state machine (upload → sync → play) + overall layout
- `src/lib/data-pipeline.ts` — main orchestrator for CSV → telemetry pipeline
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
- Use `window.Plotly` — it doesn't exist; import `Plotly from 'plotly.js'` directly
- Remove `vite-plugin-node-polyfills` from vite.config.ts — Plotly requires it for `buffer`/`process`
