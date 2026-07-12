import type { RawRow } from './types';
import { getRowNumber } from './row-utils';
import { latLonToXY, METERS_TO_FEET, MPS_TO_MPH } from './geo-utils';
import { quatNormalize, quatMultiply, quatConjugate, quatToEuler } from './quaternion';
import type { Quat } from './quaternion';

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
        speed: getRowNumber(r, 'speed') * MPS_TO_MPH,  // m/s → mph
        altitude: (getRowNumber(r, 'altitude') - baseAlt) * METERS_TO_FEET,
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
    altitude: (getRowNumber(r, 'relative_altitude') || getRowNumber(r, 'relativeAltitude')) * METERS_TO_FEET, // meters → feet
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



function findMountingQuaternion(rows: RawRow[]): Quat | null {
  const windowTime = 2.0;
  let bestQ: Quat | null = null;
  let minVar = Infinity;
  if (!rows.length || typeof rows[0].qw !== 'number') return null;
  
  const endT = rows[rows.length - 1].seconds_elapsed;
  for (let i = 0; i < rows.length; i++) {
     const tStart = rows[i].seconds_elapsed;
     // Only search first 30s or last 30s to find station rest periods
     if (tStart > 30 && tStart < endT - 30) {
       // skip middle of ride
       continue;
     }

     let j = i;
     let sumW = 0, sumX = 0, sumY = 0, sumZ = 0;
     let count = 0;
     while (j < rows.length && rows[j].seconds_elapsed - tStart < windowTime) {
       sumW += rows[j].qw as number;
       sumX += rows[j].qx as number;
       sumY += rows[j].qy as number;
       sumZ += rows[j].qz as number;
       j++;
       count++;
     }
     
     if (count < 10) continue;
     
     const avgW = sumW / count;
     const avgX = sumX / count;
     const avgY = sumY / count;
     const avgZ = sumZ / count;
     
     let variance = 0;
     for (let k = i; k < j; k++) {
       variance += Math.pow((rows[k].qw as number) - avgW, 2) +
                   Math.pow((rows[k].qx as number) - avgX, 2) +
                   Math.pow((rows[k].qy as number) - avgY, 2) +
                   Math.pow((rows[k].qz as number) - avgZ, 2);
     }
     variance /= count;
     
     if (variance < minVar) {
       minVar = variance;
       bestQ = { w: avgW, x: avgX, y: avgY, z: avgZ };
     }
     i += Math.floor(count / 2); // speed up iteration
  }
  return bestQ ? quatNormalize(bestQ) : null;
}

export function processOrientation(rows: RawRow[]): OrientPoint[] {
  const toDeg = 180 / Math.PI;
  const qMount = findMountingQuaternion(rows);
  const qMountInv = qMount ? quatConjugate(qMount) : null;

  return rows.map((r) => {
    let yaw = getRowNumber(r, 'yaw') * toDeg;
    let roll = getRowNumber(r, 'roll') * toDeg;
    let pitch = getRowNumber(r, 'pitch') * toDeg;

    if (qMountInv && typeof r.qw === 'number' && typeof r.qx === 'number' && typeof r.qy === 'number' && typeof r.qz === 'number') {
      const qPhone = { w: r.qw, x: r.qx, y: r.qy, z: r.qz };
      const qCoaster = quatMultiply(qPhone, qMountInv);
      const euler = quatToEuler(qCoaster);
      yaw = euler.yaw * toDeg;
      roll = euler.roll * toDeg;
      pitch = euler.pitch * toDeg;
    }

    return {
      t: r.seconds_elapsed,
      yaw,
      roll,
      pitch,
    };
  });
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
