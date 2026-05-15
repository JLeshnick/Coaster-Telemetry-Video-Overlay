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
  /** Unix time (seconds) at which t=0 occurs in this file. Used to align two GPS sources. */
  epochSeconds: number | null;
}

export function parseCSV(file: File): Promise<ParsedCSV> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data.length) {
          resolve({ rows: [], headers: [], rowCount: 0, epochSeconds: null });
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
          resolve({ rows: [], headers: Object.values(headerMap), rowCount: 0, epochSeconds: null });
          return;
        }

        // WatchLocation exports seconds_elapsed in two formats mixed together:
        //   Type A: nanosecond Unix timestamps (~1.78e18) — needs conversion
        //   Type B: already-converted elapsed seconds (e.g. 22.9, 40.5) — keep as-is
        // We detect per-row and only convert Type A rows, anchoring them to the
        // earliest nanosecond timestamp as the zero reference.
        let minNano = Infinity;
        let hasNano = false;
        for (const r of rows) {
          const val = r.seconds_elapsed as number;
          if (Math.abs(val) >= NANOSEC_THRESHOLD) {
            hasNano = true;
            if (val < minNano) minNano = val;
          }
        }

        let epochSeconds: number | null = null;

        if (hasNano) {
          epochSeconds = minNano / 1e9;
          for (const r of rows) {
            const val = r.seconds_elapsed as number;
            if (Math.abs(val) >= NANOSEC_THRESHOLD) {
              r.seconds_elapsed = (val - minNano) / 1e9;
            }
            // Type B rows with already-converted seconds stay unchanged
          }
        } else {
          // All rows are pre-converted seconds; normalize to start at 0.
          // Capture Unix epoch from the 'time' column of the first row if available.
          if (hasTime) {
            const firstTime = rows[0]['time'] as number;
            if (Math.abs(firstTime) >= NANOSEC_THRESHOLD) {
              epochSeconds = firstTime / 1e9;
            }
          }
          const firstElapsed = rows[0].seconds_elapsed as number;
          if (firstElapsed !== 0 && Math.abs(firstElapsed) < 1e9) {
            for (const r of rows) r.seconds_elapsed = (r.seconds_elapsed as number) - firstElapsed;
          }
        }

        // Sort by time so both formats interleave correctly before dedup
        rows.sort((a, b) => (a.seconds_elapsed as number) - (b.seconds_elapsed as number));

        // Deduplicate with 1ms tolerance — handles float imprecision from two-format merge
        const DEDUP_TOLERANCE = 0.001;
        const deduped: RawRow[] = [];
        let lastT = -Infinity;
        for (const r of rows) {
          const t = r.seconds_elapsed as number;
          if (t - lastT >= DEDUP_TOLERANCE) {
            deduped.push(r);
            lastT = t;
          }
        }

        resolve({ rows: deduped, headers: Object.values(headerMap), rowCount: deduped.length, epochSeconds });
      },
      error: (err) => reject(new Error(err.message)),
    });
  });
}
