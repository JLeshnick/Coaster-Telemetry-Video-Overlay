import type { RawRow } from './types';
import { getRowNumber } from './row-utils';
import { latLonToXY, METERS_TO_FEET, MPS_TO_MPH } from './geo-utils';
import { quatNormalize, quatMultiply, quatConjugate, quatToEuler } from './quaternion';
import type { Quat } from './quaternion';
import type { DetectedUnit } from './csv-parser';

const G = 9.81;

export interface AccelPoint { t: number; gForce: number; accelMps2?: number }
export interface JerkPoint { t: number; jerk: number }
export interface BankAnglePoint { t: number; bankAngle: number }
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
  const half = Math.floor(window / 2);
  
  // Running window sum with boundary clamping
  for (let i = 0; i < arr.length; i++) {
    let count = 0;
    let localSum = 0;
    const start = Math.max(0, i - half);
    const end = Math.min(arr.length, i + half + 1);
    for (let j = start; j < end; j++) {
      localSum += arr[j];
      count++;
    }
    result.push(count > 0 ? localSum / count : arr[i]);
  }
  return result;
}

export function processAccelerometer(rows: RawRow[]): AccelPoint[] {
  if (!rows.length) return [];

  // Check if data is already scalar G-force (e.g. G_force_processed_data.csv)
  const first = rows[0];
  const directG = getRowNumber(first, 'gForce', getRowNumber(first, 'accelerationg', NaN));
  if (!isNaN(directG) || first['g_force'] !== undefined || (first['x'] === undefined && Object.keys(first).length <= 3)) {
    return rows.map((r, i) => {
      const g = getRowNumber(r, 'gForce', getRowNumber(r, 'accelerationg', getRowNumber(r, 'acceleration', 1.0)));
      const t = getRowNumber(r, 'seconds_elapsed', i * 0.1);
      return { t, gForce: g, accelMps2: g * G };
    });
  }

  const magnitudes = rows.map((r) => {
    const x = getRowNumber(r, 'x');
    const y = getRowNumber(r, 'y');
    const z = getRowNumber(r, 'z');
    return Math.sqrt(x * x + y * y + z * z);
  });

  // Check if data is already linear user acceleration (mean at rest ~ 0..2 m/s²)
  // or uncalibrated total acceleration with gravity (mean at rest ~ 9.81 m/s²)
  const sampleCount = Math.min(50, magnitudes.length);
  const initialMean = magnitudes.slice(0, sampleCount).reduce((a, b) => a + b, 0) / sampleCount;
  const isTotalAccel = initialMean > 6.0;

  // 31-sample moving average (~0.31s window at 100Hz) removes high-frequency chassis vibration
  const smoothed = movingAvg(magnitudes, 31);

  return rows.map((r, i) => {
    const aMag = smoothed[i];
    // For user acceleration: G-force = a / G + 1.0 (baseline 1G).
    // For total acceleration: G-force = a / G.
    const gForce = isTotalAccel ? Math.max(0, aMag / G) : Math.max(0, aMag / G + 1.0);
    return {
      t: r.seconds_elapsed,
      gForce,
      accelMps2: aMag,
    };
  });
}

export function processJerk(rows: RawRow[], accelPoints?: AccelPoint[]): JerkPoint[] {
  if (!rows.length) return [];

  // Check if data is already processed jerk (e.g. Jerk_processed_data.csv)
  const first = rows[0];
  const directJerk = getRowNumber(first, 'jerk', getRowNumber(first, 'jerkg', NaN));
  if (!isNaN(directJerk)) {
    return rows.map((r, i) => ({
      t: getRowNumber(r, 'seconds_elapsed', i * 0.1),
      jerk: getRowNumber(r, 'jerk', getRowNumber(r, 'jerkg', 0)),
    }));
  }

  const accels = accelPoints && accelPoints.length === rows.length
    ? accelPoints.map((p) => p.accelMps2 ?? (p.gForce * G))
    : processAccelerometer(rows).map((p) => p.accelMps2 ?? (p.gForce * G));

  const jerkVals: number[] = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(rows.length - 1, i + 1);
    const dt = (rows[i1].seconds_elapsed as number) - (rows[i0].seconds_elapsed as number);
    if (dt > 0.001) {
      jerkVals[i] = Math.abs(accels[i1] - accels[i0]) / dt;
    } else {
      jerkVals[i] = 0;
    }
  }

  // Smooth jerk values with a moving average (~0.5s window)
  const smoothedJerk = movingAvg(jerkVals, 51);

  return rows.map((r, i) => ({
    t: r.seconds_elapsed,
    jerk: smoothedJerk[i],
  }));
}

export function processBankAngle(rows: RawRow[]): BankAnglePoint[] {
  if (!rows.length) return [];

  // Check if data is already processed bank angle (e.g. Inversions_processed_data.csv)
  const first = rows[0];
  const directBank = getRowNumber(first, 'bankAngle', getRowNumber(first, 'inversionbankdeg', getRowNumber(first, 'inversionsdeg', NaN)));
  if (!isNaN(directBank)) {
    return rows.map((r, i) => ({
      t: getRowNumber(r, 'seconds_elapsed', i * 0.1),
      bankAngle: getRowNumber(r, 'bankAngle', getRowNumber(r, 'inversionbankdeg', getRowNumber(r, 'inversionsdeg', 0))),
    }));
  }

  // Find initial station orientation quaternion
  const sampleCount = Math.min(30, rows.length);
  let sumW = 0, sumX = 0, sumY = 0, sumZ = 0, count = 0;
  let qRef: Quat | null = null;
  for (let i = 0; i < sampleCount; i++) {
    const r = rows[i];
    if (typeof r.qw === 'number' && typeof r.qx === 'number' && typeof r.qy === 'number' && typeof r.qz === 'number') {
      let q: Quat = { w: r.qw, x: r.qx, y: r.qy, z: r.qz };
      if (!qRef) qRef = q;
      else if (q.w * qRef.w + q.x * qRef.x + q.y * qRef.y + q.z * qRef.z < 0) {
        q = { w: -q.w, x: -q.x, y: -q.y, z: -q.z };
      }
      sumW += q.w;
      sumX += q.x;
      sumY += q.y;
      sumZ += q.z;
      count++;
    }
  }

  let q0: Quat | null = null;
  if (count > 0) {
    q0 = quatNormalize({ w: sumW / count, x: sumX / count, y: sumY / count, z: sumZ / count });
  }

  const q0Conj = q0 ? quatConjugate(q0) : null;
  const toDeg = 180 / Math.PI;

  return rows.map((r) => {
    if (q0Conj && typeof r.qw === 'number' && typeof r.qx === 'number' && typeof r.qy === 'number' && typeof r.qz === 'number') {
      const q = { w: r.qw, x: r.qx, y: r.qy, z: r.qz };
      // q_rel = q * q0_conj
      const qRel = quatMultiply(q, q0Conj);
      // Roll from relative quaternion: atan2(2*(w*x + y*z), 1 - 2*(x*x + y*y))
      const sinrCosp = 2 * (qRel.w * qRel.x + qRel.y * qRel.z);
      const cosrCosp = 1 - 2 * (qRel.x * qRel.x + qRel.y * qRel.y);
      const rollRel = Math.atan2(sinrCosp, cosrCosp) * toDeg;
      // Bank Angle in coaster telemetry is represented as negative absolute deflection (-|roll|)
      return {
        t: r.seconds_elapsed,
        bankAngle: -Math.abs(rollRel),
      };
    }

    // Fallback if quaternions are missing
    const roll = getRowNumber(r, 'roll') * toDeg;
    return {
      t: r.seconds_elapsed,
      bankAngle: -Math.abs(roll),
    };
  });
}

export function processLocation(rows: RawRow[], units?: Record<string, DetectedUnit>): LocationPoint[] {
  if (!rows.length) return [];
  const first = rows[0];
  const speedUnit = units?.speed;

  // If already X (ft), Y (ft) (e.g. Track_length_processed_data.csv)
  if (first['xft'] !== undefined || (first['x'] !== undefined && first['latitude'] === undefined)) {
    return rows.map((r, i) => {
      const t = getRowNumber(r, 'seconds_elapsed', i * 0.3);
      const x = getRowNumber(r, 'x', getRowNumber(r, 'xft', 0));
      const y = getRowNumber(r, 'y', getRowNumber(r, 'yft', 0));
      return {
        t,
        speed: 0,
        altitude: 0,
        lat: 0, lon: 0, bearing: 0,
        trackX: x / METERS_TO_FEET, // trackX in meters internally
        trackY: y / METERS_TO_FEET,
      };
    });
  }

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
        speed: speedUnit === 'mph' ? getRowNumber(r, 'speed') : getRowNumber(r, 'speed') * MPS_TO_MPH,
        altitude: (getRowNumber(r, 'altitude') - baseAlt) * METERS_TO_FEET,
        lat, lon,
        bearing: getRowNumber(r, 'bearing'),
        trackX, trackY,
      };
    });
}

export function processBarometer(rows: RawRow[], units?: Record<string, DetectedUnit>): BaroPoint[] {
  if (!rows.length) return [];
  const first = rows[0];
  const isDirectFeet = units?.relative_altitude === 'ft'
    || first['verticaldisplacementft'] !== undefined
    || first['relativeheightft'] !== undefined
    || first['heightft'] !== undefined
    || first['altitudeft'] !== undefined;
  const initialPressure = getRowNumber(rows[0], 'pressure', 1013.25);

  return rows.map((r, i) => {
    let rawAlt: number;
    if (r['relative_altitude'] !== undefined || r['relativealtitude'] !== undefined || r['relativeAltitude'] !== undefined) {
      rawAlt = getRowNumber(r, 'relative_altitude', getRowNumber(r, 'relativealtitude', getRowNumber(r, 'relativeAltitude', 0)));
    } else if (r['altitude'] !== undefined || r['altitudeft'] !== undefined || r['verticaldisplacementft'] !== undefined || r['height'] !== undefined || r['heightft'] !== undefined) {
      rawAlt = getRowNumber(r, 'altitude', getRowNumber(r, 'altitudeft', getRowNumber(r, 'verticaldisplacementft', getRowNumber(r, 'height', 0))));
    } else if (r['pressure'] !== undefined) {
      // Hypsometric formula from barometric pressure: h = 44330 * (1 - (P / P0)^(1/5.255))
      const p = getRowNumber(r, 'pressure', initialPressure);
      if (initialPressure > 0 && p > 0) {
        rawAlt = 44330 * (1 - Math.pow(p / initialPressure, 0.190284)); // in meters
      } else {
        rawAlt = 0;
      }
    } else {
      rawAlt = 0;
    }

    return {
      t: getRowNumber(r, 'seconds_elapsed', i * 0.1),
      altitude: isDirectFeet ? rawAlt : rawAlt * METERS_TO_FEET, // ensure altitude is always in feet
    };
  });
}

export function processSpeed(rows: RawRow[], units?: Record<string, DetectedUnit>): Array<{ t: number; speed: number }> {
  if (!rows.length) return [];
  const speedUnit = units?.speed;
  return rows.map((r, i) => {
    const raw = getRowNumber(r, 'speed', getRowNumber(r, 'speedmph', 0));
    return {
      t: getRowNumber(r, 'seconds_elapsed', i * 0.1),
      speed: speedUnit === 'm/s' ? raw * MPS_TO_MPH : raw,
    };
  });
}

export function processEnergy(rows: RawRow[]): Array<{ t: number; kineticEnergy: number; potentialEnergy: number }> {
  if (!rows.length) return [];
  return rows.map((r, i) => ({
    t: getRowNumber(r, 'seconds_elapsed', i * 0.1),
    kineticEnergy: getRowNumber(r, 'kineticEnergy', getRowNumber(r, 'kineticenergyj', 0)),
    potentialEnergy: getRowNumber(r, 'potentialEnergy', getRowNumber(r, 'potentialenergyj', 0)),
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
     let qRef: Quat | null = null;
     while (j < rows.length && rows[j].seconds_elapsed - tStart < windowTime) {
       let q: Quat = {
         w: rows[j].qw as number,
         x: rows[j].qx as number,
         y: rows[j].qy as number,
         z: rows[j].qz as number,
       };
       if (!qRef) qRef = q;
       else if (q.w * qRef.w + q.x * qRef.x + q.y * qRef.y + q.z * qRef.z < 0) {
         q = { w: -q.w, x: -q.x, y: -q.y, z: -q.z };
       }
       sumW += q.w;
       sumX += q.x;
       sumY += q.y;
       sumZ += q.z;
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
