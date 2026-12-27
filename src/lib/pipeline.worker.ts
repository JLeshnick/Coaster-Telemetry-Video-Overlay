import { parseCSV, validateSensorCSV, type ParsedCSV } from './csv-parser';
import {
  processAccelerometer, processJerk, processBankAngle, processLocation, processBarometer,
  processHeartRate, processGyroscope, processOrientation,
  processGravity, processMicrophone, processMagnetometer,
  processSpeed, processEnergy,
} from './metrics';
import { buildTimeline } from './interpolation';
import { fuseSensors } from './sensor-fusion';
import { generateSmoothedTimeline } from './timeline-smooth';
import { maxFinite, minFinite } from './array-stats';
import type { SensorType, RawRow, FusionDiagnostics } from './types';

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

    const accel      = parsed.accelerometer ? processAccelerometer(parsed.accelerometer.rows) : [];
    const jerk       = parsed.jerk          ? processJerk(parsed.jerk.rows)
                     : parsed.accelerometer ? processJerk(parsed.accelerometer.rows, accel) : [];
    const bankAngle  = parsed.bankAngle     ? processBankAngle(parsed.bankAngle.rows)
                     : parsed.orientation   ? processBankAngle(parsed.orientation.rows) : [];
    const speedData  = parsed.speed         ? processSpeed(parsed.speed.rows, parsed.speed.detectedUnits) : undefined;
    const energyData = parsed.energy        ? processEnergy(parsed.energy.rows) : undefined;
    const location   = processLocation(locationRows, parsed.location?.detectedUnits ?? parsed.locationPhone?.detectedUnits);
    const baro       = parsed.barometer     ? processBarometer(parsed.barometer.rows, parsed.barometer.detectedUnits) : [];
    const hr         = parsed.heartRate     ? processHeartRate(parsed.heartRate.rows)         : [];
    const gyro       = parsed.gyroscope     ? processGyroscope(parsed.gyroscope.rows)         : [];
    const orient     = parsed.orientation   ? processOrientation(parsed.orientation.rows)     : [];
    const gravity    = parsed.gravity       ? processGravity(parsed.gravity.rows)             : [];
    const mic        = parsed.microphone    ? processMicrophone(parsed.microphone.rows)       : [];
    const mag        = parsed.magnetometer  ? processMagnetometer(parsed.magnetometer.rows)   : [];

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
      { accel, jerk, bankAngle, speedData, energyData, location, baro, hr, gyro, orient, gravity, mic, mag, fusedData },
      videoDuration,
    );

    const smoothedTimeline = generateSmoothedTimeline(timeline);

    const pearson = (xs: number[], ys: number[]): number => {
      const n = Math.min(xs.length, ys.length);
      if (n < 3) return 0;
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
      for (let j = 0; j < n; j++) {
        sumX += xs[j]; sumY += ys[j];
        sumXY += xs[j] * ys[j];
        sumX2 += xs[j] * xs[j]; sumY2 += ys[j] * ys[j];
      }
      const denom = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
      return denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
    };

    const sampleTimeline = (pick: (f: typeof timeline[number]) => number | null) => {
      const sampleStep = Math.max(1, Math.floor(timeline.length / 200));
      const ts: number[] = [];
      const vs: number[] = [];
      for (let i = 0; i < timeline.length; i += sampleStep) {
        const v = pick(timeline[i]);
        if (v !== null && isFinite(v)) {
          ts.push(timeline[i].t);
          vs.push(v);
        }
      }
      return { ts, vs };
    };

    const nearest = <T extends { t: number }>(arr: T[], t: number): T | null => {
      if (!arr.length) return null;
      let lo = 0, hi = arr.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (arr[mid].t <= t) lo = mid; else hi = mid;
      }
      return Math.abs(arr[lo].t - t) <= Math.abs(arr[hi].t - t) ? arr[lo] : arr[hi];
    };

    let gForceCorrelation = 0;
    if (accel.length > 10 && timeline.length > 10) {
      const sampled = sampleTimeline((f) => f.gForce);
      if (sampled.ts.length > 5) {
        const rawGSamples = sampled.ts.map((t) => nearest(accel, t)?.gForce ?? 0);
        gForceCorrelation = pearson(sampled.vs, rawGSamples);
      }
    }

    let bankAngleAlignment = 0;
    if (bankAngle.length > 5 && orient.length > 5) {
      const sampled = sampleTimeline((f) => f.bankAngle ?? null);
      if (sampled.ts.length > 5) {
        const rollDerived = sampled.ts.map((t) => {
          const o = nearest(orient, t);
          return o ? -Math.abs(o.roll) : 0;
        });
        bankAngleAlignment = pearson(sampled.vs, rollDerived);
      }
    }

    let altitudeConsistency = 0;
    if (baro.length > 5 && location.length > 5) {
      const sampled = sampleTimeline((f) => f.altitude);
      if (sampled.ts.length > 5) {
        const gpsAlt = sampled.ts.map((t) => nearest(location, t)?.altitude ?? 0);
        altitudeConsistency = pearson(sampled.vs, gpsAlt);
      }
    }

    let noiseReductionDb = 0;
    if (accel.length > 10 && timeline.length > 10) {
      const sampled = sampleTimeline((f) => f.gForce);
      if (sampled.vs.length > 5) {
        const rawGSamples = sampled.ts.map((t) => nearest(accel, t)?.gForce ?? 0);
        const variance = (vals: number[]) => {
          const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
          return vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
        };
        const rawVar = variance(rawGSamples);
        const filtVar = variance(sampled.vs);
        if (rawVar > 0 && filtVar > 0) {
          noiseReductionDb = 10 * Math.log10(filtVar / rawVar);
        }
      }
    }

    const gVals: number[] = [];
    const speedVals: number[] = [];
    const altVals: number[] = [];
    for (const f of timeline) {
      if (f.gForce !== null && isFinite(f.gForce)) gVals.push(f.gForce);
      if (f.speed !== null && isFinite(f.speed)) speedVals.push(f.speed);
      if (f.altitude !== null && isFinite(f.altitude)) altVals.push(f.altitude);
    }

    const peakGForce = maxFinite(gVals);
    const minGForce = minFinite(gVals);
    const maxSpeedMph = maxFinite(speedVals);
    const peakAltitudeFt = maxFinite(altVals);

    let status: FusionDiagnostics['status'] = 'good';
    if (!accel.length || gForceCorrelation < 0.7) status = 'degraded';
    else if (gForceCorrelation >= 0.9) status = 'optimal';

    const fusionStats = {
      gForceCorrelation,
      bankAngleAlignment,
      altitudeConsistency,
      noiseReductionDb,
      peakGForce,
      minGForce,
      maxSpeedMph,
      peakAltitudeFt,
      status,
    };

    const sensorCoverage: Record<string, number> = {};
    for (const s of sensors) {
      const rows = parsed[s]?.rowCount;
      if (rows) sensorCoverage[s] = rows;
    }

    self.postMessage({
      type: 'done',
      sessionId,
      result: { timeline, smoothedTimeline, chartData, trackPoints, duration, sensorCoverage, fusionStats, warnings }
    });
  } catch (error) {
    self.postMessage({ type: 'error', sessionId, error: (error as Error).message });
  }
};
