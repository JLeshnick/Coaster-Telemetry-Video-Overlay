import type { DetectedFile, SensorType } from './types';

// Ordered by priority. WatchLocation is listed before Location so it wins when
// both are present — the Watch GPS updates at ~3 Hz vs ~1 Hz for iPhone GPS,
// giving more data points and better speed tracking.
const FILENAME_PATTERNS: Array<{ sensor: SensorType; patterns: RegExp[] }> = [
  { sensor: 'accelerometer', patterns: [/^accelerometer(?!uncal)/i] },
  { sensor: 'location', patterns: [/^watchlocation/i, /^location(?!data)/i] },
  { sensor: 'barometer', patterns: [/^watchbarometer/i, /^barometer/i] },
  { sensor: 'heartRate', patterns: [/^heartrate/i] },
  { sensor: 'gyroscope', patterns: [/^gyroscope(?!uncal)/i] },
  { sensor: 'orientation', patterns: [/^orientation/i] },
  { sensor: 'gravity', patterns: [/^gravity/i] },
  { sensor: 'microphone', patterns: [/^microphone/i] },
  { sensor: 'magnetometer', patterns: [/^magnetometer(?!uncal)/i] },
  { sensor: 'metadata', patterns: [/^metadata/i] },
];

const REQUIRED_SENSORS: SensorType[] = ['accelerometer', 'location'];
const OPTIONAL_SENSORS: SensorType[] = [
  'barometer', 'heartRate', 'gyroscope', 'orientation',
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
  // Collect all candidates, then resolve conflicts by preferred source
  const candidates = new Map<SensorType, Array<{ file: File; priority: number }>>();

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.csv')) continue;
    const base = file.name.replace(/\.csv$/i, '');

    for (let i = 0; i < FILENAME_PATTERNS.length; i++) {
      const { sensor, patterns } = FILENAME_PATTERNS[i];
      for (let j = 0; j < patterns.length; j++) {
        if (patterns[j].test(base)) {
          if (!candidates.has(sensor)) candidates.set(sensor, []);
          // Lower j = higher priority (WatchLocation before Location)
          candidates.get(sensor)!.push({ file, priority: j });
          break;
        }
      }
    }
  }

  const detected: DetectedFile[] = [];
  for (const [sensor, matches] of candidates) {
    // Pick the candidate with the lowest priority index (most preferred)
    matches.sort((a, b) => a.priority - b.priority);
    detected.push({ sensor, file: matches[0].file });
  }

  return detected;
}

export function getMissingRequired(detected: DetectedFile[]): SensorType[] {
  const found = new Set(detected.map((d) => d.sensor));
  return REQUIRED_SENSORS.filter((s) => !found.has(s));
}
