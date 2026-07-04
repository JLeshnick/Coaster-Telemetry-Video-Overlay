# Coaster HUD Studio

Coaster HUD Studio is a desktop and web application for overlaying real-time telemetry data on roller coaster POV videos. Primarily built to pair with records from Ray-Ban Meta glasses and iPhone's **Coaster Logger** sensor exports, it syncs data and builds visual overlays showing speed, G-forces, altitude, heart rate, orientation, track maps, and more.

It runs locally as a cross-platform desktop application powered by **Electron** and **React**, but also supports a fallback browser-only mode.

---

## Key Features

1. **Robust Sensor Fusion**: Merges high-frequency (100Hz) accelerometer data and AHRS orientation quaternions (`Orientation.csv`) with location readings (GPS) and barometric altitude. This calculates highly accurate fused velocities, directional G-forces (lateral, longitudinal, vertical), and smooth 3D tracking.
2. **Dual-GPS Source Merging**: Automatically aligns and merges high-density watch GPS telemetry (`WatchLocation.csv`) with secondary phone GPS data (`Location.csv`), correcting timing offsets using epoch timestamps.
3. **Interactive 5-Step Workflow**: Uses a wizard-based project interface:
   - **Start**: Create a new project or reload a saved configuration.
   - **Upload**: Drop your video and Coaster Logger CSV directory. Auto-detects and validates compatibility using web workers to keep the UI fluid.
   - **Sync**: Align the timeline offset via numerical offset tuning, point sync (matching peaks), or automatic spike detection.
   - **Design**: Choose from 3 layout modes (Docked, Freeform, Grid). Position, scale, and configure HUD widgets.
   - **Export**: Render final results via a deterministic, background-safe frame stepper. Supports MP4/H.264 exports with audio (via `@ffmpeg/ffmpeg`) or fast WebM captures.
4. **Project Persistence**: Automatically saves project profiles—including custom HUD layouts, file reference handles, and offset configs—locally using IndexedDB and `localStorage`.
5. **Vibrant Themes & Custom Aesthetics**: Supports 11 custom color themes, precise widget sizing, dynamic plots, and realistic glassmorphic card overlays which render backdrop blur on final video exports.

---

## Supported Sensors & Derived Metrics

The app automatically parses and fuses these files if found in your Coaster Logger folder:

| File Name / Sensor | Derived Metric / Output | Notes |
|:---|:---|:---|
| `Accelerometer.csv` | Total and directional G-forces | magnitude tared to 1G baseline, 21-pt moving average |
| `Location.csv` / `WatchLocation.csv` | Speed, Altitude, 3D/2D track | Fuses watch/phone GPS sources, rejects outliers (>100 m/s) |
| `Barometer.csv` / `WatchBarometer.csv` | Relative altitude change (ft) | Constrains vertical velocity drift during drops |
| `Orientation.csv` | Pitch, Roll, Yaw (Euler angles & Quaternions) | Fused to rotate accelerometer to world frame |
| `Gravity.csv` | Lean angle (degrees) | Derived from lateral gravity vector |
| `HeartRate.csv` | BPM | Heart rate tracker (filtered at zero) |
| `Gyroscope.csv` | Angular velocity (degrees/sec) | Captures structural spin rates |
| `Magnetometer.csv` | Compass heading (degrees) | Compass/bearing calculation |
| `Microphone.csv` | Ambient audio level (dBFS) | Audio scale visualization |

---

## Getting Started

### Option A: Standalone Desktop App (Recommended / Easiest)
If you want to run Coaster HUD Studio instantly without editing code or using the terminal, you can download a pre-packaged installer:

1. Go to the [Coaster-Telemetry-Video-Overlay Releases page](https://github.com/jleshnick/Coaster-Telemetry-Video-Overlay/releases) on GitHub.
2. Download the installer for your operating system:
   - **macOS**: Download the `.dmg` or `.zip` file.
   - **Windows**: Download the `.exe` installer.
3. Install and launch:
   - **macOS**: Open the `.dmg` and drag Coaster HUD Studio to your Applications folder.
   - **Windows**: Run the `.exe` file and follow the onscreen setup prompts.

The packaged app automatically checks for and applies new updates on startup.

---

### Option B: Developer Setup (Running from Source)

#### Prerequisites
To run the project from source, you need [Node.js](https://nodejs.org/) (v18 or newer) and [Git](https://git-scm.com/) installed on your computer.

#### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/jleshnick/Coaster-Telemetry-Video-Overlay.git
   cd Coaster-Telemetry-Video-Overlay
   ```
2. Install the package dependencies:
   ```bash
   npm install
   ```

---

## How to Run & Build

Coaster HUD Studio can be run in desktop development mode, previewed inside standard web browsers, or compiled into standalone executables.

### 1. Run Electron Desktop (Recommended)
Launches the application inside the native desktop app shell with hot-reloading support:
```bash
npm run dev
# or
npm run dev:electron
```

### 2. Run in standard Web Browser
Runs a local development server for testing in Chrome, Edge, Safari, etc:
```bash
npm run dev:web
```
Access the interface at **`http://localhost:3000`**. Note that desktop-specific APIs (like local file handle persistence) automatically fallback to browser file downloads in this environment.

### 3. Compile Standalone Desktop App (Local Package)
Builds the production-ready application bundle and packages it as a local desktop executable under the `release/` directory:
```bash
npm run pack:electron
```
* **macOS output**: `./release/mac-arm64/Coaster-HUD-Studio.app` (or `./release/mac/`)
* **Windows output**: `./release/win-unpacked/Coaster-HUD-Studio.exe`

---

## Interactive Wizard Steps

### Step 1: Start Screen
Choose **New Project** to reset configuration states or select **Load Project** to reload a previously saved session.

### Step 2: Upload Files
Drag and drop your video file (`.mov`, `.mp4`) and the Coaster Logger data folder. The app detects available sensors. Enter a **Project Name** and click **Load & Process**. The pipeline processes the CSVs in a separate Web Worker thread.

### Step 3: Synchronization
Sync the video playback with your telemetry logs. Offset formula: `telemetryTime = videoCurrentTime - syncOffset`.
* **Offset Slider**: Scrub manually. Adjust with keyboard hotkeys: `[` and `]` for ±0.05 seconds (hold `Shift` for ±0.5s).
* **Point Sync**: Pause the video at a distinct moment (like the top of the lift hill), click "Capture video time", select the corresponding telemetry peak on the chart, and click "Apply Sync".
* **Auto-Detect**: Scans accelerometer and altitude arrays for key peaks and automatically matches them to your paused frame.

### Step 4: Design HUD Configurator
Configure your dashboard overlays.
* **Layout Modes**:
  - `docked`: Widgets snap to 9 default screen anchors over the video container.
  - `freeform` / `grid`: Move, arrange, and scale widgets freely on a customized canvas size (e.g. 1920x1080).
* **Widgets**: Speed gauge, G-Force circle, Pitch/Roll orientation visualizer, heart rate readout, dynamic sparklines, audio level cards, 2D track map, or customizable text labels.
* **Resizing & Metrics**: Drag bounding boxes to resize. Configure maximum thresholds and choose custom metrics for graphing.

### Step 5: Export Panel
Burn the configured HUD layout onto your video:
* **Deterministic Render**: Steps through frames individually (e.g. `n/fps`), ensuring frame-accuracy and preventing timing corruption if the app runs in the background.
* **Output Format**: Export high-quality MP4/H.264 files with integrated stereo audio using `@ffmpeg/ffmpeg` (runs locally in browser/desktop WASM) or fast WebM captures.
* **Canvas Settings**: Adjust video resolution and bitrate limits directly in the export pane.

---

## Keyboard Shortcuts

While in the playback, design, or export steps, you can use these shortcuts:
* **Space**: Play / Pause
* **Left / Right Arrow (`←` / `→`)**: Seek backward/forward 1 second (hold `Shift` for 5 seconds)
* **`[` / `]`**: Nudge telemetry sync offset by ±0.05 seconds (hold `Shift` for ±0.5 seconds)

---

## Aesthetic Themes

Change colors via the settings panel palette icon. Available presets:
* **Cyber**: Cyan and purple on near-black (Default)
* **Neon**: High-contrast lime green racing theme
* **Racing**: Energetic orange and red sports styling
* **Ice**: Soft sky blue on deep navy
* **Void**: Minimalist white text on pure black background
* **Amber**: Warm golden scales
* **Synthwave**: Retro 80s pink, neon blue, and deep purple
* **Dracula**: Classic gothic teal, pink, and dark grey styling
* **Forest**: Natural deep green and sage highlights
* **Midnight**: Clean deep blue accents
* **Light**: Standard high-visibility light mode

---

## Directory Structure

```
src/
├── main-electron.cjs       # Electron main process entry point & auto-updater
├── preload.cjs             # Secure electron context isolation bridge
├── App.tsx                 # App entry point, mounts the main shell
├── index.css               # Core styling, animations, and variables for 11 themes
├── main.tsx                # React renderer bootstrapping
├── components/             # React View Components
│   ├── layout/             # AppShell, Header, WizardSidebar, StatusBar, KeyboardHelp
│   ├── upload/             # StartScreen, UploadPanel, FileDetector
│   ├── sync/               # SyncPanel, OffsetSlider, PointSyncTool, AutoSyncTool
│   ├── player/             # VideoPlayer, PlaybackControls
│   ├── overlay/            # HUDLayer (drag, resize hooks) and Gauge/Readout widgets
│   ├── charts/             # TelemetryTimeline, MetricSelector
│   ├── track/              # TrackMap3D, TrackControls, full-screen map modal
│   ├── config/             # HUDConfigPanel, ProjectModal, ExportPanel, ThemePicker
│   └── ui/                 # Accessible Radix primitives and shadcn primitives
├── hooks/                  # Custom React Hooks
│   ├── useVideoExport.ts   # Main deterministic canvas/ffmpeg export runner
│   ├── useWidgetInteraction.ts # Drag, scale, aspect-ratio constraint logic
│   └── useKeyboardShortcuts.ts
├── stores/                 # Zustand State Stores
│   ├── useProjectStore.ts  # Video file metadata, file handles, loading pipeline state
│   ├── useTelemetryStore.ts # Cleaned data, fused sensor logs, chart points
│   ├── usePlaybackStore.ts # Current playhead, offsets, trim ranges, speed multiplier
│   ├── useHUDStore.ts      # Active HUD widgets array, sizing, layout styles
│   ├── useUIStore.ts       # Active wizard step navigation
│   └── useThemeStore.ts    # Applied aesthetic theme configuration
└── lib/                    # Non-UI Data & Processing Utilities
    ├── types.ts            # Core TypeScript interface definitions
    ├── constants.ts        # Baseline constants, metrics configs, default widget layouts
    ├── db.ts               # IndexedDB save/load setup
    ├── file-detection.ts   # Filename checks for sensor categorizations
    ├── csv-parser.ts       # Columns normalizer and watch microsecond time fixer
    ├── metrics.ts          # Core math (dBFS calculations, raw G averages, conversions)
    ├── sensor-fusion.ts    # Quaternion world-frame integrations, complementary filters
    ├── interpolation.ts    # Merging multiple timelines into a single 10Hz array
    ├── data-pipeline.ts    # Pipeline orchestrator
    ├── pipeline.worker.ts  # Web Worker thread for data processing
    ├── hud-render.ts       # Unified Canvas 2D engine (renders widgets & glass blur)
    ├── quaternion.ts       # Quaternion rotation calculations
    └── sync-helpers.ts     # Telemetry peak detection heuristics
```

---

## Developer Release Process

GitHub Releases are automated via CI/CD when publishing updates to production.

1. Set the new version in the `version` field of [package.json](package.json).
2. Commit and push the package change to the `main` branch.
3. Tag the commit with your target version and push it:
   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```
4. The GitHub Actions CI pipeline (`.github/workflows/release.yml`) builds `.dmg`, `.zip`, and `.exe` binaries, and creates a Draft Release on GitHub.
5. Review, write release notes, and publish. Packaged installations will auto-detect the update next time they launch.

---

## License

[MIT](LICENSE)

