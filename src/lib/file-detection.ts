import type { DetectedFile, SensorType } from './types';

// Ordered by priority. WatchLocation is listed before Location so it wins 'location'
// when both are present (Watch GPS ~3 Hz vs iPhone ~1 Hz).
// Location.csv is ALSO captured as 'locationPhone' when WatchLocation is the primary,
// so the pipeline can merge both for a denser, more accurate GPS track.
const FILENAME_PATTERNS: Array<{ sensor: SensorType; patterns: RegExp[] }> = [
  { sensor: 'accelerometer', patterns: [/^accelerometer(?!uncal)/i] },
  { sensor: 'location',      patterns: [/^watchlocation/i, /^location(?!data)/i] },
  { sensor: 'locationPhone', patterns: [/^location(?!data)/i] },  // Location.csv only
  { sensor: 'barometer',     patterns: [/^watchbarometer/i, /^barometer/i] },
  { sensor: 'heartRate',     patterns: [/^heartrate/i] },
  { sensor: 'gyroscope',     patterns: [/^gyroscope(?!uncal)/i] },
  { sensor: 'orientation',   patterns: [/^orientation/i] },
  { sensor: 'gravity',       patterns: [/^gravity/i] },
  { sensor: 'microphone',    patterns: [/^microphone/i] },
  { sensor: 'magnetometer',  patterns: [/^magnetometer(?!uncal)/i] },
  { sensor: 'metadata',      patterns: [/^metadata/i] },
];

const REQUIRED_SENSORS: SensorType[] = ['accelerometer', 'location'];
const OPTIONAL_SENSORS: SensorType[] = [
  'locationPhone', 'barometer', 'heartRate', 'gyroscope', 'orientation',
  'gravity', 'microphone', 'magnetometer',
];

export { REQUIRED_SENSORS, OPTIONAL_SENSORS };

function detectSensor(filename: string): SensorType | null {
  const base = filename.replace(/\.csv$/i, '');
  for (const { sensor, patterns } of FILENAME_PATTERNS) {
    if (patterns.some((p) => p.test(base))) return sensor;
  }
  return null;
}

export function detectFiles(files: File[]): DetectedFile[] {
  const candidates = new Map<SensorType, Array<{ file: File; priority: number }>>();

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.csv')) continue;
    const base = file.name.replace(/\.csv$/i, '');

    for (let i = 0; i < FILENAME_PATTERNS.length; i++) {
      const { sensor, patterns } = FILENAME_PATTERNS[i];
      for (let j = 0; j < patterns.length; j++) {
        if (patterns[j].test(base)) {
          if (!candidates.has(sensor)) candidates.set(sensor, []);
          candidates.get(sensor)!.push({ file, priority: j });
          break;
        }
      }
    }
  }

  const detected: DetectedFile[] = [];
  for (const [sensor, matches] of candidates) {
    matches.sort((a, b) => a.priority - b.priority);
    detected.push({ sensor, file: matches[0].file });
  }

  // If 'location' and 'locationPhone' resolved to the same file (no WatchLocation present),
  // drop 'locationPhone' — there's nothing extra to merge.
  const locationEntry = detected.find((d) => d.sensor === 'location');
  const phoneEntry = detected.find((d) => d.sensor === 'locationPhone');
  if (locationEntry && phoneEntry && locationEntry.file.name === phoneEntry.file.name) {
    const idx = detected.indexOf(phoneEntry);
    detected.splice(idx, 1);
  }

  return detected;
}

export function getMissingRequired(detected: DetectedFile[]): SensorType[] {
  const found = new Set(detected.map((d) => d.sensor));
  // 'location' is required; 'locationPhone' is optional secondary
  return REQUIRED_SENSORS.filter((s) => !found.has(s));
}
