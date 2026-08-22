import { parseCSV, validateSensorCSV, type ParsedCSV } from './csv-parser';
import {
  processAccelerometer, processLocation, processBarometer,
  processHeartRate, processGyroscope, processOrientation,
  processGravity, processMicrophone, processMagnetometer,
} from './metrics';
import { buildTimeline } from './interpolation';
import { fuseSensors } from './sensor-fusion';
import type { SensorType, RawRow } from './types';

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

self.onmessage = async (e: MessageEvent) => {
  const { files, videoDuration, sensors, sessionId } = e.data;
  const warnings: string[] = [];

  const parseIfPresent = async (sensor: SensorType, step: number): Promise<ParsedCSV | null> => {
    const file = files[sensor];
    if (!file) return null;
    self.postMessage({ type: 'progress', progress: step, message: `Parsing ${sensor}...`, sessionId });
    try {
      const parsed = await parseCSV(file);
      if (parsed.errors.length > 0) {
        if (sensor === 'accelerometer' || sensor === 'location') {
          throw new Error(`Error parsing ${sensor}: ${parsed.errors.join('; ')}`);
        } else {
          warnings.push(`Warning for ${sensor}: ${parsed.errors.join('; ')}`);
        }
      }
      const validation = validateSensorCSV(sensor, parsed);
      if (!validation.valid) {
        if (sensor === 'accelerometer' || sensor === 'location') {
          throw new Error(validation.error || `Invalid data structure for ${sensor}`);
        } else {
          warnings.push(`Warning for ${sensor}: ${validation.error}`);
        }
      }
      if (parsed.warnings.length > 0) {
        warnings.push(...parsed.warnings.map((w) => `${sensor}: ${w}`));
      }
      return parsed;
    } catch (err) {
      if (sensor === 'accelerometer' || sensor === 'location') {
        throw err;
      }
      warnings.push(`Failed to parse optional sensor ${sensor}: ${(err as Error).message}`);
      return null;
    }
  };

  try {
    const parsed: Record<string, ParsedCSV | null> = {};
    for (let i = 0; i < sensors.length; i++) {
      parsed[sensors[i]] = await parseIfPresent(sensors[i], Math.round((i / sensors.length) * 70));
    }

    self.postMessage({ type: 'progress', progress: 75, message: 'Processing sensor data...', sessionId });

    let locationRows: RawRow[] = parsed.location?.rows ?? [];
    const phoneResult = parsed.locationPhone;
    if (phoneResult && phoneResult.rows.length > 0) {
      const watchEpoch = parsed.location?.epochSeconds ?? null;
      const phoneEpoch = phoneResult.epochSeconds ?? null;

      let phoneRows = phoneResult.rows;

      if (watchEpoch !== null && phoneEpoch !== null) {
        const delta = phoneEpoch - watchEpoch;
        phoneRows = phoneRows.map((r) => ({
          ...r,
          seconds_elapsed: (r.seconds_elapsed as number) + delta,
        }));
      }
      if (watchEpoch !== null && phoneEpoch !== null) {
        locationRows = mergeAndDedup(locationRows, phoneRows);
      } else if (!locationRows.length) {
        locationRows = phoneRows;
      }
    }

    const accel    = parsed.accelerometer ? processAccelerometer(parsed.accelerometer.rows) : [];
    const location = processLocation(locationRows);
    const baro     = parsed.barometer     ? processBarometer(parsed.barometer.rows)         : [];
    const hr       = parsed.heartRate     ? processHeartRate(parsed.heartRate.rows)         : [];
    const gyro     = parsed.gyroscope     ? processGyroscope(parsed.gyroscope.rows)         : [];
    const orient   = parsed.orientation   ? processOrientation(parsed.orientation.rows)     : [];
    const gravity  = parsed.gravity       ? processGravity(parsed.gravity.rows)             : [];
    const mic      = parsed.microphone    ? processMicrophone(parsed.microphone.rows)       : [];
    const mag      = parsed.magnetometer  ? processMagnetometer(parsed.magnetometer.rows)   : [];

    self.postMessage({ type: 'progress', progress: 80, message: 'Running sensor fusion...', sessionId });

    const fusedData = (parsed.orientation && parsed.accelerometer)
      ? fuseSensors({
          accelRows: parsed.accelerometer.rows,
          orientRows: parsed.orientation.rows,
          locationRows,
          baroRows: parsed.barometer?.rows ?? [],
        })
      : null;

    self.postMessage({ type: 'progress', progress: 90, message: 'Building unified timeline...', sessionId });

    const { timeline, chartData, trackPoints, duration } = buildTimeline(
      { accel, location, baro, hr, gyro, orient, gravity, mic, mag, fusedData },
      videoDuration,
    );

    const sensorCoverage: Record<string, number> = {};
    for (const s of sensors) {
      const rows = parsed[s]?.rowCount;
      if (rows) sensorCoverage[s] = rows;
    }

    self.postMessage({
      type: 'done',
      sessionId,
      result: { timeline, chartData, trackPoints, duration, sensorCoverage, warnings }
    });
  } catch (error) {
    self.postMessage({ type: 'error', sessionId, error: (error as Error).message });
  }
};
