# Coaster HUD Studio

A local web app for overlaying real-time telemetry data on roller coaster POV videos recorded with Ray-Ban Meta glasses. Sync your iPhone's Coaster Logger sensor data with your video and create professional-looking HUD overlays showing speed, G-forces, altitude, heart rate, orientation, and more.

---

## What It Does

1. **Upload** your POV video (MP4/MOV) and the exported data folder from the Coaster Logger iPhone app
2. **Sync** the telemetry with your video using one of three methods
3. **Overlay** real-time gauges and readouts on top of the video during playback
4. **Export** a finished video with the overlays burned in, or screen-record the result

### Supported Sensors

The app automatically detects and uses all of these if present in your data export:

| Sensor | What it shows |
|--------|--------------|
| Accelerometer | G-force (magnitude, tared to 1G baseline) |
| GPS / Location | Speed (MPH), track path for 3D map |
| Barometer | Altitude change (feet) |
| Heart Rate | BPM |
| Gyroscope | Angular velocity (degrees/sec) |
| Orientation | Roll, pitch, yaw angles |
| Gravity | Lean angle |
| Microphone | Audio level (dBFS) |
| Magnetometer | Compass heading |

---

## Prerequisites

You need the following installed on your computer before starting:

### 1. Node.js (v18 or newer)

Node.js is the JavaScript runtime that powers the app. If you don't have it:

1. Go to [https://nodejs.org](https://nodejs.org)
2. Download the **LTS** version (the one labeled "Recommended For Most Users")
3. Run the installer — accept all defaults
4. Verify it worked by opening a terminal and typing: `node --version`
   - You should see something like `v20.11.0`

### 2. Git (optional but recommended)

Git lets you keep the project updated. Download from [https://git-scm.com](https://git-scm.com).

### 3. A terminal / command prompt

- **Windows**: Press `Win + R`, type `cmd`, press Enter. Or use Windows Terminal / PowerShell.
- **Mac**: Press `Cmd + Space`, type `Terminal`, press Enter.

---

## Installation

### Step 1: Get the project files

If you have Git:
```bash
git clone https://github.com/YOUR-USERNAME/Coaster-Telemetry-Video-Overlay.git
cd Coaster-Telemetry-Video-Overlay
```

Or download the ZIP from GitHub and extract it, then open a terminal in that folder.

### Step 2: Install dependencies

In your terminal, inside the project folder, run:
```bash
npm install
```

This downloads all the required packages (React, charting libraries, etc.). It may take 1–2 minutes.

### Step 3: Start the app

```bash
npm run dev
```

You should see output like:
```
VITE v6.x  ready in 1094 ms
➜  Local:   http://localhost:3000/
```

Open your browser and go to **http://localhost:3000**. The app is now running.

> **To stop the app**, press `Ctrl + C` in the terminal.

---

## How to Use

### Step 1: Prepare Your Files

**Video:**
- Record your ride on your Ray-Ban Meta glasses
- Transfer the `.MOV` file to your computer

**Telemetry data:**
- Open the **Coaster Logger** app on your iPhone after the ride
- Export the recording — this creates a folder containing many CSV files (Accelerometer.csv, Location.csv, etc.)
- Transfer that entire folder to your computer

### Step 2: Upload

1. Open the app at `http://localhost:3000`
2. In the **Upload** screen:
   - Drag & drop (or click) the **video zone** to select your `.MOV`/`.MP4` file
   - Drag & drop (or click) the **data folder zone** to select your entire Coaster Logger export folder
3. The app will show a checklist of detected sensor files — green = found, gray = not found
   - **Accelerometer** and **Location** are required; all others are optional
4. Click **Load & Process** — this parses all CSV files and builds the telemetry timeline (~5–15 seconds)

### Step 3: Sync

This is where you align the telemetry timeline with the video. They start at different times, so you need to set the offset between them.

You have three methods (tabs in the sync panel):

#### Method A: Offset Slider (simplest)
- Drag the slider left or right to shift the telemetry relative to the video
- The waveform preview at the top shows the G-force trace — watch for peaks aligning with moments in the video
- Use `[` and `]` keys to nudge ±0.05 seconds, hold `Shift` for ±0.5 seconds

#### Method B: Point Sync (most accurate)
1. Play the video and pause at a recognizable moment with a known sensor response — for example, **pause at the very top of the lift hill**
2. Click **"Capture current video time"** to mark that video timestamp
3. Look at the chart below — click on the **highest altitude point** in the telemetry
4. The app calculates the exact offset and shows a preview
5. Click **Apply Sync**

#### Method C: Auto-Detect
- Click **Detect Key Moments** — the app finds the first major G-spike and the altitude peak in the data
- Pause your video at the matching moment, then click **Apply** next to the suggestion

Once synced, click **Done →** in the top-right corner of the sync panel.

### Step 4: Configure HUD Overlay

In the **Play** view, use the right sidebar:

#### HUD Tab
- **Presets**: Choose Minimal (speed + G), Full (all sensors), or Racing (speed + G + lean angle)
- **Active Widgets**: For each widget you can:
  - Toggle visibility (eye icon)
  - Change type: Circular Gauge / Numeric Readout / Sparkline / Artificial Horizon
  - Change position: 9-position grid (top-left, top-center, top-right, etc.)
  - Set the maximum value for the gauge scale
  - Set size (S / M / L)
- **Add Widget**: Pick any metric and add it to the overlay

#### Track Tab
- 3D map of the GPS track colored by speed or G-force
- The red dot follows your current video position

#### Export Tab
- Render the video with overlays burned in as a WebM file
- Choose frame rate (24/30/60 fps)
- Click **Start Export** — a progress bar shows rendering progress
- When done, click **Download Video** to save the file

> **Alternative to export**: Open OBS Studio or your OS screen recorder, set the capture area to the browser window showing the video, and record during playback for a real-time capture.

### Step 5: Playback Controls

- **Space**: Play / Pause
- **← →**: Seek backward / forward 1 second
- **Shift + ← →**: Seek 5 seconds
- **[ ]**: Nudge sync offset ±0.05s
- **Shift + [ ]**: Nudge sync offset ±0.5s
- **Speed selector**: Change playback speed (0.25x – 2x)

---

## Themes

Click the **palette icon** in the top-right to choose a color theme:

| Theme | Description |
|-------|------------|
| **Cyber** | Default — cyan & purple on near-black |
| **Neon** | Lime green racing style |
| **Racing** | Orange & red sports theme |
| **Ice** | Cool sky blue on dark navy |
| **Void** | Minimal white on pure black |
| **Amber** | Warm gold on dark background |

The theme is saved automatically and remembered on next visit.

---

## Troubleshooting

**"Missing required files" error**
- Make sure you selected the entire exported folder, not individual files
- The app needs at least `Accelerometer.csv` and `Location.csv`

**Telemetry seems out of sync**
- Use the sync panel — try Point Sync for best accuracy
- Common pattern: pause video right at the bottom of the first drop (high G), then click the matching spike in the G-force chart

**Video won't load**
- Make sure the file is MP4, MOV, or WebM
- MOV files from Ray-Ban glasses work fine in Chrome and Edge

**3D track map is empty**
- GPS data requires `Location.csv` in your export
- Make sure location permissions were enabled in Coaster Logger during recording

**Export takes very long**
- Frame-by-frame rendering is slow by design (the browser processes each frame)
- A 2-minute ride at 30fps = ~3,600 frames ≈ 5–10 minutes render time
- Consider screen recording with OBS as a faster alternative

**App won't start**
- Make sure Node.js is installed: `node --version`
- Re-run `npm install` if you see "Cannot find module" errors
- Try a different port: `npm run dev -- --port 3001`

---

## Project Structure (for developers)

```
src/
├── App.tsx                    # Thin shell — just mounts AppShell
├── stores/                    # Zustand state management
│   ├── useProjectStore.ts     # Video file, detected CSVs, loading state
│   ├── useTelemetryStore.ts   # Processed telemetry data & timeline
│   ├── usePlaybackStore.ts    # Video time, sync offset, playing state
│   ├── useHUDStore.ts         # Widget configs and presets
│   ├── useUIStore.ts          # Workflow step, panel tabs
│   └── useThemeStore.ts       # Active color theme
├── lib/                       # Pure logic (no React)
│   ├── types.ts               # TypeScript interfaces
│   ├── constants.ts           # Metric definitions, theme defaults
│   ├── csv-parser.ts          # PapaParse wrapper with column normalization
│   ├── file-detection.ts      # Auto-detect sensor files from filenames
│   ├── metrics.ts             # Sensor-specific math (G-force, lean angle, etc.)
│   ├── interpolation.ts       # Merge all sensors to 10Hz unified timeline
│   ├── data-pipeline.ts       # Orchestrates the full CSV → timeline pipeline
│   └── sync-helpers.ts        # Peak detection for auto-sync
├── components/
│   ├── layout/                # AppShell, Header, StatusBar
│   ├── upload/                # UploadPanel, FileDetector
│   ├── sync/                  # SyncPanel, OffsetSlider, PointSyncTool, AutoSyncTool
│   ├── player/                # VideoPlayer, PlaybackControls
│   ├── overlay/               # HUDLayer + all widget types
│   ├── charts/                # TelemetryTimeline, MetricSelector
│   ├── track/                 # TrackMap3D, TrackControls
│   ├── config/                # HUDConfigPanel, ExportPanel, ThemePicker
│   └── ui/                    # shadcn/ui primitives
└── hooks/
    ├── useAnimationFrame.ts   # RAF loop
    ├── useKeyboardShortcuts.ts
    └── useVideoExport.ts      # MediaRecorder-based video export
```

---

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| React 19 + TypeScript | UI framework |
| Vite | Development server & bundler |
| Tailwind CSS v4 | Styling |
| shadcn/ui | UI component primitives |
| Zustand | State management |
| Recharts | 2D telemetry charts |
| Plotly.js | 3D GPS track visualization |
| PapaParse | CSV file parsing |
| Lucide React | Icons |

---

## License

MIT
