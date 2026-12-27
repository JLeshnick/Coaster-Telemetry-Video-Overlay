import Papa from 'papaparse';
import type { RawRow, SensorType } from './types';

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Alias map: normalized variant → canonical name
const ALIASES: Record<string, string> = {
  secondselapsed: 'seconds_elapsed',
  elapsed: 'seconds_elapsed',
  loggingtime: 'seconds_elapsed',
  times: 'seconds_elapsed',
  time: 'time',
  timestamp: 'time',
  x: 'x', y: 'y', z: 'z',
  xft: 'x', yft: 'y', zft: 'z',
  accelerationx: 'x', accelerationy: 'y', accelerationz: 'z',
  accelerationg: 'gForce', acceleration: 'gForce', gforce: 'gForce',
  rotationratex: 'rot_x', rotationratey: 'rot_y', rotationratez: 'rot_z',
  latitude: 'latitude', longitude: 'longitude',
  altitude: 'altitude', altitudeft: 'relative_altitude',
  verticaldisplacementft: 'relative_altitude', relativeheightft: 'relative_altitude',
  heightft: 'relative_altitude', height: 'relative_altitude',
  speedmph: 'speed', speedms: 'speed', speed: 'speed', velocity: 'speed',
  bearing: 'bearing', course: 'bearing',
  horizontalaccuracy: 'h_accuracy', verticalaccuracy: 'v_accuracy',
  pressure: 'pressure', relativealtitude: 'relative_altitude',
  bpm: 'bpm', heartrate: 'bpm', heartratebpm: 'bpm',
  yaw: 'yaw', roll: 'roll', pitch: 'pitch',
  inversionbankdeg: 'bankAngle', inversionsdeg: 'bankAngle', inversions: 'bankAngle',
  bankangledeg: 'bankAngle', bankangle: 'bankAngle',
  jerkg: 'jerk', jerkms3: 'jerk', jerkgs: 'jerk', jerk: 'jerk',
  kineticenergyj: 'kineticEnergy', kineticenergy: 'kineticEnergy',
  potentialenergyj: 'potentialEnergy', potentialenergy: 'potentialEnergy',
  qw: 'qw', qx: 'qx', qy: 'qy', qz: 'qz',
  dbfs: 'dbfs', peakholddbfs: 'dbfs',
};

/**
 * Normalizes absolute or high-resolution timestamps to Unix seconds.
 * 
 * Auto-detects units:
 * - Nanoseconds: >= 1e17 (e.g. ~1.78e18 ns)
 * - Microseconds: 1e14 to 1e17 (e.g. ~1.78e15 µs)
 * - Milliseconds: 1e11 to 1e14 (e.g. ~1.78e12 ms)
 * - Seconds: < 1e11 (e.g. ~1.78e9 s or 0..100000 elapsed)
 */
export function normalizeTimestampToSeconds(val: number): number {
  const abs = Math.abs(val);
  if (abs >= 1e17) return val / 1e9;
  if (abs >= 1e14) return val / 1e6;
  if (abs >= 1e11) return val / 1e3;
  return val;
}

export function detectTimestampUnit(val: number): 's' | 'ms' | 'us' | 'ns' {
  const abs = Math.abs(val);
  if (abs >= 1e17) return 'ns';
  if (abs >= 1e14) return 'us';
  if (abs >= 1e11) return 'ms';
  return 's';
}

export type DetectedUnit = 'ft' | 'm' | 'mph' | 'm/s';

export interface ParsedCSV {
  rows: RawRow[];
  headers: string[];
  rowCount: number;
  /** Unix time (seconds) at which t=0 occurs in this file. Used to align multi-sensor / multi-device sources. */
  epochSeconds: number | null;
  /** Non-fatal warnings encountered during parsing. */
  warnings: string[];
  /** Errors that prevented full or valid parsing. */
  errors: string[];
  /** Original header units preserved after canonical renaming (e.g. altitudeft → relative_altitude: ft). */
  detectedUnits: Record<string, DetectedUnit>;
}

const UNIT_BY_NORMALIZED_HEADER: Record<string, DetectedUnit> = {
  altitudeft: 'ft',
  verticaldisplacementft: 'ft',
  relativeheightft: 'ft',
  heightft: 'ft',
  xft: 'ft',
  yft: 'ft',
  zft: 'ft',
  speedmph: 'mph',
  speedms: 'm/s',
};

function emptyParsed(partial: Partial<ParsedCSV> & Pick<ParsedCSV, 'warnings' | 'errors'>): ParsedCSV {
  return {
    rows: [],
    headers: [],
    rowCount: 0,
    epochSeconds: null,
    detectedUnits: {},
    ...partial,
  };
}

function parseFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return isFinite(val) ? val : null;
  }
  const str = String(val).trim();
  if (str === '' || str.toLowerCase() === 'nan' || str.toLowerCase() === 'null') {
    return null;
  }
  const parsed = parseFloat(str);
  return isFinite(parsed) ? parsed : null;
}

/** Compute the median of an array of numbers. */
function computeMedian(arr: number[]): number | null {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function parseCSV(file: File): Promise<ParsedCSV> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        const warnings: string[] = [];
        const errors: string[] = [];

        if (results.errors && results.errors.length > 0) {
          for (const err of results.errors.slice(0, 5)) {
            warnings.push(`Row ${err.row ?? 'unknown'}: ${err.message}`);
          }
        }

        if (!results.data || !results.data.length) {
          resolve(emptyParsed({ warnings, errors: ['File is empty'] }));
          return;
        }

        // Build header normalization map
        const rawHeaders = results.meta.fields ?? [];
        const headerMap: Record<string, string> = {};
        const detectedUnits: Record<string, DetectedUnit> = {};
        for (const h of rawHeaders) {
          const norm = normalizeKey(h);
          const canonical = ALIASES[norm] ?? norm;
          headerMap[h] = canonical;
          const unit = UNIT_BY_NORMALIZED_HEADER[norm];
          if (unit) detectedUnits[canonical] = unit;
        }

        const canonicalHeaders = Object.values(headerMap);
        const hasElapsed = canonicalHeaders.includes('seconds_elapsed');
        const hasTime = canonicalHeaders.includes('time');

        // If no timestamp column exists (e.g. Track_length_processed_data.csv with X, Y), synthesize sequential elapsed time
        const isSpatialOnly = (canonicalHeaders.includes('x') && canonicalHeaders.includes('y')) || canonicalHeaders.includes('gForce') || canonicalHeaders.includes('speed');
        if (!hasElapsed && !hasTime && !isSpatialOnly) {
          errors.push('CSV has no recognizable timestamp or elapsed time column (e.g. seconds_elapsed, loggingTime, time).');
        }

        let timeOffsetSeconds: number | null = null;
        const validRows: RawRow[] = [];
        const epochSamples: number[] = [];

        for (let rowIndex = 0; rowIndex < results.data.length; rowIndex++) {
          const rawRow = results.data[rowIndex];
          if (!rawRow || typeof rawRow !== 'object') continue;

          let rawElapsed: number | null = null;
          let rawTime: number | null = null;
          const rowData: Record<string, any> = {};

          for (const [origKey, canonical] of Object.entries(headerMap)) {
            const val = parseFiniteNumber(rawRow[origKey]);
            if (canonical === 'seconds_elapsed') {
              rawElapsed = val;
            } else if (canonical === 'time') {
              rawTime = val;
              rowData[canonical] = val ?? (rawRow[origKey] as string);
            } else {
              rowData[canonical] = val;
            }
          }

          let secondsElapsed: number | null = null;

          if (rawElapsed !== null) {
            // WatchLocation mixed format check
            // If absolute timestamp >= 1e11 (ms/us/ns), convert to seconds
            if (Math.abs(rawElapsed) >= 1e11) {
              const elapsedSec = normalizeTimestampToSeconds(rawElapsed);
              if (timeOffsetSeconds === null) {
                timeOffsetSeconds = elapsedSec;
              }
              secondsElapsed = elapsedSec - timeOffsetSeconds;
              epochSamples.push(timeOffsetSeconds);
            } else {
              // Already elapsed seconds
              secondsElapsed = rawElapsed;
            }
          } else if (rawTime !== null) {
            const timeSec = normalizeTimestampToSeconds(rawTime);
            if (timeOffsetSeconds === null) {
              timeOffsetSeconds = timeSec;
            }
            secondsElapsed = timeSec - timeOffsetSeconds;
            epochSamples.push(timeOffsetSeconds);
          } else if (isSpatialOnly) {
            // Synthesize 0.3s per point for position-only CSVs
            secondsElapsed = rowIndex * 0.3;
          }

          // If we have both absolute time and elapsed seconds, calculate estimated epoch
          if (rawTime !== null && secondsElapsed !== null) {
            const timeSec = normalizeTimestampToSeconds(rawTime);
            epochSamples.push(timeSec - secondsElapsed);
          }

          if (secondsElapsed !== null && isFinite(secondsElapsed)) {
            validRows.push({
              ...rowData,
              seconds_elapsed: secondsElapsed,
            } as RawRow);
          }
        }

        if (!validRows.length) {
          resolve({
            rows: [],
            headers: canonicalHeaders,
            rowCount: 0,
            epochSeconds: null,
            warnings,
            errors: errors.length > 0 ? errors : ['No valid data rows could be parsed.'],
            detectedUnits,
          });
          return;
        }

        const epochSeconds = computeMedian(epochSamples);

        // Sort by elapsed time before deduplication
        validRows.sort((a, b) => (a.seconds_elapsed as number) - (b.seconds_elapsed as number));

        // Deduplicate with 1ms tolerance
        const DEDUP_TOLERANCE = 0.001;
        const deduped: RawRow[] = [];
        let lastT = -Infinity;
        for (const r of validRows) {
          const t = r.seconds_elapsed as number;
          if (t - lastT >= DEDUP_TOLERANCE) {
            deduped.push(r);
            lastT = t;
          }
        }

        resolve({
          rows: deduped,
          headers: canonicalHeaders,
          rowCount: deduped.length,
          epochSeconds,
          warnings,
          errors,
          detectedUnits,
        });
      },
      error: (err) => reject(new Error(err.message)),
    });
  });
}

/**
 * Validates whether parsed CSV data has required columns and non-empty rows for a given sensor type.
 */
export function validateSensorCSV(sensor: SensorType, parsed: ParsedCSV): { valid: boolean; error?: string } {
  if (!parsed || parsed.rows.length === 0) {
    return { valid: false, error: `No valid data rows found for ${sensor}.` };
  }

  const headers = new Set(parsed.headers);

  switch (sensor) {
    case 'accelerometer': {
      const hasXYZ = (headers.has('x') && headers.has('y') && headers.has('z')) ||
                     (headers.has('accelerationx') && headers.has('accelerationy') && headers.has('accelerationz'));
      const hasDirectG = headers.has('gForce') || headers.has('accelerationg') || headers.has('gforce') || headers.has('acceleration');
      if (!hasXYZ && !hasDirectG) {
        return { valid: false, error: 'Accelerometer CSV is missing required X, Y, Z acceleration columns.' };
      }
      break;
    }
    case 'location':
    case 'locationPhone': {
      const hasCoords = headers.has('latitude') && headers.has('longitude');
      const hasXY = headers.has('x') && headers.has('y');
      if (!hasCoords && !hasXY) {
        return { valid: false, error: 'Location CSV is missing required coordinate columns.' };
      }
      break;
    }
    case 'gyroscope': {
      const hasRot = (headers.has('rot_x') && headers.has('rot_y') && headers.has('rot_z')) ||
                     (headers.has('x') && headers.has('y') && headers.has('z'));
      if (!hasRot) {
        return { valid: false, error: 'Gyroscope CSV is missing rotation rate columns.' };
      }
      break;
    }
    case 'orientation': {
      const hasEuler = headers.has('yaw') || headers.has('roll') || headers.has('pitch');
      const hasQuat = headers.has('qw') || headers.has('qx');
      const hasBank = headers.has('bankAngle') || headers.has('inversionbankdeg') || headers.has('inversionsdeg');
      if (!hasEuler && !hasQuat && !hasBank) {
        return { valid: false, error: 'Orientation CSV is missing Euler angles or Quaternion columns.' };
      }
      break;
    }
    case 'barometer': {
      const hasAlt = headers.has('relative_altitude') || headers.has('relativealtitude') || headers.has('pressure') || headers.has('altitude') || headers.has('verticaldisplacementft') || headers.has('relativeheightft') || headers.has('heightft');
      if (!hasAlt) {
        return { valid: false, error: 'Barometer CSV is missing altitude/pressure columns.' };
      }
      break;
    }
    case 'speed': {
      const hasSpeed = headers.has('speed') || headers.has('speedmph') || headers.has('velocity');
      if (!hasSpeed) {
        return { valid: false, error: 'Speed CSV is missing speed columns.' };
      }
      break;
    }
    case 'bankAngle': {
      const hasBank = headers.has('bankAngle') || headers.has('inversionbankdeg') || headers.has('inversionsdeg') || headers.has('roll');
      if (!hasBank) {
        return { valid: false, error: 'Bank angle CSV is missing inversion/bank columns.' };
      }
      break;
    }
    case 'jerk': {
      const hasJerk = headers.has('jerk') || headers.has('jerkg');
      if (!hasJerk) {
        return { valid: false, error: 'Jerk CSV is missing jerk columns.' };
      }
      break;
    }
    case 'energy': {
      const hasEnergy = headers.has('kineticEnergy') || headers.has('potentialEnergy');
      if (!hasEnergy) {
        return { valid: false, error: 'Energy CSV is missing energy columns.' };
      }
      break;
    }
    case 'heartRate': {
      const hasBpm = headers.has('bpm') || headers.has('heartrate');
      if (!hasBpm) {
        return { valid: false, error: 'Heart rate CSV is missing BPM column.' };
      }
      break;
    }
  }

  return { valid: true };
}
