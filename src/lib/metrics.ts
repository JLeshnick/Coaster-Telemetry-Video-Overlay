import type { RawRow } from './types';
import { getRowNumber } from './row-utils';

const G = 9.81;

export interface AccelPoint { t: number; gForce: number }
export interface LocationPoint {
  t: number; speed: number; altitude: number;
  lat: number; lon: number; bearing: number;
  trackX: number; trackY: number;
}
export interface BaroPoint { t: number; altitude: number }
export interface HRPoint { t: number; bpm: number }
export interface GyroPoint { t: number; angularVelocity: number }
export interface OrientPoint { t: number; yaw: number; roll: number; pitch: number }
export interface GravityPoint { t: number; leanAngle: number }
export interface MicPoint { t: number; dbfs: number }
export interface MagPoint { t: number; heading: number }

function movingAvg(arr: number[], window: number): number[] {
  const result: number[] = [];
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= window) sum -= arr[i - window];
    result.push(sum / Math.min(i + 1, window));
  }
  return result;
}

// Haversine formula – converts lat/lon delta to local X/Y in meters
function latLonToXY(
  lat: number, lon: number, originLat: number, originLon: number,
): [number, number] {
  const R = 6371000;
  const dLat = (lat - originLat) * (Math.PI / 180);
  const dLon = (lon - originLon) * (Math.PI / 180);
  const x = dLon * Math.cos(originLat * (Math.PI / 180)) * R;
  const y = dLat * R;
  return [x, y];
}

export function processAccelerometer(rows: RawRow[]): AccelPoint[] {
  if (!rows.length) return [];

  const magnitudes = rows.map((r) => {
    const x = getRowNumber(r, 'x');
    const y = getRowNumber(r, 'y');
    const z = getRowNumber(r, 'z');
    return Math.sqrt(x * x + y * y + z * z);
  });

  // Tare using first 100 points baseline
  const tareWindow = Math.min(100, magnitudes.length);
  const baseline = magnitudes.slice(0, tareWindow).reduce((a, b) => a + b, 0) / tareWindow;

  const smoothed = movingAvg(magnitudes, 21);

  return rows.map((r, i) => ({
    t: r.seconds_elapsed,
    gForce: Math.max(0, (smoothed[i] - baseline) / G + 1),
  }));
}

export function processLocation(rows: RawRow[]): LocationPoint[] {
  if (!rows.length) return [];
  const originLat = getRowNumber(rows[0], 'latitude');
  const originLon = getRowNumber(rows[0], 'longitude');
  const baseAlt = getRowNumber(rows[0], 'altitude');

  return rows
    .filter((r) => getRowNumber(r, 'speed', -1) >= 0)  // iOS returns -1 for invalid speed
    .map((r) => {
      const lat = getRowNumber(r, 'latitude');
      const lon = getRowNumber(r, 'longitude');
      const [trackX, trackY] = latLonToXY(lat, lon, originLat, originLon);
      return {
        t: r.seconds_elapsed,
        speed: getRowNumber(r, 'speed') * 2.23694,  // m/s → mph
        altitude: (getRowNumber(r, 'altitude') - baseAlt) * 3.28084,
        lat, lon,
        bearing: getRowNumber(r, 'bearing'),
        trackX, trackY,
      };
    });
}

export function processBarometer(rows: RawRow[]): BaroPoint[] {
  if (!rows.length) return [];
  return rows.map((r) => ({
    t: r.seconds_elapsed,
    altitude: (getRowNumber(r, 'relative_altitude') || getRowNumber(r, 'relativeAltitude')) * 3.28084, // meters → feet
  }));
}

export function processHeartRate(rows: RawRow[]): HRPoint[] {
  return rows
    .filter((r) => getRowNumber(r, 'bpm') > 0)
    .map((r) => ({ t: r.seconds_elapsed, bpm: getRowNumber(r, 'bpm') }));
}

export function processGyroscope(rows: RawRow[]): GyroPoint[] {
  return rows.map((r) => {
    const x = getRowNumber(r, 'rot_x') || getRowNumber(r, 'x');
    const y = getRowNumber(r, 'rot_y') || getRowNumber(r, 'y');
    const z = getRowNumber(r, 'rot_z') || getRowNumber(r, 'z');
    const radPerS = Math.sqrt(x * x + y * y + z * z);
    return { t: r.seconds_elapsed, angularVelocity: radPerS * (180 / Math.PI) };
  });
}

export function processOrientation(rows: RawRow[]): OrientPoint[] {
  const toDeg = 180 / Math.PI;
  return rows.map((r) => ({
    t: r.seconds_elapsed,
    yaw: getRowNumber(r, 'yaw') * toDeg,
    roll: getRowNumber(r, 'roll') * toDeg,
    pitch: getRowNumber(r, 'pitch') * toDeg,
  }));
}

export function processGravity(rows: RawRow[]): GravityPoint[] {
  return rows.map((r) => {
    const x = getRowNumber(r, 'x');
    const y = getRowNumber(r, 'y');
    const z = getRowNumber(r, 'z');
    // Lateral lean angle from gravity vector
    const lateral = Math.atan2(Math.abs(x), Math.sqrt(y * y + z * z));
    return { t: r.seconds_elapsed, leanAngle: lateral * (180 / Math.PI) };
  });
}

export function processMicrophone(rows: RawRow[]): MicPoint[] {
  return rows.map((r) => ({
    t: r.seconds_elapsed,
    dbfs: getRowNumber(r, 'dbfs', -120),
  }));
}

export function processMagnetometer(rows: RawRow[]): MagPoint[] {
  return rows.map((r) => {
    const x = getRowNumber(r, 'x');
    const y = getRowNumber(r, 'y');
    const heading = ((Math.atan2(y, x) * (180 / Math.PI)) + 360) % 360;
    return { t: r.seconds_elapsed, heading };
  });
}
