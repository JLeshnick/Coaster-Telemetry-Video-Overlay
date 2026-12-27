# Data Pipeline

## Overview

CSV files → parsed rows → sensor fusion (accelerometer + orientation + GPS + barometer) → sensor-specific processing → merge/interpolation → unified 10Hz timeline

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

**Cross-sensor timing preservation**: For non-nanosecond sensors (Accelerometer, Barometer, Gyroscope, Orientation, etc.), `seconds_elapsed` is relative to the Sensor Logger recording start button press and is preserved as-is. The parser does NOT independently zero each file — that would lose cross-sensor alignment (different sensors have slightly different first-sample times due to buffering). Negative `seconds_elapsed` values are valid (data buffered before the start tap).

**`epochSeconds`**: every `ParsedCSV` returns `epochSeconds: number | null` — the Unix time (seconds) at which t=0 occurs in this file. Used to time-align two GPS sources:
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

### Stage 3b: Sensor Fusion (`src/lib/sensor-fusion.ts`)

**New stage** that runs after CSV parsing but before `buildTimeline`. Uses IMU dead-reckoning corrected by GPS to produce accurate speed, position, and directional g-forces.

**Why**: GPS at 1Hz severely underreports speed on roller coasters (e.g., 37 mph GPS vs 73 mph actual for Lightning Rod). The accelerometer captures true forces at 100Hz.

**Algorithm**:
1. **Bias estimation**: averages world-frame acceleration during static periods (GPS speed < 0.5 m/s)
2. **Body-to-world rotation**: uses iOS AHRS quaternions from `Orientation.csv` (qw, qx, qy, qz) to rotate calibrated accelerometer (gravity-subtracted) to earth frame via `quatConjugate(q)`
3. **Low-pass filter**: 2Hz cutoff EMA (alpha=0.11) removes phone vibration noise (10-50Hz) while preserving real coaster forces (<2Hz)
4. **3D velocity integration**: trapezoidal integration of filtered world-frame acceleration
5. **Barometer vertical constraint**: replaces integrated vz with barometer-derived vertical velocity (central difference, 5-sample window)
6. **Adaptive GPS correction**: blends speed toward GPS with speed-dependent alpha: 0.85 at <3 m/s, 0.6 at 3-5, 0.25 at 5-10, 0.12 at 10-20, 0.08 at >20 m/s. Degraded for poor accuracy (>15m → ×0.15). Good-accuracy boost only at walking speed (<3 m/s). Alpha further reduced ×0.3 during rapid barometric descent (GPS lags during drops).
7. **Physics sanity check**: skips GPS correction entirely if GPS speed dropped >20% from previous fix while barometer confirms altitude is also dropping (physically impossible without brakes)
8. **Running bias update**: estimates residual accelerometer bias from speed error at each GPS correction
9. **Energy ceiling**: speed capped at `sqrt((launchSpeed² + 2*g*altDrop) * efficiency)` where efficiency = 0.97 × exp(-0.005 × timeSincePeak). Prevents integration from exceeding physically possible speed.
10. **Energy floor**: during active descents (baro vz < -1 m/s) AND when GPS doesn't confirm low speed, speed boosted to at least 60% of energy ceiling. Prevents GPS from over-suppressing speed during drops. Disabled during brake runs (flat/uphill altitude).
11. **Friction-decay speed cap**: during GPS gaps, caps speed at `peakCorrectedSpeed * exp(-0.028 * timeSincePeak)` to prevent drift runaway
12. **Position integration**: integrates velocity for 3D track, with GPS position soft-corrections
13. **Directional g-force**: decomposes world-frame acceleration into longitudinal (along travel), lateral (perpendicular), and vertical components

**Output**: `FusedPoint[]` at 100Hz containing speed (mph), groundSpeed, velocity components, position, and directional g-forces.

**Fallback**: if Orientation.csv is missing or has no quaternion data, returns null → pipeline falls back to GPS-only speed (existing behavior).

**Math utilities** in `src/lib/quaternion.ts`: `rotateVec3`, `quatConjugate`, `quatNormalize`, `slerp`.

### Stage 4: Merge & Interpolation (`src/lib/interpolation.ts`)

Creates a unified `TelemetryFrame[]` at 10Hz (100ms steps).

```typescript
interface TelemetryFrame {
  t: number;
  speed: number | null;         // fused speed preferred, falls back to GPS
  gForce: number | null;
  altitude: number | null;      // barometer preferred, falls back to GPS
  heartRate: number | null;
  roll: number | null;
  pitch: number | null;
  yaw: number | null;
  leanAngle: number | null;
  dbfs: number | null;
  angularVelocity: number | null;
  heading: number | null;
  trackX: number | null;        // fused position preferred, falls back to GPS
  trackY: number | null;
  trackZ: number | null;
  lateralG: number | null;      // from sensor fusion (side-to-side)
  longitudinalG: number | null; // from sensor fusion (fore-aft)
  verticalG: number | null;     // from sensor fusion (up-down, 1G = baseline)
}
```

Binary search + linear interpolation for each metric at each time step.  
Null when no sensor data covers that window.  
Duration spans the full telemetry data length (NOT capped at video duration). The sync offset handles video/telemetry alignment — truncating to video length would discard ride data when video is shorter. Capped only at 7200s (2 hours) as a safety limit.

**Fused data priority**: When `fusedData` is present (sensor fusion succeeded):
- `speed` → from fusedData (not GPS)
- `trackX/Y/Z` → from fusedData positions (not GPS lat/lon)
- `lateralG/longitudinalG/verticalG` → from fusedData
- Track points built from fused positions (100Hz, downsampled to ~10Hz for rendering)

### Stage 5: Chart Downsampling

Downsample to max 2500 points using nth-point stride for Recharts rendering.  
Stored as `chartData: ChartPoint[]` (subset of TelemetryFrame fields).

### Stage 6: Track Points (3D Map)

**When sensor fusion is available**: Fused positions (100Hz) are downsampled to ~10Hz, then proximity-deduped at 0.3m threshold. These positions are already smooth (LP-filtered acceleration integrated into velocity integrated into position), so no Gaussian smoothing is needed.

**Fallback (no sensor fusion)**: GPS `LocationPoint[]` kept at full resolution, then cleaned in three steps:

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
