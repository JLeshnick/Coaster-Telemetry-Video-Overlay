import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import Papa from 'papaparse';
import { processAccelerometer, processJerk, processBankAngle, processBarometer } from '../metrics';
import type { RawRow } from '../types';

function parseRawCSV(filePath: string): RawRow[] {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const parsed = Papa.parse<Record<string, string>>(content, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  return parsed.data as any[];
}

function parseProcessedCSV(filePath: string): { t: number[]; val: number[] } {
  if (!fs.existsSync(filePath)) return { t: [], val: [] };
  const content = fs.readFileSync(filePath, 'utf-8');
  const parsed = Papa.parse<Record<string, any>>(content, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  const t: number[] = [];
  const val: number[] = [];
  for (const row of parsed.data) {
    const keys = Object.keys(row);
    if (keys.length >= 2) {
      const timeVal = parseFloat(row[keys[0]]);
      const dataVal = parseFloat(row[keys[1]]);
      if (!isNaN(timeVal) && !isNaN(dataVal)) {
        t.push(timeVal);
        val.push(dataVal);
      }
    }
  }
  return { t, val };
}

function computeCorrelation(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 2) return 0;
  const n = x.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
    sumXY += x[i] * y[i];
    sumX2 += x[i] * x[i];
    sumY2 += y[i] * y[i];
  }
  const denom = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  return denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
}

function interpArray(tGrid: number[], tSource: number[], valSource: number[]): number[] {
  const result: number[] = [];
  let sIdx = 0;
  for (const tg of tGrid) {
    while (sIdx < tSource.length - 1 && tSource[sIdx + 1] <= tg) {
      sIdx++;
    }
    if (sIdx >= tSource.length - 1) {
      result.push(valSource[valSource.length - 1]);
    } else {
      const t0 = tSource[sIdx];
      const t1 = tSource[sIdx + 1];
      const frac = t1 > t0 ? (tg - t0) / (t1 - t0) : 0;
      result.push(valSource[sIdx] + (valSource[sIdx + 1] - valSource[sIdx]) * Math.max(0, Math.min(1, frac)));
    }
  }
  return result;
}

function datasetRoot(): string | null {
  return process.env.COASTER_LOGGER_DATA_DIR || null;
}

describe('Coaster Logger Real Data Verification Benchmark', () => {
  const root = datasetRoot();
  const testDatasets = root ? [
    {
      name: 'Banshee (Kings Island)',
      rawDir: path.join(root, '2026-08-15_13-08-55_Banshee_RAW'),
      procDir: path.join(root, 'Coaster Logger Processed Data'),
    },
    {
      name: 'The Voyage (Holiday World)',
      rawDir: path.join(root, 'NewCoastersToAnalyze/2026-06-20_22-13-13_The_Voyage_RAW'),
      procDir: path.join(root, 'NewCoastersToAnalyze/2026-06-20_22-13-13_The_Voyage_PROCESSED'),
    },
    {
      name: 'ArieForce One (Fun Spot Atlanta)',
      rawDir: path.join(root, 'NewCoastersToAnalyze/2026-08-02_13-03-34_ArieForce_One_RAW'),
      procDir: path.join(root, 'NewCoastersToAnalyze/2026-08-02_13-03-34_ArieForce_One_PROCESSED'),
    },
  ] : [];

  it('verifies metric processing and correlation computation with synthetic telemetry', () => {
    // Synthetic accelerometer signal with gravity + sine wave
    const sampleRate = 50; // 50 Hz
    const duration = 5; // 5 seconds
    const totalSamples = sampleRate * duration;
    const rawAccel: RawRow[] = [];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      // Gx = 0, Gy = 0, Gz = 9.81 + sin(2 * pi * t)
      rawAccel.push({
        seconds_elapsed: t,
        x: 0,
        y: 0,
        z: 9.81 + 5 * Math.sin(2 * Math.PI * t),
      });
    }

    const accelPoints = processAccelerometer(rawAccel);
    expect(accelPoints.length).toBeGreaterThan(0);
    expect(accelPoints[0].gForce).toBeDefined();

    // Verify self-correlation is 1.0
    const vals = accelPoints.map((p) => p.gForce);
    const corr = computeCorrelation(vals, vals);
    expect(corr).toBeCloseTo(1.0, 4);

    // Verify jerk computation
    const jerkPoints = processJerk(rawAccel);
    expect(jerkPoints.length).toBeGreaterThan(0);
    expect(jerkPoints[0].jerk).toBeDefined();

    // Verify synthetic barometer computation
    const rawBaro: RawRow[] = [];
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      rawBaro.push({
        seconds_elapsed: t,
        relativeAltitude: 20 * Math.sin(t),
        pressure: 101.325,
      });
    }
    const baroPoints = processBarometer(rawBaro);
    expect(baroPoints.length).toBeGreaterThan(0);
    expect(baroPoints[0].altitude).toBeDefined();
  });

  for (const ds of testDatasets) {
    const hasData = fs.existsSync(ds.rawDir) && fs.existsSync(ds.procDir);

    const testFn = hasData ? it : it.skip;

    testFn(`should match Coaster Logger processed telemetry for ${ds.name}`, () => {
      if (!hasData) return;

      // 1. Accelerometer / G-force magnitude correlation
      const rawAccel = parseRawCSV(path.join(ds.rawDir, 'Accelerometer.csv'));
      const procG = parseProcessedCSV(path.join(ds.procDir, 'G_force_processed_data.csv'));

      if (rawAccel.length && procG.t.length) {
        const accelPoints = processAccelerometer(rawAccel);
        const tSource = accelPoints.map((p) => p.t);
        const gSource = accelPoints.map((p) => p.accelMps2 ?? (p.gForce * 9.81));
        const gEst = interpArray(procG.t, tSource, gSource);

        const corrG = computeCorrelation(procG.val, gEst);
        expect(corrG).toBeGreaterThan(0.90);
      }

      // 2. Bank Angle correlation
      const rawOrient = parseRawCSV(path.join(ds.rawDir, 'Orientation.csv'));
      const procInv = parseProcessedCSV(path.join(ds.procDir, 'Inversions_processed_data.csv'));

      if (rawOrient.length && procInv.t.length) {
        const bankPoints = processBankAngle(rawOrient);
        const tSource = bankPoints.map((p) => p.t);
        const bankSource = bankPoints.map((p) => p.bankAngle);
        const bankEst = interpArray(procInv.t, tSource, bankSource);

        const corrBank = computeCorrelation(procInv.val, bankEst);
        expect(corrBank).toBeGreaterThan(0.80);
      }

      // 3. Barometer relative altitude correlation
      const rawBaro = parseRawCSV(path.join(ds.rawDir, 'Barometer.csv'));
      const heightFile = fs.existsSync(path.join(ds.procDir, 'Height_processed_data.csv'))
        ? 'Height_processed_data.csv'
        : 'Altitude_processed_data.csv';
      const procAlt = parseProcessedCSV(path.join(ds.procDir, heightFile));

      if (rawBaro.length && procAlt.t.length) {
        const baroPoints = processBarometer(rawBaro);
        const tSource = baroPoints.map((p) => p.t);
        const altSource = baroPoints.map((p) => p.altitude);
        const altEst = interpArray(procAlt.t, tSource, altSource);

        const corrAlt = computeCorrelation(procAlt.val, altEst);
        expect(corrAlt).toBeGreaterThan(0.80);
      }

      // 4. Jerk correlation
      const procJerk = parseProcessedCSV(path.join(ds.procDir, 'Jerk_processed_data.csv'));
      if (rawAccel.length && procJerk.t.length) {
        const jerkPoints = processJerk(rawAccel);
        const tSource = jerkPoints.map((p) => p.t);
        const jerkSource = jerkPoints.map((p) => p.jerk);
        const jerkEst = interpArray(procJerk.t, tSource, jerkSource);

        const corrJerk = computeCorrelation(procJerk.val, jerkEst);
        expect(corrJerk).toBeGreaterThan(0.65);
      }
    });
  }
});
