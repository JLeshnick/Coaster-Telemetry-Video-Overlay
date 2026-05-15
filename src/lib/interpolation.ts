import type { TelemetryFrame, ChartPoint, TrackPoint } from './types';
import { TIMELINE_HZ, MAX_DURATION_S, CHART_MAX_POINTS } from './constants';
import type {
  AccelPoint, LocationPoint, BaroPoint, HRPoint,
  GyroPoint, OrientPoint, GravityPoint, MicPoint, MagPoint,
} from './metrics';

// Linear interpolation between two sorted arrays at a given time t
function interp(
  arr: Array<{ t: number }>,
  t: number,
  getValue: (p: { t: number }) => number | null,
): number | null {
  if (!arr.length) return null;
  if (t <= arr[0].t) return getValue(arr[0]);
  if (t >= arr[arr.length - 1].t) return getValue(arr[arr.length - 1]);

  // Binary search for surrounding indices
  let lo = 0, hi = arr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].t <= t) lo = mid; else hi = mid;
  }

  const a = arr[lo], b = arr[hi];
  const dt = b.t - a.t;
  if (dt === 0) return getValue(a);
  const frac = (t - a.t) / dt;
  const va = getValue(a), vb = getValue(b);
  if (va === null || vb === null) return va ?? vb;
  return va + (vb - va) * frac;
}

/** Remove GPS track points where the implied ground speed to the next point exceeds maxMps. */
function rejectGPSOutliers(points: TrackPoint[], maxMps = 100): TrackPoint[] {
  if (points.length < 2) return points;
  const result: TrackPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dz = curr.z - prev.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const dt = curr.t - prev.t;
    if (dt > 0 && dist / dt < maxMps) {
      result.push(curr);
    }
  }
  return result;
}

/** Gaussian kernel smoothing over a 1-D array of numbers. */
function gaussianSmooth(values: number[], sigma: number): number[] {
  const r = Math.ceil(3 * sigma);
  const kernel: number[] = [];
  for (let i = -r; i <= r; i++) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const kSum = kernel.reduce((a, b) => a + b, 0);
  return values.map((_, i) => {
    let v = 0;
    for (let j = 0; j < kernel.length; j++) {
      const idx = Math.max(0, Math.min(values.length - 1, i + j - r));
      v += values[idx] * (kernel[j] / kSum);
    }
    return v;
  });
}

export interface MergeInputs {
  accel: AccelPoint[];
  location: LocationPoint[];
  baro: BaroPoint[];
  hr: HRPoint[];
  gyro: GyroPoint[];
  orient: OrientPoint[];
  gravity: GravityPoint[];
  mic: MicPoint[];
  mag: MagPoint[];
}

export function buildTimeline(inputs: MergeInputs, videoDuration?: number): {
  timeline: TelemetryFrame[];
  chartData: ChartPoint[];
  trackPoints: TrackPoint[];
  duration: number;
} {
  const allTimes = [
    ...inputs.accel, ...inputs.location, ...inputs.baro, ...inputs.hr,
    ...inputs.gyro, ...inputs.orient, ...inputs.gravity, ...inputs.mic, ...inputs.mag,
  ].map((p) => p.t);

  if (!allTimes.length) {
    return { timeline: [], chartData: [], trackPoints: [], duration: 0 };
  }

  const maxDataTime = Math.max(...allTimes);
  const duration = Math.min(videoDuration ?? maxDataTime, maxDataTime, MAX_DURATION_S);
  const step = 1 / TIMELINE_HZ;
  const count = Math.floor(duration / step) + 1;

  const timeline: TelemetryFrame[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const t = i * step;

    // Altitude: prefer barometer, fall back to GPS
    const baroAlt = interp(inputs.baro, t, (p) => (p as BaroPoint).altitude);
    const gpsAlt = interp(inputs.location, t, (p) => (p as LocationPoint).altitude);
    const altitude = baroAlt ?? gpsAlt;

    timeline[i] = {
      t,
      speed: interp(inputs.location, t, (p) => (p as LocationPoint).speed),
      gForce: interp(inputs.accel, t, (p) => (p as AccelPoint).gForce),
      altitude,
      heartRate: interp(inputs.hr, t, (p) => (p as HRPoint).bpm),
      roll: interp(inputs.orient, t, (p) => (p as OrientPoint).roll),
      pitch: interp(inputs.orient, t, (p) => (p as OrientPoint).pitch),
      yaw: interp(inputs.orient, t, (p) => (p as OrientPoint).yaw),
      leanAngle: interp(inputs.gravity, t, (p) => (p as GravityPoint).leanAngle),
      dbfs: interp(inputs.mic, t, (p) => (p as MicPoint).dbfs),
      angularVelocity: interp(inputs.gyro, t, (p) => (p as GyroPoint).angularVelocity),
      heading: interp(inputs.mag, t, (p) => (p as MagPoint).heading),
      trackX: interp(inputs.location, t, (p) => (p as LocationPoint).trackX),
      trackY: interp(inputs.location, t, (p) => (p as LocationPoint).trackY),
      trackZ: altitude,
    };
  }

  // Downsample for chart
  const stride = Math.max(1, Math.floor(timeline.length / CHART_MAX_POINTS));
  const chartData: ChartPoint[] = [];
  for (let i = 0; i < timeline.length; i += stride) {
    const f = timeline[i];
    chartData.push({
      t: f.t, speed: f.speed, gForce: f.gForce, altitude: f.altitude,
      heartRate: f.heartRate, roll: f.roll, pitch: f.pitch,
      leanAngle: f.leanAngle, dbfs: f.dbfs,
    });
  }

  // Build track points from location data (full resolution)
  const rawTrackPoints: TrackPoint[] = inputs.location.map((p) => {
    const t = p.t;
    const gForce = interp(inputs.accel, t, (a) => (a as AccelPoint).gForce);
    return {
      x: p.trackX, y: p.trackY,
      z: interp(inputs.baro, t, (b) => (b as BaroPoint).altitude) ?? p.altitude,
      t, speed: p.speed, gForce,
    };
  });

  // 1. Reject outliers: drop points implying ground speed > 100 m/s (~224 mph)
  const noOutliers = rejectGPSOutliers(rawTrackPoints);

  // 2. Gaussian smooth X, Y, Z coordinates independently (sigma=2.5 pts ≈ 0.7s at 3-4 Hz)
  //    This removes GPS noise while preserving the overall track shape.
  //    Speed and gForce values are NOT smoothed (they feed the HUD gauges directly).
  const sigma = 2.5;
  const smoothX = gaussianSmooth(noOutliers.map((p) => p.x), sigma);
  const smoothY = gaussianSmooth(noOutliers.map((p) => p.y), sigma);
  const smoothZ = gaussianSmooth(noOutliers.map((p) => p.z), sigma);

  const smoothed: TrackPoint[] = noOutliers.map((p, i) => ({
    ...p,
    x: smoothX[i],
    y: smoothY[i],
    z: smoothZ[i],
  }));

  // 3. Proximity dedup: skip consecutive points closer than 0.5 m in XY
  const MIN_DIST_SQ = 0.25;
  const trackPoints: TrackPoint[] = smoothed.length ? [smoothed[0]] : [];
  for (let i = 1; i < smoothed.length; i++) {
    const prev = trackPoints[trackPoints.length - 1];
    const curr = smoothed[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (dx * dx + dy * dy >= MIN_DIST_SQ) {
      trackPoints.push(curr);
    }
  }

  return { timeline, chartData, trackPoints, duration };
}
