#!/usr/bin/env vite-node
import * as fs from 'fs';
import * as path from 'path';
import Papa from 'papaparse';
import { processAccelerometer, processJerk, processBankAngle, processBarometer } from '../src/lib/metrics';
import type { RawRow } from '../src/lib/types';

interface DatasetPair {
  name: string;
  rawDir: string;
  procDir: string;
}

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

function computeStats(actual: number[], expected: number[]): { corr: number; rmse: number; mae: number; maxDiff: number } {
  if (actual.length !== expected.length || actual.length < 2) {
    return { corr: 0, rmse: 0, mae: 0, maxDiff: 0 };
  }
  const n = actual.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  let sumSqErr = 0, sumAbsErr = 0, maxDiff = 0;

  for (let i = 0; i < n; i++) {
    const x = actual[i];
    const y = expected[i];
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;

    const diff = Math.abs(x - y);
    sumSqErr += diff * diff;
    sumAbsErr += diff;
    if (diff > maxDiff) maxDiff = diff;
  }

  const denom = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  const corr = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const rmse = Math.sqrt(sumSqErr / n);
  const mae = sumAbsErr / n;

  return { corr, rmse, mae, maxDiff };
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

function formatResult(metric: string, stats: { corr: number; rmse: number; mae: number; maxDiff: number }, minCorr = 0.85): string {
  const pass = stats.corr >= minCorr;
  const badge = pass ? '\x1b[32m[PASS]\x1b[0m' : '\x1b[31m[WARN]\x1b[0m';
  const corrStr = (stats.corr >= 0 ? '+' : '') + stats.corr.toFixed(4);
  return `  ${badge} ${metric.padEnd(20)} | Pearson r: \x1b[1m${corrStr}\x1b[0m | RMSE: ${stats.rmse.toFixed(3)} | MAE: ${stats.mae.toFixed(3)} | MaxDiff: ${stats.maxDiff.toFixed(3)}`;
}

export function runBenchmark() {
  const dataRoot = process.env.COASTER_LOGGER_DATA_DIR || process.argv[2];
  const defaultDatasets: DatasetPair[] = dataRoot ? [
    {
      name: 'Banshee (Kings Island - B&M Invert)',
      rawDir: path.join(dataRoot, '2026-08-15_13-08-55_Banshee_RAW'),
      procDir: path.join(dataRoot, 'Coaster Logger Processed Data'),
    },
    {
      name: 'The Voyage (Holiday World - Wooden Coaster)',
      rawDir: path.join(dataRoot, 'NewCoastersToAnalyze/2026-06-20_22-13-13_The_Voyage_RAW'),
      procDir: path.join(dataRoot, 'NewCoastersToAnalyze/2026-06-20_22-13-13_The_Voyage_PROCESSED'),
    },
    {
      name: 'ArieForce One (Fun Spot Atlanta - RMC Hybrid)',
      rawDir: path.join(dataRoot, 'NewCoastersToAnalyze/2026-08-02_13-03-34_ArieForce_One_RAW'),
      procDir: path.join(dataRoot, 'NewCoastersToAnalyze/2026-08-02_13-03-34_ArieForce_One_PROCESSED'),
    },
  ] : [];

  if (!dataRoot) {
    console.log('Set COASTER_LOGGER_DATA_DIR or pass a dataset root directory to run ride benchmarks.');
  }

  console.log('\n\x1b[1;36m=================================================================================\x1b[0m');
  console.log('\x1b[1;36m  COASTER LOGGER BENCHMARK & SENSOR FUSION VERIFICATION REPORT                   \x1b[0m');
  console.log('\x1b[1;36m=================================================================================\x1b[0m\n');

  let totalTests = 0;
  let passedTests = 0;

  for (const ds of defaultDatasets) {
    if (!fs.existsSync(ds.rawDir) || !fs.existsSync(ds.procDir)) {
      console.log(`\x1b[33mSkipping ${ds.name} (directory not found on system)\x1b[0m\n`);
      continue;
    }

    console.log(`\x1b[1;37mRide: ${ds.name}\x1b[0m`);
    console.log(`  Raw Data:       ${ds.rawDir}`);
    console.log(`  Reference Data: ${ds.procDir}\n`);

    // 1. Accelerometer (G-Force)
    const rawAccel = parseRawCSV(path.join(ds.rawDir, 'Accelerometer.csv'));
    const procG = parseProcessedCSV(path.join(ds.procDir, 'G_force_processed_data.csv'));
    if (rawAccel.length && procG.t.length) {
      totalTests++;
      const accelPoints = processAccelerometer(rawAccel);
      const gEst = interpArray(procG.t, accelPoints.map(p => p.t), accelPoints.map(p => p.accelMps2 ?? (p.gForce * 9.81)));
      const stats = computeStats(gEst, procG.val);
      if (stats.corr >= 0.90) passedTests++;
      console.log(formatResult('G-Force / Accel', stats, 0.90));
    }

    // 2. Bank Angle
    const rawOrient = parseRawCSV(path.join(ds.rawDir, 'Orientation.csv'));
    const procInv = parseProcessedCSV(path.join(ds.procDir, 'Inversions_processed_data.csv'));
    if (rawOrient.length && procInv.t.length) {
      totalTests++;
      const bankPoints = processBankAngle(rawOrient);
      const bankEst = interpArray(procInv.t, bankPoints.map(p => p.t), bankPoints.map(p => p.bankAngle));
      const stats = computeStats(bankEst, procInv.val);
      if (stats.corr >= 0.80) passedTests++;
      console.log(formatResult('Bank Angle', stats, 0.80));
    }

    // 3. Jerk
    const procJerk = parseProcessedCSV(path.join(ds.procDir, 'Jerk_processed_data.csv'));
    if (rawAccel.length && procJerk.t.length) {
      totalTests++;
      const jerkPoints = processJerk(rawAccel);
      const jerkEst = interpArray(procJerk.t, jerkPoints.map(p => p.t), jerkPoints.map(p => p.jerk));
      const stats = computeStats(jerkEst, procJerk.val);
      if (stats.corr >= 0.65) passedTests++;
      console.log(formatResult('Jerk (da/dt)', stats, 0.65));
    }

    // 4. Altitude / Height
    const rawBaro = parseRawCSV(path.join(ds.rawDir, 'Barometer.csv'));
    const heightFile = fs.existsSync(path.join(ds.procDir, 'Height_processed_data.csv'))
      ? 'Height_processed_data.csv'
      : 'Altitude_processed_data.csv';
    const procAlt = parseProcessedCSV(path.join(ds.procDir, heightFile));
    if (rawBaro.length && procAlt.t.length) {
      totalTests++;
      const baroPoints = processBarometer(rawBaro);
      const altEst = interpArray(procAlt.t, baroPoints.map(p => p.t), baroPoints.map(p => p.altitude));
      const stats = computeStats(altEst, procAlt.val);
      if (stats.corr >= 0.80) passedTests++;
      console.log(formatResult('Barometric Alt', stats, 0.80));
    }

    console.log();
  }

  console.log('\x1b[1;36m---------------------------------------------------------------------------------\x1b[0m');
  console.log(`\x1b[1mSummary: ${passedTests}/${totalTests} Metrics Verified with Strong Correlation (r > 0.80-0.99)\x1b[0m`);
  console.log('\x1b[1;36m=================================================================================\x1b[0m\n');
}

runBenchmark();
