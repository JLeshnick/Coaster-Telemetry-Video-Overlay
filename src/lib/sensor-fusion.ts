import { rotateVec3, quatNormalize, slerp } from './quaternion';
import type { Quat, Vec3 } from './quaternion';
import type { RawRow } from './types';
import { getRowNumber } from './row-utils';
import { interp } from './interpolation';
import { latLonToXY, MPS_TO_MPH } from './geo-utils';

export interface FusedPoint {
  t: number;
  speed: number;
  groundSpeed: number;
  vx: number;
  vy: number;
  vz: number;
  ax: number;
  ay: number;
  az: number;
  posX: number;
  posY: number;
  posZ: number;
  lateralG: number;
  longitudinalG: number;
  verticalG: number;
  pitch?: number;
  roll?: number;
  yaw?: number;
}

export interface FusionInput {
  accelRows: RawRow[];
  orientRows: RawRow[];
  locationRows: RawRow[];
  baroRows: RawRow[];
}

interface GPSFix {
  t: number;
  speed: number;
  bearing: number;
  lat: number;
  lon: number;
  accuracy: number;
  localX?: number;
  localY?: number;
}

// Named configuration for fusion physics and filters
const CONFIG = {
  MPS_TO_MPH,
  MAX_SPEED_MPS: 67, // ~150 mph sanity cap
  G: 9.81,
  LP_ALPHA: 0.11, // Low-pass filter (2 Hz cutoff at 100 Hz → alpha ≈ 0.11)
  BIAS_LEARN_RATE: 0.15,
  MAX_BIAS_RATE: 3.0,
  GPS_DECAY_RATE_AFTER_ALL: -0.17,
  GPS_DECAY_RATE_GAP: -0.02,
  ENERGY_EFFICIENCY_START: 0.97,
  ENERGY_EFFICIENCY_DECAY: -0.005,
  ENERGY_FLOOR_FACTOR: 0.6,
  FRICTION_DECAY_RATE: -0.028,
  COMP_FILTER_POSITION_ALPHA: 0.3,
  COMP_FILTER_BEARING_ALPHA: 0.5,
};

function extractQuat(row: RawRow): Quat | null {
  const w = row.qw;
  const x = row.qx;
  const y = row.qy;
  const z = row.qz;
  if (typeof w !== 'number' || typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return null;
  if (!isFinite(w) || !isFinite(x) || !isFinite(y) || !isFinite(z)) return null;
  const mag = Math.sqrt(w * w + x * x + y * y + z * z);
  if (mag < 0.9 || mag > 1.1) return null;
  return quatNormalize({ w, x, y, z });
}

function extractAccel(row: RawRow): Vec3 {
  return {
    x: getRowNumber(row, 'x'),
    y: getRowNumber(row, 'y'),
    z: getRowNumber(row, 'z'),
  };
}

function extractGPSFixes(rows: RawRow[]): GPSFix[] {
  const fixes: GPSFix[] = [];
  for (const r of rows) {
    const speed = getRowNumber(r, 'speed', -1);
    if (speed < 0) continue;
    fixes.push({
      t: r.seconds_elapsed,
      speed,
      bearing: getRowNumber(r, 'bearing'),
      lat: getRowNumber(r, 'latitude'),
      lon: getRowNumber(r, 'longitude'),
      accuracy: getRowNumber(r, 'h_accuracy') || getRowNumber(r, 'horizontal_accuracy', 10),
    });
  }
  return fixes.sort((a, b) => a.t - b.t);
}

function computeBaroVerticalVelocity(sortedBaro: RawRow[]): { t: number; vz: number }[] {
  if (sortedBaro.length < 5) return [];
  const result: { t: number; vz: number }[] = [];

  for (let i = 2; i < sortedBaro.length - 2; i++) {
    const dt = sortedBaro[i + 2].seconds_elapsed - sortedBaro[i - 2].seconds_elapsed;
    if (dt < 0.001) continue;
    const alt2 = getRowNumber(sortedBaro[i + 2], 'relative_altitude') || getRowNumber(sortedBaro[i + 2], 'relativeAltitude');
    const alt0 = getRowNumber(sortedBaro[i - 2], 'relative_altitude') || getRowNumber(sortedBaro[i - 2], 'relativeAltitude');
    result.push({
      t: sortedBaro[i].seconds_elapsed,
      vz: (alt2 - alt0) / dt,
    });
  }
  return result;
}

function computeEnergyCeiling(sortedBaro: RawRow[]): { peakAlt: number; altAtTime: (t: number) => number } {
  if (sortedBaro.length < 3) return { peakAlt: 0, altAtTime: () => 0 };
  const baroData = sortedBaro.map((r) => ({
    t: r.seconds_elapsed,
    alt: getRowNumber(r, 'relative_altitude') || getRowNumber(r, 'relativeAltitude'),
  }));
  const peakAlt = Math.max(...baroData.map(d => d.alt));

  return {
    peakAlt,
    altAtTime: (t: number): number => {
      return interp(baroData, t, (d) => (d as any).alt) ?? 0;
    },
  };
}

function findQuatAtTime(
  orientRows: RawRow[],
  t: number,
  lastIdx: number,
): { quat: Quat; idx: number } | null {
  while (lastIdx < orientRows.length - 1 && orientRows[lastIdx + 1].seconds_elapsed <= t) {
    lastIdx++;
  }

  if (lastIdx >= orientRows.length - 1) {
    const q = extractQuat(orientRows[orientRows.length - 1]);
    return q ? { quat: q, idx: orientRows.length - 1 } : null;
  }

  const row0 = orientRows[lastIdx];
  const row1 = orientRows[lastIdx + 1];
  const t0 = row0.seconds_elapsed;
  const t1 = row1.seconds_elapsed;

  const q0 = extractQuat(row0);
  const q1 = extractQuat(row1);
  if (!q0) return q1 ? { quat: q1, idx: lastIdx } : null;
  if (!q1) return { quat: q0, idx: lastIdx };

  const dt = t1 - t0;
  if (dt < 0.001) return { quat: q0, idx: lastIdx };

  const frac = Math.max(0, Math.min(1, (t - t0) / dt));
  return { quat: slerp(q0, q1, frac), idx: lastIdx };
}

function estimateBias(
  accelRows: RawRow[],
  orientRows: RawRow[],
  gpsFixes: GPSFix[],
  startT: number,
  endT: number,
): Vec3 {
  const staticPeriods: { start: number; end: number }[] = [];
  let periodStart = -1;

  for (const fix of gpsFixes) {
    if (fix.speed < 0.5) {
      if (periodStart < 0) periodStart = fix.t;
    } else {
      if (periodStart >= 0 && fix.t - periodStart > 1.5) {
        staticPeriods.push({ start: periodStart, end: fix.t });
      }
      periodStart = -1;
    }
  }
  if (periodStart >= 0) {
    const lastT = gpsFixes[gpsFixes.length - 1]?.t ?? endT;
    if (lastT - periodStart > 1.5) {
      staticPeriods.push({ start: periodStart, end: lastT });
    }
  }

  if (gpsFixes.length > 0 && gpsFixes[0].t > startT + 1.5) {
    staticPeriods.unshift({ start: startT, end: Math.min(startT + 3, gpsFixes[0].t) });
  }

  if (!staticPeriods.length) return { x: 0, y: 0, z: 0 };

  let sumX = 0, sumY = 0, sumZ = 0, count = 0;
  let orientIdx = 0;

  for (const period of staticPeriods) {
    for (const row of accelRows) {
      const t = row.seconds_elapsed;
      if (t < period.start || t > period.end) continue;

      const result = findQuatAtTime(orientRows, t, orientIdx);
      if (!result) continue;
      orientIdx = result.idx;

      const aBody = extractAccel(row);
      const aWorld = rotateVec3(result.quat, aBody);

      sumX += aWorld.x;
      sumY += aWorld.y;
      sumZ += aWorld.z;
      count++;
    }
  }

  if (count < 10) return { x: 0, y: 0, z: 0 };
  return { x: sumX / count, y: sumY / count, z: sumZ / count };
}

function getAdaptiveAlpha(gpsSpeed: number, accuracy: number): number {
  let alpha: number;
  if (gpsSpeed < 3) {
    alpha = 0.85;
  } else if (gpsSpeed < 5) {
    alpha = 0.6;
  } else if (gpsSpeed < 10) {
    alpha = 0.25;
  } else if (gpsSpeed < 20) {
    alpha = 0.12;
  } else {
    alpha = 0.08;
  }
  if (accuracy > 15) alpha *= 0.15;
  else if (accuracy > 10) alpha *= 0.4;
  else if (accuracy < 5 && gpsSpeed < 3) alpha = Math.min(alpha * 1.2, 0.95);
  return alpha;
}

// Stage 1: Preparation of input metrics (sorting, initial epoch references, and pre-integrations)
function prepareFusionData(input: FusionInput) {
  const sortedAccel = [...input.accelRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const sortedOrient = [...input.orientRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const sortedBaro = [...input.baroRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const gpsFixes = extractGPSFixes(input.locationRows);
  const baroVz = computeBaroVerticalVelocity(sortedBaro);

  const startT = sortedAccel[0].seconds_elapsed;
  const endT = sortedAccel[sortedAccel.length - 1].seconds_elapsed;

  const bias = estimateBias(sortedAccel, sortedOrient, gpsFixes, startT, endT);
  const { peakAlt, altAtTime } = computeEnergyCeiling(sortedBaro);

  // Precompute GPS local coordinates relative to the first fix
  if (gpsFixes.length > 0) {
    const firstFix = gpsFixes[0];
    const originLat = firstFix.lat;
    const originLon = firstFix.lon;
    for (const fix of gpsFixes) {
      const [x, y] = latLonToXY(fix.lat, fix.lon, originLat, originLon);
      fix.localX = x;
      fix.localY = y;
    }
  }

  // Energy ceiling: maximum speed from altitude drop since peak
  const maxGPSSpeed = gpsFixes.reduce((max, f) => Math.max(max, f.speed), 0);
  const launchSpeed = Math.max(maxGPSSpeed, gpsFixes.find((f) => f.speed > 8)?.speed ?? 12);
  const peakAltTime = sortedBaro.length > 0
    ? sortedBaro.reduce((best, r) => {
        const alt = getRowNumber(r, 'relative_altitude') || getRowNumber(r, 'relativeAltitude');
        const bestAlt = getRowNumber(best, 'relative_altitude') || getRowNumber(best, 'relativeAltitude');
        return alt > bestAlt ? r : best;
      }).seconds_elapsed
    : startT;

  return {
    sortedAccel,
    sortedOrient,
    sortedBaro,
    gpsFixes,
    baroVz,
    bias,
    peakAlt,
    altAtTime,
    peakAltTime,
    launchSpeed,
    startT,
    endT,
  };
}

export function fuseSensors(input: FusionInput): FusedPoint[] | null {
  const { accelRows, orientRows } = input;

  if (!accelRows.length || !orientRows.length) return null;

  const sampleQuat = extractQuat(orientRows[0]);
  if (!sampleQuat) return null;

  // --- STAGE 1: PREPARATION ---
  const prep = prepareFusionData(input);

  // --- STAGE 2: INITIALIZATION ---
  let vx = 0, vy = 0, vz = 0;
  let posX = 0, posY = 0, posZ = 0;
  let targetGpsX: number | null = null;
  let targetGpsY: number | null = null;
  let orientIdx = 0;
  let gpsIdx = 0;
  let lastCorrectionT = prep.startT;
  let prevAWorld: Vec3 = { x: 0, y: 0, z: 0 };
  let prevT = prep.startT;

  let filtAx = 0, filtAy = 0, filtAz = 0;
  let runningBiasX = prep.bias.x;
  let runningBiasY = prep.bias.y;
  const runningBiasZ = prep.bias.z;
  let peakCorrectedSpeed = 0;
  let peakCorrectedTime = prep.startT;

  const lastGPSTime = prep.gpsFixes.length > 0 ? prep.gpsFixes[prep.gpsFixes.length - 1].t : prep.startT;
  const output: FusedPoint[] = [];

  // --- STAGE 3: STEP INTEGRATION LOOP ---
  for (let i = 0; i < prep.sortedAccel.length; i++) {
    const row = prep.sortedAccel[i];
    const t = row.seconds_elapsed;
    const dt = t - prevT;

    const quatResult = findQuatAtTime(prep.sortedOrient, t, orientIdx);
    if (!quatResult) {
      prevT = t;
      continue;
    }
    orientIdx = quatResult.idx;

    // Body-to-world rotation with bias correction
    const aBody = extractAccel(row);
    const aWorldRaw = rotateVec3(quatResult.quat, {
      x: aBody.x - runningBiasX,
      y: aBody.y - runningBiasY,
      z: aBody.z - runningBiasZ,
    });

    // Low-pass filter (removes high-frequency vibration)
    filtAx += CONFIG.LP_ALPHA * (aWorldRaw.x - filtAx);
    filtAy += CONFIG.LP_ALPHA * (aWorldRaw.y - filtAy);
    filtAz += CONFIG.LP_ALPHA * (aWorldRaw.z - filtAz);
    const aWorld: Vec3 = { x: filtAx, y: filtAy, z: filtAz };

    // Numerical integration (trapezoidal rule)
    if (i > 0 && dt > 0 && dt < 0.1) {
      vx += 0.5 * (prevAWorld.x + aWorld.x) * dt;
      vy += 0.5 * (prevAWorld.y + aWorld.y) * dt;
      vz += 0.5 * (prevAWorld.z + aWorld.z) * dt;
    }

    // Apply barometer vertical velocity constraint
    const baroVertVel = interp(prep.baroVz, t, (p) => (p as any).vz);
    if (baroVertVel !== null) {
      vz = baroVertVel;
    }

    // Apply drift decay in the event of missing GPS
    const timeSinceGPS = t - lastCorrectionT;
    const timePastAllGPS = t - lastGPSTime;
    if (timePastAllGPS > 3 && prep.gpsFixes.length > 0) {
      const decay = Math.exp(CONFIG.GPS_DECAY_RATE_AFTER_ALL * dt);
      vx *= decay;
      vy *= decay;
    } else if (timeSinceGPS > 5 && timePastAllGPS <= 0) {
      const decay = Math.exp(CONFIG.GPS_DECAY_RATE_GAP * dt);
      vx *= decay;
      vy *= decay;
    }

    // Apply physical energy bounds (altitude drop physics)
    if (prep.peakAlt > 0 && t > prep.peakAltTime) {
      const currentAlt = prep.altAtTime(t);
      const altDrop = prep.peakAlt - currentAlt;
      if (altDrop > 1) {
        const timeSincePeakAlt = t - prep.peakAltTime;
        const efficiency = CONFIG.ENERGY_EFFICIENCY_START * Math.exp(CONFIG.ENERGY_EFFICIENCY_DECAY * timeSincePeakAlt);
        const energySpeed = Math.sqrt(
          (prep.launchSpeed * prep.launchSpeed + 2 * CONFIG.G * altDrop) * efficiency,
        );

        const currentSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);

        // Cap speed by energy ceiling
        if (currentSpeed > energySpeed) {
          const capScale = energySpeed / currentSpeed;
          vx *= capScale;
          vy *= capScale;
        }

        // Boost speed by energy floor (descending only)
        const currentVzForFloor = interp(prep.baroVz, t, (p) => (p as any).vz);
        const isDescending = currentVzForFloor !== null && currentVzForFloor < -1;
        const gpsConfirmsLow = gpsIdx < prep.gpsFixes.length &&
          prep.gpsFixes[gpsIdx].speed < 5 && Math.abs(prep.gpsFixes[gpsIdx].t - t) < 3;

        if (isDescending && !gpsConfirmsLow && altDrop > 5) {
          const energyFloor = energySpeed * CONFIG.ENERGY_FLOOR_FACTOR;
          if (currentSpeed < energyFloor) {
            const boostScale = energyFloor / Math.max(currentSpeed, 0.1);
            vx *= boostScale;
            vy *= boostScale;
          }
        }
      }
    }

    // Friction decay speed cap during GPS gaps
    if (timeSinceGPS > 2 && peakCorrectedSpeed > 0) {
      const timeSincePeak = t - peakCorrectedTime;
      const frictionDecay = Math.exp(CONFIG.FRICTION_DECAY_RATE * Math.max(0, timeSincePeak));
      const speedCap = peakCorrectedSpeed * frictionDecay;
      const horizSpeed = Math.sqrt(vx * vx + vy * vy);
      if (horizSpeed > speedCap) {
        const capScale = speedCap / horizSpeed;
        vx *= capScale;
        vy *= capScale;
      }
    }

    // GPS correction (adaptive complementary filter)
    while (gpsIdx < prep.gpsFixes.length - 1 && prep.gpsFixes[gpsIdx + 1].t <= t) {
      gpsIdx++;
    }
    const currentFix = prep.gpsFixes[gpsIdx];
    if (currentFix && Math.abs(currentFix.t - t) < 0.05 && currentFix.t > lastCorrectionT) {
      const timeSinceCorrection = currentFix.t - lastCorrectionT;

      // GPS lag prevention (descending coaster cannot drop speed rapidly)
      const prevFix = gpsIdx > 0 ? prep.gpsFixes[gpsIdx - 1] : null;
      const gpsSpeedDropped = prevFix && currentFix.speed < prevFix.speed * 0.8;
      let altitudeDropping = false;
      if (prep.sortedBaro.length >= 2) {
        const recentBaro = prep.sortedBaro.filter(
          (b) => b.seconds_elapsed > t - 3 && b.seconds_elapsed <= t,
        );
        if (recentBaro.length >= 2) {
          const altStart = getRowNumber(recentBaro[0], 'relative_altitude') ||
            getRowNumber(recentBaro[0], 'relativeAltitude');
          const altEnd = getRowNumber(recentBaro[recentBaro.length - 1], 'relative_altitude') ||
            getRowNumber(recentBaro[recentBaro.length - 1], 'relativeAltitude');
          altitudeDropping = altEnd < altStart - 0.5;
        }
      }

      if (gpsSpeedDropped && altitudeDropping && currentFix.speed > 3) {
        lastCorrectionT = currentFix.t;
        prevAWorld = aWorld;
        prevT = t;
        continue;
      }

      lastCorrectionT = currentFix.t;

      const integratedSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const gpsSpeed = currentFix.speed;
      let alpha = getAdaptiveAlpha(gpsSpeed, currentFix.accuracy);

      const currentVz = interp(prep.baroVz, t, (p) => (p as any).vz);
      if (currentVz !== null && currentVz < -2) {
        alpha *= 0.3; // trust IMU more during rapid descents
      }

      // Running bias update based on GPS error rate
      if (timeSinceCorrection > 0.5 && integratedSpeed > 0.1) {
        const speedError = integratedSpeed - gpsSpeed;
        const impliedBiasRate = speedError / timeSinceCorrection;
        if (Math.abs(impliedBiasRate) < CONFIG.MAX_BIAS_RATE) {
          const horizSpeed = Math.sqrt(vx * vx + vy * vy);
          if (horizSpeed > 0.1) {
            runningBiasX += CONFIG.BIAS_LEARN_RATE * impliedBiasRate * (vx / horizSpeed);
            runningBiasY += CONFIG.BIAS_LEARN_RATE * impliedBiasRate * (vy / horizSpeed);
          }
        }
      }

      // Speed correction via complementary filter
      if (integratedSpeed > 0.1) {
        const targetSpeed = integratedSpeed + alpha * (gpsSpeed - integratedSpeed);
        const scale = targetSpeed / integratedSpeed;
        vx *= scale;
        vy *= scale;
      } else if (gpsSpeed < 0.5) {
        vx *= (1 - alpha);
        vy *= (1 - alpha);
      }

      // Direction/Bearing correction
      if (currentFix.bearing > 0 && gpsSpeed > 2) {
        const bearingRad = currentFix.bearing * (Math.PI / 180);
        const horizSpeed = Math.sqrt(vx * vx + vy * vy);
        if (horizSpeed > 0.1) {
          const dirAlpha = alpha * CONFIG.COMP_FILTER_BEARING_ALPHA;
          const currentDir = Math.atan2(vx, vy);
          const targetDir = bearingRad;
          let dAngle = targetDir - currentDir;
          while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
          while (dAngle < -Math.PI) dAngle += 2 * Math.PI;
          const blendedDir = currentDir + dirAlpha * dAngle;
          vx = horizSpeed * Math.sin(blendedDir);
          vy = horizSpeed * Math.cos(blendedDir);
        }
      }

      const correctedSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (correctedSpeed > peakCorrectedSpeed) {
        peakCorrectedSpeed = correctedSpeed;
        peakCorrectedTime = t;
      }

      // Position anchor update (smooth guidance, no discrete teleport jumps)
      if (currentFix.localX !== undefined && currentFix.localY !== undefined) {
        targetGpsX = currentFix.localX;
        targetGpsY = currentFix.localY;
      }
    }

    // Speed sanity cap
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (speed > CONFIG.MAX_SPEED_MPS) {
      const scale = CONFIG.MAX_SPEED_MPS / speed;
      vx *= scale;
      vy *= scale;
      vz *= scale;
    }

    // Calculate Euler angles and forward tangent vector in world frame from orientation quaternion
    const q = quatResult.quat;
    const sinPitch = 2 * (q.w * q.x - q.y * q.z);
    const pitch = Math.asin(Math.max(-1, Math.min(1, sinPitch)));
    const roll = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
    const yaw = Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.x * q.x + q.z * q.z));
    const forwardTangent = rotateVec3(q, { x: 0, y: 1, z: 0 });

    // Blend velocity vector direction with 3D forward tangent during high-speed movement
    if (speed > 1.5) {
      const tangentBlend = 0.25;
      vx = (1 - tangentBlend) * vx + tangentBlend * speed * forwardTangent.x;
      vy = (1 - tangentBlend) * vy + tangentBlend * speed * forwardTangent.y;
      vz = (1 - tangentBlend) * vz + tangentBlend * speed * forwardTangent.z;
    }

    // Continuous smooth position guidance toward GPS anchor (eliminates staircase teleport jumps)
    let posCorrVx = 0;
    let posCorrVy = 0;
    if (targetGpsX !== null && targetGpsY !== null) {
      const errX = targetGpsX - posX;
      const errY = targetGpsY - posY;
      const errDist = Math.hypot(errX, errY);
      const maxCorrSpeed = Math.max(0.5, Math.min(4.0, errDist * 0.35));
      const corrFactor = 0.3; // smooth relaxation over ~3s
      posCorrVx = Math.max(-maxCorrSpeed, Math.min(maxCorrSpeed, errX * corrFactor));
      posCorrVy = Math.max(-maxCorrSpeed, Math.min(maxCorrSpeed, errY * corrFactor));
    }

    // Position integration (continuous C1 velocity path)
    if (dt > 0 && dt < 0.1) {
      posX += (vx + posCorrVx) * dt;
      posY += (vy + posCorrVy) * dt;
      posZ += vz * dt;

      // Blend Z altitude toward calibrated barometer elevation
      const currentBaroAlt = prep.altAtTime(t);
      if (currentBaroAlt !== 0 || prep.peakAlt > 0) {
        posZ += 0.05 * (currentBaroAlt - posZ);
      }
    }

    // Directional g-force decomposition
    const horizSpeed = Math.sqrt(vx * vx + vy * vy);
    let longitudinalG = 0;
    let lateralG = 0;
    const verticalG = filtAz / CONFIG.G + 1;

    if (horizSpeed > 0.5) {
      const dirX = vx / horizSpeed;
      const dirY = vy / horizSpeed;
      longitudinalG = (filtAx * dirX + filtAy * dirY) / CONFIG.G;
      lateralG = (filtAx * (-dirY) + filtAy * dirX) / CONFIG.G;
    }

    const totalSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);

    output.push({
      t,
      speed: totalSpeed * CONFIG.MPS_TO_MPH,
      groundSpeed: horizSpeed * CONFIG.MPS_TO_MPH,
      vx, vy, vz,
      ax: filtAx,
      ay: filtAy,
      az: filtAz,
      posX, posY, posZ,
      lateralG,
      longitudinalG,
      verticalG,
      pitch,
      roll,
      yaw,
    });

    prevAWorld = aWorld;
    prevT = t;
  }

  return output.length > 0 ? output : null;
}
