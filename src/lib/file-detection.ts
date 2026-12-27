import type { DetectedFile, SensorType } from './types';

// Ordered by priority.
const FILENAME_PATTERNS: Array<{ sensor: SensorType; patterns: RegExp[] }> = [
  { sensor: 'accelerometer', patterns: [/^accelerometer(?!uncal)/i, /^g_force_processed/i, /^g_force/i, /^gforce/i] },
  { sensor: 'location',      patterns: [/^watchlocation/i, /^location(?!data)/i, /^track_length_processed/i, /^track_length/i, /^gps_processed/i] },
  { sensor: 'locationPhone', patterns: [/^location(?!data)/i] },  // Location.csv only
  { sensor: 'barometer',     patterns: [/^watchbarometer/i, /^barometer/i, /^height_processed/i, /^altitude_processed/i, /^height/i, /^altitude/i] },
  { sensor: 'speed',         patterns: [/^speed_processed/i, /^speed/i, /^velocity_processed/i] },
  { sensor: 'bankAngle',     patterns: [/^inversions_processed/i, /^inversions/i, /^bank_angle_processed/i, /^bank_angle/i, /^bankangle/i] },
  { sensor: 'jerk',          patterns: [/^jerk_processed/i, /^jerk/i] },
  { sensor: 'energy',        patterns: [/^energy_processed/i, /^energy/i] },
  { sensor: 'heartRate',     patterns: [/^heartrate/i, /^heart_rate_processed/i, /^heart_rate/i] },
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
  'gravity', 'microphone', 'magnetometer', 'speed', 'bankAngle', 'jerk', 'energy'
];

export { REQUIRED_SENSORS, OPTIONAL_SENSORS };

/** Sensor types the telemetry worker should attempt to parse. */
export const PIPELINE_SENSORS: SensorType[] = [
  ...REQUIRED_SENSORS,
  ...OPTIONAL_SENSORS,
];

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
  const hasDynamics = found.has('accelerometer') || found.has('speed');
  const hasSpatial = found.has('location') || found.has('barometer');

  // If we have either valid processed set or raw required set, allow proceed
  if (hasDynamics && (hasSpatial || found.size >= 2)) {
    return [];
  }

  const missing: SensorType[] = [];
  if (!found.has('accelerometer') && !found.has('speed')) missing.push('accelerometer');
  if (!found.has('location') && !found.has('barometer')) missing.push('location');
  return missing;
}
