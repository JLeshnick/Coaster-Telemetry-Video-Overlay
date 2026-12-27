import type { TelemetryFrame, ChartPoint, TrackPoint } from './types';
import { TIMELINE_HZ, MAX_DURATION_S, CHART_MAX_POINTS } from './constants';
import { METERS_TO_FEET, MPS_TO_MPH } from './geo-utils';
import type {
  AccelPoint, JerkPoint, BankAnglePoint, LocationPoint, BaroPoint, HRPoint,
  GyroPoint, OrientPoint, GravityPoint, MicPoint, MagPoint,
} from './metrics';
import type { FusedPoint } from './sensor-fusion';

// Linear interpolation between two sorted arrays at a given time t
export function interp(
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

export type AngleWrap = 'heading' | 'signed';

export function wrapHeading(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function wrapSignedAngle(deg: number): number {
  return ((deg + 180) % 360 + 360) % 360 - 180;
}

// Angular interpolation between two sorted arrays at a given time t (shortest path).
// Compass heading/bearing wrap to [0, 360). Signed attitude angles stay in [-180, 180].
export function interpAngle(
  arr: Array<{ t: number }>,
  t: number,
  getValue: (p: { t: number }) => number | null,
  wrap: AngleWrap = 'signed',
): number | null {
  if (!arr.length) return null;
  if (t <= arr[0].t) return getValue(arr[0]);
  if (t >= arr[arr.length - 1].t) return getValue(arr[arr.length - 1]);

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

  let diff = vb - va;
  // Normalize difference to [-180, 180] to find shortest path
  diff = wrapSignedAngle(diff);
  const interpolated = va + diff * frac;
  return wrap === 'heading' ? wrapHeading(interpolated) : wrapSignedAngle(interpolated);
}

/** Remove GPS track points where the implied ground speed to the next point exceeds maxFps. Default ~100 m/s. */
export function rejectGPSOutliers(points: TrackPoint[], maxFps = 100 * METERS_TO_FEET): TrackPoint[] {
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
    if (dt > 0 && dist / dt < maxFps) {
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
  jerk?: JerkPoint[];
  bankAngle?: BankAnglePoint[];
  speedData?: Array<{ t: number; speed: number }>;
  energyData?: Array<{ t: number; kineticEnergy: number; potentialEnergy: number }>;
  location: LocationPoint[];
  baro: BaroPoint[];
  hr: HRPoint[];
  gyro: GyroPoint[];
  orient: OrientPoint[];
  gravity: GravityPoint[];
  mic: MicPoint[];
  mag: MagPoint[];
  fusedData?: FusedPoint[] | null;
}

export function buildTimeline(inputs: MergeInputs, _videoDuration?: number): {
  timeline: TelemetryFrame[];
  chartData: ChartPoint[];
  trackPoints: TrackPoint[];
  duration: number;
} {
  const { fusedData } = inputs;

  let maxDataTime = 0;
  let pointCount = 0;
  
  const updateMax = (arr?: {t: number}[]) => {
    if (!arr || !arr.length) return;
    pointCount += arr.length;
    const lastT = arr[arr.length - 1].t;
    if (lastT > maxDataTime) maxDataTime = lastT;
  };

  updateMax(inputs.accel);
  updateMax(inputs.jerk);
  updateMax(inputs.bankAngle);
  updateMax(inputs.speedData);
  updateMax(inputs.energyData);
  updateMax(inputs.location);
  updateMax(inputs.baro);
  updateMax(inputs.hr);
  updateMax(inputs.gyro);
  updateMax(inputs.orient);
  updateMax(inputs.gravity);
  updateMax(inputs.mic);
  updateMax(inputs.mag);
  if (fusedData) updateMax(fusedData);

  if (pointCount === 0) {
    return { timeline: [], chartData: [], trackPoints: [], duration: 0 };
  }
  // Use full telemetry duration (not video duration) — the sync offset handles alignment.
  // Video may be shorter/longer than telemetry; truncating to video loses ride data.
  const duration = Math.min(maxDataTime, MAX_DURATION_S);
  const step = 1 / TIMELINE_HZ;
  const count = Math.floor(duration / step) + 1;

  const timeline: TelemetryFrame[] = new Array(count);

  // First pass: compute altitudes to find baseline minimum for Potential Energy
  let minAltitude = Infinity;
  for (let i = 0; i < count; i++) {
    const t = i * step;
    const baroAlt = interp(inputs.baro, t, (p) => (p as BaroPoint).altitude);
    const gpsAlt = interp(inputs.location, t, (p) => (p as LocationPoint).altitude);
    const alt = baroAlt ?? gpsAlt;
    if (alt !== null && isFinite(alt) && alt < minAltitude) {
      minAltitude = alt;
    }
  }
  if (!isFinite(minAltitude)) minAltitude = 0;

  for (let i = 0; i < count; i++) {
    const t = i * step;

    // Altitude: prefer barometer, fall back to GPS
    const baroAlt = interp(inputs.baro, t, (p) => (p as BaroPoint).altitude);
    const gpsAlt = interp(inputs.location, t, (p) => (p as LocationPoint).altitude);
    const altitude = baroAlt ?? gpsAlt;

    // Speed: prefer explicit processed speed, then fused, then GPS
    const explicitSpeed = inputs.speedData
      ? interp(inputs.speedData, t, (p) => (p as { t: number; speed: number }).speed)
      : null;
    const fusedSpeed = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).speed)
      : null;
    const gpsSpeed = interp(inputs.location, t, (p) => (p as LocationPoint).speed);
    const speed = explicitSpeed ?? fusedSpeed ?? gpsSpeed;

    // Track position: prefer fused, fall back to GPS
    const fusedTrackX = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).posX)
      : null;
    const fusedTrackY = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).posY)
      : null;
    const fusedTrackZ = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).posZ)
      : null;

    // Directional g-forces from fused data
    const lateralG = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).lateralG)
      : null;
    const longitudinalG = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).longitudinalG)
      : null;
    const verticalG = fusedData
      ? interp(fusedData, t, (p) => (p as FusedPoint).verticalG)
      : null;

    // Jerk and Bank Angle
    const jerk = inputs.jerk ? interp(inputs.jerk, t, (p) => (p as JerkPoint).jerk) : null;
    const bankAngle = inputs.bankAngle ? interp(inputs.bankAngle, t, (p) => (p as BankAnglePoint).bankAngle) : null;

    // Energy: prefer explicit processed energy, then physics calculation
    const explicitKinetic = inputs.energyData ? interp(inputs.energyData, t, (p) => (p as { t: number; kineticEnergy: number }).kineticEnergy) : null;
    const explicitPotential = inputs.energyData ? interp(inputs.energyData, t, (p) => (p as { t: number; potentialEnergy: number }).potentialEnergy) : null;
    const speedMps = speed !== null ? speed / MPS_TO_MPH : null;
    const heightM = altitude !== null ? Math.max(0, altitude - minAltitude) / METERS_TO_FEET : null;
    const kineticEnergy = explicitKinetic ?? (speedMps !== null ? 0.5 * speedMps * speedMps : null);
    const potentialEnergy = explicitPotential ?? (heightM !== null ? 9.81 * heightM : null);

    timeline[i] = {
      t,
      speed,
      gForce: interp(inputs.accel, t, (p) => (p as AccelPoint).gForce),
      altitude,
      heartRate: interp(inputs.hr, t, (p) => (p as HRPoint).bpm),
      roll: interpAngle(inputs.orient, t, (p) => (p as OrientPoint).roll, 'signed'),
      pitch: interpAngle(inputs.orient, t, (p) => (p as OrientPoint).pitch, 'signed'),
      yaw: interpAngle(inputs.orient, t, (p) => (p as OrientPoint).yaw, 'signed'),
      leanAngle: interp(inputs.gravity, t, (p) => (p as GravityPoint).leanAngle),
      dbfs: interp(inputs.mic, t, (p) => (p as MicPoint).dbfs),
      angularVelocity: interp(inputs.gyro, t, (p) => (p as GyroPoint).angularVelocity),
      heading: interpAngle(inputs.mag, t, (p) => (p as MagPoint).heading, 'heading'),
      trackX: fusedTrackX ?? interp(inputs.location, t, (p) => (p as LocationPoint).trackX),
      trackY: fusedTrackY ?? interp(inputs.location, t, (p) => (p as LocationPoint).trackY),
      trackZ: fusedTrackZ != null ? (fusedTrackZ * 3.28084) : altitude,
      lateralG,
      longitudinalG,
      verticalG,
      jerk,
      bankAngle,
      kineticEnergy,
      potentialEnergy,
    };
  }

  // Downsample for chart
  const stride = Math.max(1, Math.floor(timeline.length / CHART_MAX_POINTS));
  const chartData: ChartPoint[] = [];
  for (let i = 0; i < timeline.length; i += stride) {
    const f = timeline[i];
    chartData.push({
      t: f.t, speed: f.speed, gForce: f.gForce, altitude: f.altitude,
      heartRate: f.heartRate, roll: f.roll, pitch: f.pitch, yaw: f.yaw,
      leanAngle: f.leanAngle, dbfs: f.dbfs, heading: f.heading,
      angularVelocity: f.angularVelocity,
      lateralG: f.lateralG, longitudinalG: f.longitudinalG, verticalG: f.verticalG,
      jerk: f.jerk, bankAngle: f.bankAngle, kineticEnergy: f.kineticEnergy,
      potentialEnergy: f.potentialEnergy,
    });
  }

  // Build track points
  let trackPoints: TrackPoint[];

  if (fusedData && fusedData.length > 0) {
    // Use fused position data (100 Hz) downsampled to ~15 Hz for smooth rendering
    const targetPoints = Math.max(200, Math.min(1500, Math.round(duration * 15)));
    const fusedStride = Math.max(1, Math.floor(fusedData.length / targetPoints));
    const rawFused: TrackPoint[] = [];

    // Filter stationary start/end jitter
    let stationOriginX: number | null = null;
    let stationOriginY: number | null = null;

    for (let i = 0; i < fusedData.length; i += fusedStride) {
      const fp = fusedData[i];
      let px = fp.posX;
      let py = fp.posY;

      // Lock stationary station jitter (< 1.5 mph) only near the recorded station origin.
      // Mid-ride brake runs far from the station must not be pulled back toward the start.
      const STATION_LOCK_RADIUS_M = 10;
      if (fp.speed < 1.5) {
        if (stationOriginX === null) {
          stationOriginX = px;
          stationOriginY = py;
        } else if (
          Math.hypot(px - stationOriginX, py - (stationOriginY ?? 0)) < STATION_LOCK_RADIUS_M
        ) {
          px = stationOriginX * 0.8 + px * 0.2;
          py = (stationOriginY ?? 0) * 0.8 + py * 0.2;
        }
      }

      rawFused.push({
        x: px * 3.28084, // meters → feet for 1:1 3D aspect ratio
        y: py * 3.28084,
        z: fp.posZ * 3.28084,
        t: fp.t,
        speed: fp.speed,
        gForce: interp(inputs.accel, fp.t, (a) => (a as AccelPoint).gForce),
      });
    }

    // Apply 3D spatial Gaussian smoothing to eliminate discrete segment kinks
    const sigma = 2.5;
    const smoothX = gaussianSmooth(rawFused.map((p) => p.x), sigma);
    const smoothY = gaussianSmooth(rawFused.map((p) => p.y), sigma);
    const smoothZ = gaussianSmooth(rawFused.map((p) => p.z), sigma);

    const smoothed: TrackPoint[] = rawFused.map((p, idx) => ({
      ...p,
      x: smoothX[idx],
      y: smoothY[idx],
      z: smoothZ[idx],
    }));

    // Proximity dedup to prevent zero-length segment artifacts (~1.0 ft min spacing)
    const FUSED_MIN_DIST_SQ = 1.0;
    trackPoints = smoothed.length ? [smoothed[0]] : [];
    for (let i = 1; i < smoothed.length; i++) {
      const prev = trackPoints[trackPoints.length - 1];
      const curr = smoothed[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dz = curr.z - prev.z;
      if (dx * dx + dy * dy + dz * dz >= FUSED_MIN_DIST_SQ) {
        trackPoints.push(curr);
      }
    }
  } else {
    // Fallback: GPS-only track with outlier rejection and smoothing
    const rawTrackPoints: TrackPoint[] = inputs.location.map((p) => {
      const t = p.t;
      const gForce = interp(inputs.accel, t, (a) => (a as AccelPoint).gForce);
      return {
        x: p.trackX * 3.28084, // meters → feet
        y: p.trackY * 3.28084,
        z: interp(inputs.baro, t, (b) => (b as BaroPoint).altitude) ?? p.altitude,
        t, speed: p.speed, gForce,
      };
    });

    const noOutliers = rejectGPSOutliers(rawTrackPoints);

    const sigma = 3.5;
    const smoothX = gaussianSmooth(noOutliers.map((p) => p.x), sigma);
    const smoothY = gaussianSmooth(noOutliers.map((p) => p.y), sigma);
    const smoothZ = gaussianSmooth(noOutliers.map((p) => p.z), sigma);

    const smoothed: TrackPoint[] = noOutliers.map((p, i) => ({
      ...p,
      x: smoothX[i],
      y: smoothY[i],
      z: smoothZ[i],
    }));

    const MIN_DIST_SQ = 1.5;
    trackPoints = smoothed.length ? [smoothed[0]] : [];
    for (let i = 1; i < smoothed.length; i++) {
      const prev = trackPoints[trackPoints.length - 1];
      const curr = smoothed[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dz = curr.z - prev.z;
      if (dx * dx + dy * dy + dz * dz >= MIN_DIST_SQ) {
        trackPoints.push(curr);
      }
    }
  }

  // Resample through a 3D Catmull-Rom spline for continuous, silk-smooth curves without discrete steps
  const denseTrack = catmullRomSpline3D(trackPoints, 4);

  return { timeline, chartData, trackPoints: denseTrack, duration };
}

/** 3D Catmull-Rom spline interpolation generating dense, continuous curvilinear 3D track points. */
export function catmullRomSpline3D(points: TrackPoint[], subdivisions = 4): TrackPoint[] {
  if (points.length < 4) return points;
  const result: TrackPoint[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = i > 0 ? points[i - 1] : points[0];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = i < points.length - 2 ? points[i + 2] : p2;

    for (let s = 0; s < subdivisions; s++) {
      const t = s / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;

      const b0 = -0.5 * t3 + t2 - 0.5 * t;
      const b1 =  1.5 * t3 - 2.5 * t2 + 1.0;
      const b2 = -1.5 * t3 + 2.0 * t2 + 0.5 * t;
      const b3 =  0.5 * t3 - 0.5 * t2;

      const x = b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x;
      const y = b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y;
      const z = b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z;
      const time = p1.t + (p2.t - p1.t) * t;
      const speed = p1.speed !== null && p2.speed !== null ? p1.speed + (p2.speed - p1.speed) * t : p1.speed;
      const gForce = p1.gForce !== null && p2.gForce !== null ? p1.gForce + (p2.gForce - p1.gForce) * t : p1.gForce;

      result.push({ x, y, z, t: time, speed, gForce });
    }
  }
  result.push(points[points.length - 1]);
  return result;
}
