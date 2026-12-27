# Coaster HUD Studio

Coaster HUD Studio is a client-side web application for overlaying roller coaster telemetry on POV videos. It pairs with **Coaster Logger** / Sensor Logger CSV exports, syncs the ride timeline to the video, and renders customizable HUD overlays for speed, G-forces, altitude, heart rate, orientation, track maps, and more.

The live app is published on GitHub Pages:

**https://jleshnick.github.io/Coaster-Telemetry-Video-Overlay/**

---

## Key Features

1. **Sensor fusion**: Combines accelerometer, orientation quaternions, GPS, and barometer readings into fused speed, directional G-forces, and a 3D track.
2. **Dual GPS merging**: Aligns watch GPS (`WatchLocation.csv`) with phone GPS (`Location.csv`) using epoch timestamps.
3. **Five-step workflow**: Start → Upload → Sync → Design → Export.
4. **Project persistence**: Saves HUD layouts, file handles, and offsets in IndexedDB and `localStorage`.
5. **Themes and glass overlays**: Multiple color themes plus canvas glassmorphism for preview and export.

---

## Supported Sensors & Derived Metrics

| File Name / Sensor | Derived Metric / Output | Notes |
|:---|:---|:---|
| `Accelerometer.csv` / `G_force_processed_data.csv` | Total and directional G-forces | Processed G-force CSVs are used directly when present |
| `Location.csv` / `WatchLocation.csv` | Speed, altitude, 3D/2D track | Watch GPS is preferred; phone GPS is merged when both exist |
| `Barometer.csv` / `Height_processed_data.csv` | Relative altitude (ft) | Foot-denominated processed height files are detected from header units |
| `Orientation.csv` | Pitch, roll, yaw | Quaternion hemisphere alignment is applied when averaging |
| `Speed_processed_data.csv` | Speed | Used when a processed speed export is present |
| `Inversions_processed_data.csv` | Bank angle | Negative deflection is preserved through smoothing |
| `Jerk_processed_data.csv` | Jerk | |
| `Energy_processed_data.csv` | Kinetic / potential energy | Fallback energy uses SI units |
| `Gravity.csv` | Lean angle | |
| `HeartRate.csv` | BPM | |
| `Gyroscope.csv` | Angular velocity | |
| `Magnetometer.csv` | Compass heading | |
| `Microphone.csv` | Ambient audio (dBFS) | |

A dataset can proceed with either raw `accelerometer` + `location` files or a processed combination such as `speed` + `barometer`.

---

## Browser Requirements

- **Chrome or Edge** are recommended. Folder picking uses the File System Access API (`showDirectoryPicker` / `showOpenFilePicker`). Firefox and Safari fall back to `<input type="file">` where possible, and project video handles may not persist across reloads.
- **Video export** uses `@ffmpeg/ffmpeg` (WebAssembly). Multi-threaded export needs `SharedArrayBuffer`, which requires Cross-Origin Isolation headers. The Vite dev server sends those headers. GitHub Pages cannot set COOP/COEP, so production Pages builds fall back to the single-threaded ffmpeg core. Export still works; it is slower.
- Large POV files are encoded entirely in the browser. Keep the tab focused during export.

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 22 or newer
- [Git](https://git-scm.com/)

### Installation

```bash
git clone https://github.com/jleshnick/Coaster-Telemetry-Video-Overlay.git
cd Coaster-Telemetry-Video-Overlay
npm install
```

### Run locally

```bash
npm run dev
```

Open **http://localhost:3000**. The dev server binds to localhost by default. Pass `--host` only when you intentionally need LAN access.

### Other scripts

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

Optional Coaster Logger ride benchmarks read dataset folders from `COASTER_LOGGER_DATA_DIR` (or a CLI path for `npm run benchmark:telemetry`). They are skipped when that directory is not present.

---

## Workflow

### 1. Start
Create a new project or reload a saved IndexedDB project.

### 2. Upload
Select a POV video and a Coaster Logger CSV folder. Enter a project name and process the files in a Web Worker.

### 3. Sync
Align telemetry with the video (`telemetryTime = videoCurrentTime - syncOffset`) using the offset slider, point sync, or auto peak detection.

### 4. Design
Choose Docked, Freeform, or Grid layout and configure HUD widgets.

### 5. Export
Render frames to canvas and encode MP4 (H.264 + AAC) or WebM (VP9 + Opus) with ffmpeg.wasm.

---

## Keyboard Shortcuts

- **Space**: Play / Pause
- **Left / Right Arrow**: Seek ±1 second (`Shift` for ±5 seconds)
- **`[` / `]`**: Nudge sync offset by ±0.05 seconds (`Shift` for ±0.5 seconds)

---

## Directory Structure

```
src/
├── App.tsx
├── main.tsx
├── components/          # Upload, sync, player, overlay, charts, track, config
├── hooks/useVideoExport.ts
├── stores/              # Zustand stores
└── lib/                 # CSV parsing, fusion, interpolation, HUD canvas renderer
docs/                    # Planning notes and architecture context
```

---

## License

[MIT](LICENSE)
