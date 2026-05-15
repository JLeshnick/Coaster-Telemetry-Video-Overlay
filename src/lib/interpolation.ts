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
  const trackPoints: TrackPoint[] = inputs.location.map((p, i) => {
    const t = p.t;
    const gForce = interp(inputs.accel, t, (a) => (a as AccelPoint).gForce);
    return {
      x: p.trackX, y: p.trackY,
      z: interp(inputs.baro, t, (b) => (b as BaroPoint).altitude) ?? p.altitude,
      t, speed: p.speed, gForce,
    };
  });

  return { timeline, chartData, trackPoints, duration };
}
