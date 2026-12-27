import type { TelemetryFrame } from './types';
import { wrapHeading, wrapSignedAngle } from './interpolation';

const WINDOW_SIZE = 21; // 0.35s window at 60Hz
const HALF_WIN = Math.floor(WINDOW_SIZE / 2);

const SCALAR_KEYS = [
  'speed', 'gForce', 'altitude', 'heartRate', 'dbfs',
  'angularVelocity', 'lateralG', 'longitudinalG', 'verticalG',
  'jerk', 'kineticEnergy', 'potentialEnergy', 'bankAngle', 'leanAngle',
] as const;

const SIGNED_ANGLE_KEYS = ['roll', 'pitch', 'yaw'] as const;
const HEADING_KEYS = ['heading'] as const;

type ScalarKey = typeof SCALAR_KEYS[number];
type SignedAngleKey = typeof SIGNED_ANGLE_KEYS[number];
type HeadingKey = typeof HEADING_KEYS[number];

function isValidNumber(val: unknown): val is number {
  return typeof val === 'number' && !isNaN(val);
}

/**
 * Moving-average smoother using sliding-window running sums (O(N) per key).
 * Signed attitude angles are averaged on the unit circle and kept in [-180, 180].
 * Compass heading is wrapped to [0, 360). bankAngle / leanAngle stay linear.
 */
export function generateSmoothedTimeline(timeline: TelemetryFrame[]): TelemetryFrame[] {
  if (!timeline.length) return [];
  const N = timeline.length;
  const smoothed: TelemetryFrame[] = new Array(N);

  const scalarState = Object.fromEntries(
    SCALAR_KEYS.map((key) => [key, { sum: 0, count: 0 }]),
  ) as Record<ScalarKey, { sum: number; count: number }>;
  const signedState = Object.fromEntries(
    SIGNED_ANGLE_KEYS.map((key) => [key, { sumCos: 0, sumSin: 0, count: 0 }]),
  ) as Record<SignedAngleKey, { sumCos: number; sumSin: number; count: number }>;
  const headingState = Object.fromEntries(
    HEADING_KEYS.map((key) => [key, { sumCos: 0, sumSin: 0, count: 0 }]),
  ) as Record<HeadingKey, { sumCos: number; sumSin: number; count: number }>;

  const addIndex = (idx: number) => {
    const frame = timeline[idx];
    for (const key of SCALAR_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        scalarState[key].sum += val;
        scalarState[key].count++;
      }
    }
    for (const key of SIGNED_ANGLE_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        const rad = (val * Math.PI) / 180;
        signedState[key].sumCos += Math.cos(rad);
        signedState[key].sumSin += Math.sin(rad);
        signedState[key].count++;
      }
    }
    for (const key of HEADING_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        const rad = (val * Math.PI) / 180;
        headingState[key].sumCos += Math.cos(rad);
        headingState[key].sumSin += Math.sin(rad);
        headingState[key].count++;
      }
    }
  };

  const removeIndex = (idx: number) => {
    const frame = timeline[idx];
    for (const key of SCALAR_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        scalarState[key].sum -= val;
        scalarState[key].count--;
      }
    }
    for (const key of SIGNED_ANGLE_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        const rad = (val * Math.PI) / 180;
        signedState[key].sumCos -= Math.cos(rad);
        signedState[key].sumSin -= Math.sin(rad);
        signedState[key].count--;
      }
    }
    for (const key of HEADING_KEYS) {
      const val = frame[key];
      if (isValidNumber(val)) {
        const rad = (val * Math.PI) / 180;
        headingState[key].sumCos -= Math.cos(rad);
        headingState[key].sumSin -= Math.sin(rad);
        headingState[key].count--;
      }
    }
  };

  let windowStart = 0;
  let windowEnd = -1;

  for (let i = 0; i < N; i++) {
    const start = Math.max(0, i - HALF_WIN);
    const end = Math.min(N - 1, i + HALF_WIN);

    while (windowEnd < end) {
      windowEnd++;
      addIndex(windowEnd);
    }
    while (windowStart < start) {
      removeIndex(windowStart);
      windowStart++;
    }

    const nextFrame = { ...timeline[i] };

    for (const key of SCALAR_KEYS) {
      const { sum, count } = scalarState[key];
      if (count > 0) nextFrame[key] = sum / count;
    }
    for (const key of SIGNED_ANGLE_KEYS) {
      const { sumCos, sumSin, count } = signedState[key];
      if (count > 0) {
        const avgDeg = (Math.atan2(sumSin / count, sumCos / count) * 180) / Math.PI;
        nextFrame[key] = wrapSignedAngle(avgDeg);
      }
    }
    for (const key of HEADING_KEYS) {
      const { sumCos, sumSin, count } = headingState[key];
      if (count > 0) {
        const avgDeg = (Math.atan2(sumSin / count, sumCos / count) * 180) / Math.PI;
        nextFrame[key] = wrapHeading(avgDeg);
      }
    }

    smoothed[i] = nextFrame;
  }

  return smoothed;
}
