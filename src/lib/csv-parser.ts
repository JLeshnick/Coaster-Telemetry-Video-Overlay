import Papa from 'papaparse';
import type { RawRow } from './types';

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Alias map: normalized variant → canonical name
const ALIASES: Record<string, string> = {
  secondselapsed: 'seconds_elapsed',
  elapsed: 'seconds_elapsed',
  loggingtime: 'seconds_elapsed',
  time: 'time',
  timestamp: 'time',
  x: 'x', y: 'y', z: 'z',
  accelerationx: 'x', accelerationy: 'y', accelerationz: 'z',
  rotationratex: 'rot_x', rotationratey: 'rot_y', rotationratez: 'rot_z',
  latitude: 'latitude', longitude: 'longitude',
  altitude: 'altitude', speed: 'speed', bearing: 'bearing',
  course: 'bearing',
  horizontalaccuracy: 'h_accuracy', verticalaccuracy: 'v_accuracy',
  pressure: 'pressure', relativealtitude: 'relative_altitude',
  bpm: 'bpm', heartrate: 'bpm',
  yaw: 'yaw', roll: 'roll', pitch: 'pitch',
  qw: 'qw', qx: 'qx', qy: 'qy', qz: 'qz',
  dbfs: 'dbfs', peakholddbfs: 'dbfs',
};

// Nanosecond Unix timestamps are ~1.78e18 for year 2026. Any seconds_elapsed
// value larger than 1e12 is almost certainly a nanosecond timestamp, not seconds.
const NANOSEC_THRESHOLD = 1e12;

export interface ParsedCSV {
  rows: RawRow[];
  headers: string[];
  rowCount: number;
}

export function parseCSV(file: File): Promise<ParsedCSV> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data.length) {
          resolve({ rows: [], headers: [], rowCount: 0 });
          return;
        }

        // Build header normalization map
        const rawHeaders = results.meta.fields ?? [];
        const headerMap: Record<string, string> = {};
        for (const h of rawHeaders) {
          const norm = normalizeKey(h);
          headerMap[h] = ALIASES[norm] ?? norm;
        }

        const hasElapsed = Object.values(headerMap).includes('seconds_elapsed');
        const hasTime = Object.values(headerMap).includes('time');
        let timeOffset: number | null = null;

        const rows: RawRow[] = results.data.map((rawRow) => {
          const row: RawRow = { seconds_elapsed: 0 };
          for (const [origKey, canonical] of Object.entries(headerMap)) {
            const val = rawRow[origKey];
            row[canonical] = typeof val === 'number' ? val : parseFloat(String(val ?? '0')) || 0;
          }

          if (!hasElapsed && hasTime) {
            const t = row['time'] as number;
            if (timeOffset === null) timeOffset = t;
            row.seconds_elapsed = (t - timeOffset) / 1e9;
          }

          return row;
        });

        if (!rows.length) {
          resolve({ rows: [], headers: Object.values(headerMap), rowCount: 0 });
          return;
        }

        // WatchLocation (and some other Watch sensors) export seconds_elapsed as
        // nanosecond Unix timestamps instead of actual elapsed seconds.
        // Detect this and convert: subtract the minimum and divide by 1e9.
        const firstElapsed = rows[0].seconds_elapsed;
        if (Math.abs(firstElapsed) >= NANOSEC_THRESHOLD) {
          const minT = Math.min(...rows.map((r) => r.seconds_elapsed as number));
          for (const r of rows) {
            r.seconds_elapsed = ((r.seconds_elapsed as number) - minT) / 1e9;
          }
        } else if (firstElapsed !== 0 && Math.abs(firstElapsed) < 1e9) {
          // Starts at non-zero (e.g. -1.5s before recording) — normalize to 0
          for (const r of rows) r.seconds_elapsed = (r.seconds_elapsed as number) - firstElapsed;
        }

        // Deduplicate rows with identical seconds_elapsed (WatchLocation has dupes)
        const seen = new Set<number>();
        const deduped = rows.filter((r) => {
          const t = r.seconds_elapsed as number;
          if (seen.has(t)) return false;
          seen.add(t);
          return true;
        });

        resolve({ rows: deduped, headers: Object.values(headerMap), rowCount: deduped.length });
      },
      error: (err) => reject(new Error(err.message)),
    });
  });
}
