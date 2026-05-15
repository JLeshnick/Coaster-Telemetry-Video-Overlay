# Data Pipeline

## Overview

CSV files → parsed rows → sensor-specific processing → merge/interpolation → unified 10Hz timeline

Entry point: `src/lib/data-pipeline.ts` → `runPipeline(detectedFiles, videoDuration?, onProgress?)`

Called from: `src/components/upload/UploadPanel.tsx` in `handleProcess()`

## Input

`DetectedFile[]` — array of `{ sensor: SensorType, file: File }` pairs from `file-detection.ts`.

## Pipeline Stages

### Stage 1: File Detection (`src/lib/file-detection.ts`)

Matches `File` objects to sensor types using filename patterns. **WatchLocation is tried before Location** because the Apple Watch GPS gives ~3 Hz vs iPhone ~1 Hz, yielding more data and better speed capture.

Priority order for `location` sensor:
1. `WatchLocation.csv` (preferred — 3 Hz, more rows)
2. `Location.csv` (fallback — ~1 Hz)

For `barometer`:
1. `WatchBarometer.csv` (preferred)
2. `Barometer.csv` (fallback)

Other patterns:
```
"Accelerometer.csv"   → 'accelerometer'
"Barometer.csv"       → 'barometer'
"HeartRate.csv"       → 'heartRate'
"Gyroscope.csv"       → 'gyroscope'
"Orientation.csv"     → 'orientation'
"Gravity.csv"         → 'gravity'
"Microphone.csv"      → 'microphone'
"Magnetometer.csv"    → 'magnetometer'
```
Skips `AccelerometerUncalibrated`, `GyroscopeUncalibrated`, etc.

**Required**: `accelerometer`, `location`
**Optional**: all others

### Stage 2: CSV Parsing (`src/lib/csv-parser.ts`)

Uses PapaParse with `{ header: true, dynamicTyping: true, skipEmptyLines: true }`.

**Column normalization**: Strips special chars, lowercases, applies alias map:
- `secondselapsed` / `elapsed` / `loggingtime` → `seconds_elapsed`
- `accelerationx` / `x` → `x`, etc.
- `course` → `bearing` (WatchLocation uses "course" for heading)
- `latitude` → `latitude`, `speed` → `speed`, `bpm` → `bpm`, etc.

**Time extraction — three cases handled**:

1. **Normal case** (`seconds_elapsed` is a proper float like `12.34`): use directly.

2. **Non-zero start** (`seconds_elapsed` is e.g. `-1.5` at the first row): subtract first row value to normalize to 0.

3. **WatchLocation nanosecond case** (`seconds_elapsed` contains a Unix nanosecond timestamp like `1778509106443548000`): detected by `value > 1e12`. Fix: subtract the minimum value across all rows, divide by 1e9 to get elapsed seconds.

**Row deduplication**: WatchLocation exports duplicate rows with identical `seconds_elapsed`. Deduplication happens after time normalization using a `Set<number>`.

**Output**: `RawRow[]` where every row has `seconds_elapsed: number` plus sensor-specific normalized fields.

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

**GPS speed accuracy note**: iPhone GPS tops out at ~37 mph; WatchLocation tops out at ~47 mph for fast roller coasters. True coaster speed (~67-73 mph) requires accelerometer-integrated velocity (not yet implemented). The gap exists because GPS Doppler speed averages over the sampling interval and can't capture instantaneous peaks on fast coasters.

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

### Stage 6: Track Points

GPS `LocationPoint[]` kept at native resolution.
Each point gets G-force and altitude interpolated in for Plotly coloring.
Stored as `trackPoints: TrackPoint[]`.

## Output

`ProcessedTelemetry` written to `useTelemetryStore`:
```typescript
{
  timeline: TelemetryFrame[];      // 10Hz — used by HUD
  chartData: ChartPoint[];         // downsampled — used by Recharts
  trackPoints: TrackPoint[];       // GPS resolution — used by Plotly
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
