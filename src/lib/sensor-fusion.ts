import { rotateVec3, quatConjugate, quatNormalize, slerp } from './quaternion';
import type { Quat, Vec3 } from './quaternion';
import type { RawRow } from './types';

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
}

const MPS_TO_MPH = 2.23694;
const MAX_SPEED_MPS = 67; // ~150 mph sanity cap
const G = 9.81;

function extractQuat(row: RawRow): Quat | null {
  const w = row.qw as number | undefined;
  const x = row.qx as number | undefined;
  const y = row.qy as number | undefined;
  const z = row.qz as number | undefined;
  if (w === undefined || x === undefined || y === undefined || z === undefined) return null;
  if (!isFinite(w) || !isFinite(x) || !isFinite(y) || !isFinite(z)) return null;
  const mag = Math.sqrt(w * w + x * x + y * y + z * z);
  if (mag < 0.9 || mag > 1.1) return null;
  return quatNormalize({ w, x, y, z });
}

function extractAccel(row: RawRow): Vec3 {
  return {
    x: (row.x as number) ?? 0,
    y: (row.y as number) ?? 0,
    z: (row.z as number) ?? 0,
  };
}

function extractGPSFixes(rows: RawRow[]): GPSFix[] {
  const fixes: GPSFix[] = [];
  for (const r of rows) {
    const speed = r.speed as number ?? -1;
    if (speed < 0) continue;
    fixes.push({
      t: r.seconds_elapsed,
      speed,
      bearing: (r.bearing as number) ?? 0,
      lat: (r.latitude as number) ?? 0,
      lon: (r.longitude as number) ?? 0,
      accuracy: (r.h_accuracy as number) ?? (r.horizontal_accuracy as number) ?? 10,
    });
  }
  return fixes.sort((a, b) => a.t - b.t);
}

function computeBaroVerticalVelocity(baroRows: RawRow[]): { t: number; vz: number }[] {
  if (baroRows.length < 5) return [];
  const sorted = [...baroRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const result: { t: number; vz: number }[] = [];

  for (let i = 2; i < sorted.length - 2; i++) {
    const dt = sorted[i + 2].seconds_elapsed - sorted[i - 2].seconds_elapsed;
    if (dt < 0.001) continue;
    const alt2 = (sorted[i + 2].relative_altitude as number) ?? (sorted[i + 2].relativeAltitude as number) ?? 0;
    const alt0 = (sorted[i - 2].relative_altitude as number) ?? (sorted[i - 2].relativeAltitude as number) ?? 0;
    result.push({
      t: sorted[i].seconds_elapsed,
      vz: (alt2 - alt0) / dt,
    });
  }
  return result;
}

function computeEnergyCeiling(baroRows: RawRow[]): { peakAlt: number; altAtTime: (t: number) => number } {
  if (baroRows.length < 3) return { peakAlt: 0, altAtTime: () => 0 };
  const sorted = [...baroRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const altitudes = sorted.map(
    (r) => (r.relative_altitude as number) ?? (r.relativeAltitude as number) ?? 0,
  );
  const times = sorted.map((r) => r.seconds_elapsed);
  const peakAlt = Math.max(...altitudes);

  return {
    peakAlt,
    altAtTime: (t: number): number => {
      if (t <= times[0]) return altitudes[0];
      if (t >= times[times.length - 1]) return altitudes[altitudes.length - 1];
      let lo = 0, hi = times.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (times[mid] <= t) lo = mid; else hi = mid;
      }
      const frac = (t - times[lo]) / (times[hi] - times[lo]);
      return altitudes[lo] + (altitudes[hi] - altitudes[lo]) * frac;
    },
  };
}

function interpBaroVz(baroVz: { t: number; vz: number }[], t: number): number | null {
  if (!baroVz.length) return null;
  if (t <= baroVz[0].t) return baroVz[0].vz;
  if (t >= baroVz[baroVz.length - 1].t) return baroVz[baroVz.length - 1].vz;

  let lo = 0, hi = baroVz.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (baroVz[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = baroVz[lo], b = baroVz[hi];
  const frac = (t - a.t) / (b.t - a.t);
  return a.vz + (b.vz - a.vz) * frac;
}

function findQuatAtTime(
  orientRows: RawRow[],
  t: number,
  lastIdx: number,
): { quat: Quat; idx: number } | null {
  // Advance index to find bracket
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
  // Find static periods: GPS speed < 0.5 m/s for > 1.5s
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

  // Also check start of recording (before first valid GPS)
  if (gpsFixes.length > 0 && gpsFixes[0].t > startT + 1.5) {
    staticPeriods.unshift({ start: startT, end: Math.min(startT + 3, gpsFixes[0].t) });
  }

  if (!staticPeriods.length) return { x: 0, y: 0, z: 0 };

  // Compute average world-frame acceleration during static periods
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
      const aWorld = rotateVec3(quatConjugate(result.quat), aBody);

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
  // Degrade trust for poor GPS accuracy
  if (accuracy > 15) alpha *= 0.15;
  else if (accuracy > 10) alpha *= 0.4;
  // Good accuracy boost ONLY at very low speed (walking/stationary)
  else if (accuracy < 5 && gpsSpeed < 3) alpha = Math.min(alpha * 1.2, 0.95);
  return alpha;
}

export function fuseSensors(input: FusionInput): FusedPoint[] | null {
  const { accelRows, orientRows, locationRows, baroRows } = input;

  if (!accelRows.length || !orientRows.length) return null;

  // Verify quaternion data is present
  const sampleQuat = extractQuat(orientRows[0]);
  if (!sampleQuat) return null;

  // Sort inputs by time
  const sortedAccel = [...accelRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const sortedOrient = [...orientRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const gpsFixes = extractGPSFixes(locationRows);
  const baroVz = computeBaroVerticalVelocity(baroRows);

  const startT = sortedAccel[0].seconds_elapsed;
  const endT = sortedAccel[sortedAccel.length - 1].seconds_elapsed;

  // Step 2: Bias estimation
  const bias = estimateBias(sortedAccel, sortedOrient, gpsFixes, startT, endT);

  // Precompute barometer altitude for physics sanity check and energy ceiling
  const sortedBaro = [...baroRows].sort((a, b) => a.seconds_elapsed - b.seconds_elapsed);
  const { peakAlt, altAtTime } = computeEnergyCeiling(baroRows);

  // Energy ceiling: maximum speed from altitude drop since peak
  // v_max = sqrt((v_launch² + 2*g*drop) * efficiency(t))
  // Launch speed: use max GPS speed as lower bound (GPS underreports by ~50%)
  const maxGPSSpeed = gpsFixes.reduce((max, f) => Math.max(max, f.speed), 0);
  const launchSpeed = Math.max(maxGPSSpeed, gpsFixes.find((f) => f.speed > 8)?.speed ?? 12);
  // Time of peak altitude (start of ride after lift)
  const peakAltTime = sortedBaro.length > 0
    ? sortedBaro.reduce((best, r) => {
        const alt = (r.relative_altitude as number) ?? (r.relativeAltitude as number) ?? 0;
        const bestAlt = (best.relative_altitude as number) ?? (best.relativeAltitude as number) ?? 0;
        return alt > bestAlt ? r : best;
      }).seconds_elapsed
    : startT;

  // Step 4-7: 3D vector integration with LP filter and drift control
  const output: FusedPoint[] = [];
  let vx = 0, vy = 0, vz = 0;
  let posX = 0, posY = 0, posZ = 0;
  let orientIdx = 0;
  let gpsIdx = 0;
  let lastCorrectionT = startT;
  let prevAWorld: Vec3 = { x: 0, y: 0, z: 0 };
  let prevT = startT;

  // Low-pass filter (2 Hz cutoff at 100 Hz → alpha ≈ 0.11)
  const LP_ALPHA = 0.11;
  let filtAx = 0, filtAy = 0, filtAz = 0;

  // Running bias correction
  let runningBiasX = bias.x;
  let runningBiasY = bias.y;
  let runningBiasZ = bias.z;
  let peakCorrectedSpeed = 0;
  let peakCorrectedTime = startT;

  const lastGPSTime = gpsFixes.length > 0 ? gpsFixes[gpsFixes.length - 1].t : startT;

  // Precompute GPS local coordinates
  if (gpsFixes.length > 0) {
    const firstFix = gpsFixes[0];
    const R = 6371000;
    const originLat = firstFix.lat;
    const originLon = firstFix.lon;
    for (const fix of gpsFixes) {
      (fix as GPSFix & { localX?: number; localY?: number }).localX =
        ((fix.lon - originLon) * (Math.PI / 180)) * Math.cos(originLat * (Math.PI / 180)) * R;
      (fix as GPSFix & { localX?: number; localY?: number }).localY =
        ((fix.lat - originLat) * (Math.PI / 180)) * R;
    }
  }

  for (let i = 0; i < sortedAccel.length; i++) {
    const row = sortedAccel[i];
    const t = row.seconds_elapsed;
    const dt = t - prevT;

    const quatResult = findQuatAtTime(sortedOrient, t, orientIdx);
    if (!quatResult) {
      prevT = t;
      continue;
    }
    orientIdx = quatResult.idx;

    // Body-to-world rotation with bias correction
    const aBody = extractAccel(row);
    const aWorldRaw = rotateVec3(quatConjugate(quatResult.quat), {
      x: aBody.x - runningBiasX,
      y: aBody.y - runningBiasY,
      z: aBody.z - runningBiasZ,
    });

    // Low-pass filter (removes vibration/pocket noise)
    filtAx += LP_ALPHA * (aWorldRaw.x - filtAx);
    filtAy += LP_ALPHA * (aWorldRaw.y - filtAy);
    filtAz += LP_ALPHA * (aWorldRaw.z - filtAz);
    const aWorld: Vec3 = { x: filtAx, y: filtAy, z: filtAz };

    // Integration
    if (i > 0 && dt > 0 && dt < 0.1) {
      vx += 0.5 * (prevAWorld.x + aWorld.x) * dt;
      vy += 0.5 * (prevAWorld.y + aWorld.y) * dt;
      vz += 0.5 * (prevAWorld.z + aWorld.z) * dt;
    }

    // Barometer vertical velocity constraint
    const baroVertVel = interpBaroVz(baroVz, t);
    if (baroVertVel !== null) {
      vz = baroVertVel;
    }

    // GPS gap drift control
    const timeSinceGPS = t - lastCorrectionT;
    const timePastAllGPS = t - lastGPSTime;
    if (timePastAllGPS > 3 && gpsFixes.length > 0) {
      const decay = Math.exp(-0.17 * dt);
      vx *= decay;
      vy *= decay;
    } else if (timeSinceGPS > 5 && timePastAllGPS <= 0) {
      const decay = Math.exp(-0.02 * dt);
      vx *= decay;
      vy *= decay;
    }

    // Energy constraint: speed bounded by physics of altitude change
    if (peakAlt > 0 && t > peakAltTime) {
      const currentAlt = altAtTime(t);
      const altDrop = peakAlt - currentAlt;
      if (altDrop > 1) {
        // Time-dependent efficiency: starts high (minimal friction at first),
        // decays as cumulative friction losses grow over the ride
        const timeSincePeakAlt = t - peakAltTime;
        const efficiency = 0.97 * Math.exp(-0.005 * timeSincePeakAlt);
        const energySpeed = Math.sqrt(
          (launchSpeed * launchSpeed + 2 * G * altDrop) * efficiency,
        );

        const currentSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);

        // Ceiling: can't exceed energy-based maximum
        if (currentSpeed > energySpeed) {
          const capScale = energySpeed / currentSpeed;
          vx *= capScale;
          vy *= capScale;
        }

        // Floor: only apply when altitude is ACTIVELY dropping (not on brake run).
        // The floor prevents GPS from suppressing speed below physics during descents.
        // Do NOT apply when: altitude is flat/rising (brake run) or GPS confirms low speed.
        const currentVzForFloor = interpBaroVz(baroVz, t);
        const isDescending = currentVzForFloor !== null && currentVzForFloor < -1;
        const gpsConfirmsLow = gpsIdx < gpsFixes.length &&
          gpsFixes[gpsIdx].speed < 5 && Math.abs(gpsFixes[gpsIdx].t - t) < 3;

        if (isDescending && !gpsConfirmsLow && altDrop > 5) {
          const energyFloor = energySpeed * 0.6;
          if (currentSpeed < energyFloor) {
            const boostScale = energyFloor / Math.max(currentSpeed, 0.1);
            vx *= boostScale;
            vy *= boostScale;
          }
        }
      }
    }

    // Friction-decay speed cap during GPS gaps
    if (timeSinceGPS > 2 && peakCorrectedSpeed > 0) {
      const timeSincePeak = t - peakCorrectedTime;
      const frictionDecay = Math.exp(-0.028 * Math.max(0, timeSincePeak));
      const speedCap = peakCorrectedSpeed * frictionDecay;
      const horizSpeed = Math.sqrt(vx * vx + vy * vy);
      if (horizSpeed > speedCap) {
        const capScale = speedCap / horizSpeed;
        vx *= capScale;
        vy *= capScale;
      }
    }

    // GPS correction (adaptive complementary filter)
    while (gpsIdx < gpsFixes.length - 1 && gpsFixes[gpsIdx + 1].t <= t) {
      gpsIdx++;
    }
    const currentFix = gpsFixes[gpsIdx];
    if (currentFix && Math.abs(currentFix.t - t) < 0.05 && currentFix.t > lastCorrectionT) {
      const timeSinceCorrection = currentFix.t - lastCorrectionT;

      // Physics sanity check: if GPS speed dropped but barometer shows altitude
      // is also dropping, the coaster is descending = gaining speed. GPS is lagging.
      const prevFix = gpsIdx > 0 ? gpsFixes[gpsIdx - 1] : null;
      const gpsSpeedDropped = prevFix && currentFix.speed < prevFix.speed * 0.8;
      let altitudeDropping = false;
      if (sortedBaro.length >= 2) {
        // Check if altitude decreased over the last few seconds
        const recentBaro = sortedBaro.filter(
          (b) => b.seconds_elapsed > t - 3 && b.seconds_elapsed <= t,
        );
        if (recentBaro.length >= 2) {
          const altStart = recentBaro[0].relative_altitude as number ??
            recentBaro[0].relativeAltitude as number ?? 0;
          const altEnd = recentBaro[recentBaro.length - 1].relative_altitude as number ??
            recentBaro[recentBaro.length - 1].relativeAltitude as number ?? 0;
          altitudeDropping = altEnd < altStart - 0.5;
        }
      }

      // Skip correction if GPS is clearly lagging (speed dropped while descending)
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

      // During rapid descent (altitude dropping fast), the coaster is accelerating.
      // GPS can't keep up with rapid speed changes, so reduce its influence.
      const currentVz = interpBaroVz(baroVz, t);
      if (currentVz !== null && currentVz < -2) {
        alpha *= 0.3; // descending rapidly — trust IMU more
      }

      // Running bias update
      if (timeSinceCorrection > 0.5 && integratedSpeed > 0.1) {
        const speedError = integratedSpeed - gpsSpeed;
        const impliedBiasRate = speedError / timeSinceCorrection;
        if (Math.abs(impliedBiasRate) < 3.0) {
          const horizSpeed = Math.sqrt(vx * vx + vy * vy);
          if (horizSpeed > 0.1) {
            runningBiasX += 0.15 * impliedBiasRate * (vx / horizSpeed);
            runningBiasY += 0.15 * impliedBiasRate * (vy / horizSpeed);
          }
        }
      }

      // Speed correction
      if (integratedSpeed > 0.1) {
        const targetSpeed = integratedSpeed + alpha * (gpsSpeed - integratedSpeed);
        const scale = targetSpeed / integratedSpeed;
        vx *= scale;
        vy *= scale;
      } else if (gpsSpeed < 0.5) {
        vx *= (1 - alpha);
        vy *= (1 - alpha);
      }

      // Direction correction
      if (currentFix.bearing > 0 && gpsSpeed > 2) {
        const bearingRad = currentFix.bearing * (Math.PI / 180);
        const horizSpeed = Math.sqrt(vx * vx + vy * vy);
        if (horizSpeed > 0.1) {
          const dirAlpha = alpha * 0.5;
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

      // Position correction
      const fixWithLocal = currentFix as GPSFix & { localX?: number; localY?: number };
      if (fixWithLocal.localX !== undefined && fixWithLocal.localY !== undefined) {
        const posAlpha = alpha * 0.3;
        posX += posAlpha * (fixWithLocal.localX - posX);
        posY += posAlpha * (fixWithLocal.localY - posY);
      }
    }

    // Sanity cap
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (speed > MAX_SPEED_MPS) {
      const scale = MAX_SPEED_MPS / speed;
      vx *= scale;
      vy *= scale;
      vz *= scale;
    }

    // Position integration
    if (dt > 0 && dt < 0.1) {
      posX += vx * dt;
      posY += vy * dt;
      posZ += vz * dt;
    }

    // Directional g-force decomposition
    const horizSpeed = Math.sqrt(vx * vx + vy * vy);
    let longitudinalG = 0;
    let lateralG = 0;
    const verticalG = filtAz / G + 1;

    if (horizSpeed > 0.5) {
      const dirX = vx / horizSpeed;
      const dirY = vy / horizSpeed;
      longitudinalG = (filtAx * dirX + filtAy * dirY) / G;
      lateralG = (filtAx * (-dirY) + filtAy * dirX) / G;
    }

    const totalSpeed = Math.sqrt(vx * vx + vy * vy + vz * vz);

    output.push({
      t,
      speed: totalSpeed * MPS_TO_MPH,
      groundSpeed: horizSpeed * MPS_TO_MPH,
      vx, vy, vz,
      ax: filtAx,
      ay: filtAy,
      az: filtAz,
      posX, posY, posZ,
      lateralG,
      longitudinalG,
      verticalG,
    });

    prevAWorld = aWorld;
    prevT = t;
  }

  return output.length > 0 ? output : null;
}
