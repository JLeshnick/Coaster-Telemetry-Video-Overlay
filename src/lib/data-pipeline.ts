import { parseCSV } from './csv-parser';
import {
  processAccelerometer, processLocation, processBarometer,
  processHeartRate, processGyroscope, processOrientation,
  processGravity, processMicrophone, processMagnetometer,
} from './metrics';
import { buildTimeline } from './interpolation';
import { fuseSensors } from './sensor-fusion';
import type { DetectedFile, ProcessedTelemetry, RawRow, SensorType } from './types';

type ProgressCallback = (progress: number, message: string) => void;

async function parseIfPresent(
  files: Map<SensorType, File>,
  sensor: SensorType,
  onProgress?: ProgressCallback,
  step?: number,
) {
  const file = files.get(sensor);
  if (!file) return null;
  onProgress?.(step ?? 0, `Parsing ${sensor}...`);
  try {
    return await parseCSV(file);
  } catch {
    console.warn(`Failed to parse ${sensor}`);
    return null;
  }
}

/** Merge two sorted RawRow arrays by seconds_elapsed, dedup within toleranceMs. */
function mergeAndDedup(a: RawRow[], b: RawRow[], toleranceS = 0.15): RawRow[] {
  const merged = [...a, ...b].sort(
    (x, y) => (x.seconds_elapsed as number) - (y.seconds_elapsed as number),
  );
  const out: RawRow[] = [];
  let lastT = -Infinity;
  for (const r of merged) {
    const t = r.seconds_elapsed as number;
    if (t - lastT >= toleranceS) {
      out.push(r);
      lastT = t;
    }
  }
  return out;
}

export async function runPipeline(
  detectedFiles: DetectedFile[],
  videoDuration?: number,
  onProgress?: ProgressCallback,
): Promise<ProcessedTelemetry> {
  const files = new Map<SensorType, File>(
    detectedFiles.map((d) => [d.sensor, d.file]),
  );

  const sensors: SensorType[] = [
    'accelerometer', 'location', 'locationPhone', 'barometer', 'heartRate',
    'gyroscope', 'orientation', 'gravity', 'microphone', 'magnetometer',
  ];

  // Parse all CSVs
  const parsed: Record<string, Awaited<ReturnType<typeof parseCSV>> | null> = {};
  for (let i = 0; i < sensors.length; i++) {
    parsed[sensors[i]] = await parseIfPresent(
      files, sensors[i], onProgress, Math.round((i / sensors.length) * 70),
    );
  }

  onProgress?.(75, 'Processing sensor data...');

  // --- Merge GPS sources ---
  // WatchLocation (location) is primary; Location.csv (locationPhone) is secondary.
  // Both are time-aligned using their epochSeconds (Unix time at t=0) before merging.
  let locationRows: RawRow[] = parsed.location?.rows ?? [];

  const phoneResult = parsed.locationPhone;
  if (phoneResult && phoneResult.rows.length > 0) {
    const watchEpoch = parsed.location?.epochSeconds ?? null;
    const phoneEpoch = phoneResult.epochSeconds ?? null;

    let phoneRows = phoneResult.rows;

    if (watchEpoch !== null && phoneEpoch !== null) {
      // Shift phone times so they share the same zero reference as Watch
      const delta = phoneEpoch - watchEpoch;
      phoneRows = phoneRows.map((r) => ({
        ...r,
        seconds_elapsed: (r.seconds_elapsed as number) + delta,
      }));
    }
    // Only merge if we could align, or if Watch data is absent
    if (watchEpoch !== null && phoneEpoch !== null) {
      locationRows = mergeAndDedup(locationRows, phoneRows);
    } else if (!locationRows.length) {
      locationRows = phoneRows; // fallback: only phone GPS available
    }
  }

  // Process each sensor into typed metric arrays
  const accel    = parsed.accelerometer ? processAccelerometer(parsed.accelerometer.rows) : [];
  const location = processLocation(locationRows);
  const baro     = parsed.barometer     ? processBarometer(parsed.barometer.rows)         : [];
  const hr       = parsed.heartRate     ? processHeartRate(parsed.heartRate.rows)         : [];
  const gyro     = parsed.gyroscope     ? processGyroscope(parsed.gyroscope.rows)         : [];
  const orient   = parsed.orientation   ? processOrientation(parsed.orientation.rows)     : [];
  const gravity  = parsed.gravity       ? processGravity(parsed.gravity.rows)             : [];
  const mic      = parsed.microphone    ? processMicrophone(parsed.microphone.rows)       : [];
  const mag      = parsed.magnetometer  ? processMagnetometer(parsed.magnetometer.rows)   : [];

  onProgress?.(80, 'Running sensor fusion...');

  const fusedData = (parsed.orientation && parsed.accelerometer)
    ? fuseSensors({
        accelRows: parsed.accelerometer.rows,
        orientRows: parsed.orientation.rows,
        locationRows,
        baroRows: parsed.barometer?.rows ?? [],
      })
    : null;

  onProgress?.(90, 'Building unified timeline...');

  const { timeline, chartData, trackPoints, duration } = buildTimeline(
    { accel, location, baro, hr, gyro, orient, gravity, mic, mag, fusedData },
    videoDuration,
  );

  onProgress?.(100, 'Done');

  const sensorCoverage: Partial<Record<SensorType, number>> = {};
  for (const s of sensors) {
    const rows = parsed[s]?.rowCount;
    if (rows) sensorCoverage[s] = rows;
  }

  return { timeline, chartData, trackPoints, duration, sensorCoverage };
}
