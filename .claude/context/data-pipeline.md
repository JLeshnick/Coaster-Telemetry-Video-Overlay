# Data Pipeline

## Overview

CSV files → parsed rows → sensor-specific processing → merge/interpolation → unified 10Hz timeline

Entry point: `src/lib/data-pipeline.ts` → `runPipeline(detectedFiles, videoDuration?, onProgress?)`

Called from: `src/components/upload/UploadPanel.tsx` in `handleProcess()`

## Input

`DetectedFile[]` — array of `{ sensor: SensorType, file: File }` pairs from `file-detection.ts`.

## Pipeline Stages

### Stage 1: File Detection (`src/lib/file-detection.ts`)

Matches `File` objects to sensor types using filename patterns. Both Watch and Phone GPS files are detected separately so the pipeline can merge them.

| File | Sensor type | Notes |
|------|-------------|-------|
| `WatchLocation.csv` | `location` (primary) | ~3 Hz, preferred |
| `Location.csv` | `locationPhone` (secondary) | ~1 Hz, merged with Watch when both present |
| `WatchBarometer.csv` | `barometer` | preferred |
| `Barometer.csv` | `barometer` | fallback |
| `Accelerometer.csv` | `accelerometer` | |
| `HeartRate.csv` | `heartRate` | |
| `Gyroscope.csv` | `gyroscope` | |
| `Orientation.csv` | `orientation` | |
| `Gravity.csv` | `gravity` | |
| `Microphone.csv` | `microphone` | |
| `Magnetometer.csv` | `magnetometer` | |

Skips `AccelerometerUncalibrated`, `GyroscopeUncalibrated`, etc.

**Duplicate file guard**: If `location` and `locationPhone` both resolve to the same file (WatchLocation absent), `locationPhone` is dropped before the pipeline runs.

**Required**: `accelerometer`, `location`  
**Optional**: `locationPhone`, `barometer`, `heartRate`, `gyroscope`, `orientation`, `gravity`, `microphone`, `magnetometer`

### Stage 2: CSV Parsing (`src/lib/csv-parser.ts`)

Uses PapaParse with `{ header: true, dynamicTyping: true, skipEmptyLines: true }`.

**Column normalization**: Strips special chars, lowercases, applies alias map:
- `secondselapsed` / `elapsed` / `loggingtime` → `seconds_elapsed`
- `accelerationx` / `x` → `x`, etc.
- `course` → `bearing` (WatchLocation uses "course" for heading)
- `latitude` → `latitude`, `speed` → `speed`, `bpm` → `bpm`, etc.

**Time extraction — per-row nanosecond detection (WatchLocation mixed-format fix)**:

WatchLocation.csv exports rows in two formats mixed together:
- **Type A**: `seconds_elapsed` is a nanosecond Unix timestamp (~1.78e18)
- **Type B**: `seconds_elapsed` is already an elapsed-seconds float (e.g., 22.9, 40.5)

The parser does a **per-row** check: if `|seconds_elapsed| >= 1e12` → nanosecond, else already-converted. Only Type A rows are divided by 1e9 and anchored to the minimum nanosecond timestamp. Type B rows are left unchanged. This prevents the global-min trick from squishing all Type B rows to t≈0.

For Location.csv (non-nanosecond `seconds_elapsed`): the first row's value is subtracted from all rows to normalize to 0.

**`epochSeconds`** (new): every `ParsedCSV` now returns `epochSeconds: number | null` — the Unix time (seconds) at which `t=0` occurs in this file. Used to time-align two GPS sources:
- Nanosecond files: `epochSeconds = minNano / 1e9`
- Pre-converted files with a `time` column: `epochSeconds = firstRow.time / 1e9`

**Row deduplication**: After sorting by time, rows within 1ms of each other are collapsed (handles float imprecision from the two-format merge).

**Output**: `RawRow[]` where every row has `seconds_elapsed: number` plus sensor-specific normalized fields.

### Stage 2b: GPS Source Merging (`src/lib/data-pipeline.ts`)

When both `location` (Watch) and `locationPhone` (Phone) are available:

1. **Time-align**: compute `delta = phoneEpoch - watchEpoch` from each file's `epochSeconds`.  
   Shift all phone rows: `seconds_elapsed += delta`. Without this, ~2s of misalignment causes 40m+ GPS errors that appear as zig-zags.
2. **Merge + dedup**: concatenate, sort by time, drop duplicates within 150ms.
3. **Single `processLocation` call**: pass the merged rows so all points share one coordinate origin.

If epoch data is unavailable for one source, the secondary source is not merged (avoids incorrect offsets).

### Stage 3: Per-Sensor Processing (`src/lib/metrics.ts`)

| Function | Input | Output | Notes |
|----------|-------|--------|-------|
| `processAccelerometer(rows)` | x, y, z (m/s²) | `gForce` | magnitude tared to 1G, 21-pt moving avg |
| `processLocation(rows)` | lat, lon, altitude, speed | `speed` (mph), `altitude` (ft delta), `trackX/Y` | **filters speed < 0** (iOS returns -1 for invalid GPS speed) |
| `processBarometer(rows)` | relativeAltitude | `altitude` (ft relative) | |
| `processHeartRate(rows)` | bpm | `bpm` | filters bpm = 0 |
| `processGyroscope(rows)` | x, y, z (rad/s) | `angularVelocity` (deg/s magnitude) | |
| `processOrientation(rows)` | yaw, roll, pitch (rad) | degrees | |
| `processGravity(rows)` | x, y, z | `leanAngle` (degrees) | lateral lean from gravity vector |
| `processMicrophone(rows)` | dbfs | `dbfs` | pass-through |
| `processMagnetometer(rows)` | x, y | `heading` (0-360°) | atan2 of x,y |

**G-force calculation**:
```
magnitude = sqrt(x² + y² + z²)
baseline = avg(first 100 samples)
gForce = max(0, smooth21(magnitude - baseline) / 9.81 + 1)
```

**Speed conversion**: `m/s × 2.23694 = mph` (iOS CLLocation.speed is always m/s)

**Altitude conversion**: `meters × 3.28084 = feet`

### Stage 4: Merge & Interpolation (`src/lib/interpolation.ts`)

Creates a unified `TelemetryFrame[]` at 10Hz (100ms steps).

```typescript
interface TelemetryFrame {
  t: number;
  speed: number | null;
  gForce: number | null;
  altitude: number | null;  // barometer preferred, falls back to GPS
  heartRate: number | null;
  roll: number | null;
  pitch: number | null;
  yaw: number | null;
  leanAngle: number | null;
  dbfs: number | null;
  angularVelocity: number | null;
  heading: number | null;
  trackX: number | null;
  trackY: number | null;
  trackZ: number | null;
}
```

Binary search + linear interpolation for each metric at each time step.  
Null when no sensor data covers that window.  
Duration capped at `min(videoDuration, maxSensorTime, 7200s)`.

### Stage 5: Chart Downsampling

Downsample to max 2500 points using nth-point stride for Recharts rendering.  
Stored as `chartData: ChartPoint[]` (subset of TelemetryFrame fields).

### Stage 6: Track Points (3D Map)

GPS `LocationPoint[]` kept at full resolution, then cleaned in three steps:

1. **Outlier rejection** (`rejectGPSOutliers`): drops any point where the implied ground speed to the next point exceeds 100 m/s (~224 mph). Removes the worst zig-zags from bad GPS readings.
2. **Gaussian smoothing** (`gaussianSmooth`, sigma=2.5 pts ≈ 0.7s at 3-4Hz): independently smooths X, Y, Z coordinates. Removes random GPS noise while preserving turns, climbs, and drops. Speed/gForce values are **not** smoothed.
3. **Proximity dedup**: consecutive points < 0.5m apart in XY are collapsed to avoid degenerate Plotly line segments.

Each track point also gets G-force and altitude interpolated in for Plotly coloring.  
Stored as `trackPoints: TrackPoint[]`.

## Output

`ProcessedTelemetry` written to `useTelemetryStore`:
```typescript
{
  timeline: TelemetryFrame[];      // 10Hz — used by HUD
  chartData: ChartPoint[];         // downsampled — used by Recharts
  trackPoints: TrackPoint[];       // cleaned GPS — used by Plotly
  duration: number;
  sensorCoverage: Record<SensorType, number>;
}
```

## How to Add a New Sensor

1. Add `SensorType` value in `src/lib/types.ts`
2. Add filename pattern in `src/lib/file-detection.ts`
3. Add process function in `src/lib/metrics.ts`
4. Add to `MergeInputs` interface in `src/lib/interpolation.ts`
5. Add interpolation call in `buildTimeline()` in `src/lib/interpolation.ts`
6. Add field to `TelemetryFrame` interface in `types.ts`
7. Add `MetricKey` in `types.ts`
8. Add entry in `METRICS` constant in `src/lib/constants.ts`
