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
  horizontalaccuracy: 'h_accuracy', verticalaccuracy: 'v_accuracy',
  pressure: 'pressure', relativealtitude: 'relative_altitude',
  bpm: 'bpm', heartrate: 'bpm',
  yaw: 'yaw', roll: 'roll', pitch: 'pitch',
  qw: 'qw', qx: 'qx', qy: 'qy', qz: 'qz',
  dbfs: 'dbfs', peakholddbfs: 'dbfs',
};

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

        // Find seconds_elapsed or derive from time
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
            // Convert Unix nanosecond timestamp to elapsed seconds
            const t = row['time'] as number;
            if (timeOffset === null) timeOffset = t;
            row.seconds_elapsed = (t - timeOffset) / 1e9;
          }

          return row;
        });

        // If seconds_elapsed starts at non-zero (some devices), normalize to 0
        if (rows.length > 0) {
          const first = rows[0].seconds_elapsed;
          if (first !== 0 && Math.abs(first) < 1e9) {
            for (const r of rows) r.seconds_elapsed -= first;
          }
        }

        resolve({ rows, headers: Object.values(headerMap), rowCount: rows.length });
      },
      error: (err) => reject(new Error(err.message)),
    });
  });
}
