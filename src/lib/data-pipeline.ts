import { parseCSV } from './csv-parser';
import {
  processAccelerometer, processLocation, processBarometer,
  processHeartRate, processGyroscope, processOrientation,
  processGravity, processMicrophone, processMagnetometer,
} from './metrics';
import { buildTimeline } from './interpolation';
import type { DetectedFile, ProcessedTelemetry, SensorType } from './types';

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

export async function runPipeline(
  detectedFiles: DetectedFile[],
  videoDuration?: number,
  onProgress?: ProgressCallback,
): Promise<ProcessedTelemetry> {
  const files = new Map<SensorType, File>(
    detectedFiles.map((d) => [d.sensor, d.file]),
  );

  const sensors: SensorType[] = [
    'accelerometer', 'location', 'barometer', 'heartRate',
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

  // Process each sensor into typed metric arrays
  const accel = parsed.accelerometer ? processAccelerometer(parsed.accelerometer.rows) : [];
  const location = parsed.location ? processLocation(parsed.location.rows) : [];
  const baro = parsed.barometer ? processBarometer(parsed.barometer.rows) : [];
  const hr = parsed.heartRate ? processHeartRate(parsed.heartRate.rows) : [];
  const gyro = parsed.gyroscope ? processGyroscope(parsed.gyroscope.rows) : [];
  const orient = parsed.orientation ? processOrientation(parsed.orientation.rows) : [];
  const gravity = parsed.gravity ? processGravity(parsed.gravity.rows) : [];
  const mic = parsed.microphone ? processMicrophone(parsed.microphone.rows) : [];
  const mag = parsed.magnetometer ? processMagnetometer(parsed.magnetometer.rows) : [];

  onProgress?.(85, 'Building unified timeline...');

  const { timeline, chartData, trackPoints, duration } = buildTimeline(
    { accel, location, baro, hr, gyro, orient, gravity, mic, mag },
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
