# Data Pipeline

## Overview

CSV files → parsed rows → sensor-specific processing → merge/interpolation → unified 10Hz timeline

Entry point: `src/lib/data-pipeline.ts` → `runPipeline(detectedFiles, videoDuration?, onProgress?)`

Called from: `src/components/upload/UploadPanel.tsx` in `handleProcess()`

## Input

`DetectedFile[]` — array of `{ sensor: SensorType, file: File }` pairs from `file-detection.ts`.

## Pipeline Stages

### Stage 1: File Detection (`src/lib/file-detection.ts`)

Matches `File` objects to sensor types using filename patterns (case-insensitive):
```
"Accelerometer.csv"          → 'accelerometer'
"Location.csv"               → 'location'
"Barometer.csv" / "WatchBarometer.csv" → 'barometer'
"HeartRate.csv"              → 'heartRate'
"Gyroscope.csv"              → 'gyroscope'
"Orientation.csv"            → 'orientation'
"Gravity.csv"                → 'gravity'
"Microphone.csv"             → 'microphone'
"Magnetometer.csv"           → 'magnetometer'
```
Skips files matching `AccelerometerUncalibrated`, `GyroscopeUncalibrated`, etc.

**Required**: `accelerometer`, `location`  
**Optional**: all others

### Stage 2: CSV Parsing (`src/lib/csv-parser.ts`)

Uses PapaParse with `{ header: true, dynamicTyping: true, skipEmptyLines: true }`.

**Column normalization**: Strips special chars, lowercases, applies alias map:
- `secondselapsed` / `elapsed` / `loggingtime` → `seconds_elapsed`
- `accelerationx` / `x` → `x`, etc.
- `latitude` → `latitude`, `speed` → `speed`, `bpm` → `bpm`, etc.

**Time extraction**: Uses `seconds_elapsed` column directly (float, starts at ~0).  
Fallback: if only `time` (Unix nanoseconds) is present, compute `(t - t0) / 1e9`.

**Output**: `RawRow[]` where every row has `seconds_elapsed: number` plus sensor-specific fields.

### Stage 3: Per-Sensor Processing (`src/lib/metrics.ts`)

Converts raw rows into typed metric arrays. Each function returns `Array<{ t: number, ...metrics }>`.

| Function | Input | Output |
|----------|-------|--------|
| `processAccelerometer(rows)` | x, y, z (m/s²) | `gForce`: magnitude tared to 1G, 21-point moving avg smoothing |
| `processLocation(rows)` | lat, lon, altitude, speed | `speed` (mph), `altitude` (ft delta from origin), `trackX/Y` (meters from origin via Haversine) |
| `processBarometer(rows)` | relativeAltitude | `altitude` (ft, relative to start) |
| `processHeartRate(rows)` | bpm | `bpm` (filtered: drops 0 values) |
| `processGyroscope(rows)` | x, y, z (rad/s) | `angularVelocity` (deg/s magnitude) |
| `processOrientation(rows)` | yaw, roll, pitch (rad) | degrees |
| `processGravity(rows)` | x, y, z | `leanAngle` (degrees lateral lean from gravity vector) |
| `processMicrophone(rows)` | dbfs | `dbfs` (pass-through) |
| `processMagnetometer(rows)` | x, y | `heading` (0–360°) |

**G-force calculation**:
```
magnitude = sqrt(x² + y² + z²)
baseline = avg(first 100 samples)
gForce = max(0, (smooth(magnitude) - baseline) / 9.81 + 1)
```

**Speed conversion**: `m/s × 2.23694 = mph`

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

**Interpolation**: Binary search finds surrounding points; linear interpolation between them.  
Null is returned when no sensor data covers that time window.

**Duration cap**: `min(videoDuration, maxSensorTime, 7200s)` to prevent memory issues.

**Altitude source priority**: Barometer `relativeAltitude` preferred over GPS altitude (higher frequency, more accurate for relative changes).

### Stage 5: Chart Downsampling

`timeline` array can have `duration * 10` frames (e.g., 3-min ride = 1800 frames).  
For Recharts rendering: downsample to max 2500 points using `Math.floor(timeline.length / 2500)` nth-point stride.

Stored as `chartData: ChartPoint[]` — same shape as `TelemetryFrame` but for chart keys only.

### Stage 6: Track Points

GPS `LocationPoint[]` is kept at original resolution (1Hz GPS = ~180 points for a 3-min ride).  
Each point gets G-force and altitude interpolated in for 3D coloring.  
Stored as `trackPoints: TrackPoint[]`.

## Output

`ProcessedTelemetry` object written to `useTelemetryStore`:
```typescript
{
  timeline: TelemetryFrame[];      // 10Hz — used by HUD
  chartData: ChartPoint[];         // downsampled — used by Recharts
  trackPoints: TrackPoint[];       // GPS resolution — used by Plotly
  duration: number;                // seconds
  sensorCoverage: Record<SensorType, number>; // row counts per sensor
}
```

## How to Add a New Sensor

1. Add `SensorType` value in `src/lib/types.ts`
2. Add filename pattern in `src/lib/file-detection.ts`
3. Add process function in `src/lib/metrics.ts`
4. Add the processed array to `MergeInputs` interface in `src/lib/interpolation.ts`
5. Add interpolation call in `buildTimeline()` in `src/lib/interpolation.ts`
6. Add field to `TelemetryFrame` interface
7. Add `MetricKey` in `src/lib/types.ts`
8. Add entry in `METRICS` constant in `src/lib/constants.ts`
