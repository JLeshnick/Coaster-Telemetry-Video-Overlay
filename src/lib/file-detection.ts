import type { DetectedFile, SensorType } from './types';

// Ordered by priority (more specific first)
const FILENAME_PATTERNS: Array<{ sensor: SensorType; patterns: RegExp[] }> = [
  { sensor: 'accelerometer', patterns: [/^accelerometer(?!uncal)/i] },
  { sensor: 'location', patterns: [/^location/i, /^watchlocation/i] },
  { sensor: 'barometer', patterns: [/^barometer/i, /^watchbarometer/i] },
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
  const seen = new Set<SensorType>();
  const detected: DetectedFile[] = [];

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.csv')) continue;
    const sensor = detectSensor(file.name);
    if (sensor && !seen.has(sensor)) {
      seen.add(sensor);
      detected.push({ sensor, file });
    }
  }

  return detected;
}

export function getMissingRequired(detected: DetectedFile[]): SensorType[] {
  const found = new Set(detected.map((d) => d.sensor));
  return REQUIRED_SENSORS.filter((s) => !found.has(s));
}
