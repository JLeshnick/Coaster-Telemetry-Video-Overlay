import { describe, it, expect } from 'vitest';
import {
  interp,
  interpAngle,
  rejectGPSOutliers,
  catmullRomSpline3D,
  buildTimeline,
} from '../interpolation';
import { METERS_TO_FEET, MPS_TO_MPH } from '../geo-utils';
import type { TrackPoint } from '../types';

describe('interpolation helpers', () => {
  it('linearly interpolates scalar samples', () => {
    const arr = [{ t: 0, v: 0 }, { t: 2, v: 10 }];
    expect(interp(arr, 1, (p) => (p as unknown as { v: number }).v)).toBeCloseTo(5);
  });

  it('keeps signed attitude angles negative instead of wrapping to [0, 360)', () => {
    const arr = [{ t: 0, v: -20 }, { t: 1, v: -10 }];
    const mid = interpAngle(arr, 0.5, (p) => (p as unknown as { v: number }).v, 'signed');
    expect(mid).toBeCloseTo(-15);
    expect(mid!).toBeLessThan(0);
  });

  it('wraps compass heading across 0/360', () => {
    const arr = [{ t: 0, v: 350 }, { t: 1, v: 10 }];
    const mid = interpAngle(arr, 0.5, (p) => (p as unknown as { v: number }).v, 'heading');
    expect(mid).toBeGreaterThanOrEqual(0);
    expect(mid!).toBeLessThan(360);
    expect(mid).toBeCloseTo(0, 0);
  });

  it('treats GPS outlier threshold as feet/second (~100 m/s)', () => {
    const points: TrackPoint[] = [
      { x: 0, y: 0, z: 0, t: 0, speed: 80, gForce: 1 },
      // 80 m/s = 262 ft/s over 1s — valid for a fast coaster, previously rejected at 100 ft/s
      { x: 80 * METERS_TO_FEET, y: 0, z: 0, t: 1, speed: 80, gForce: 1 },
    ];
    expect(rejectGPSOutliers(points)).toHaveLength(2);
  });

  it('computes fallback kinetic/potential energy in SI units', () => {
    const result = buildTimeline({
      accel: [{ t: 0, gForce: 1 }, { t: 1, gForce: 1 }],
      location: [
        { t: 0, speed: 0, altitude: 0, lat: 0, lon: 0, bearing: 0, trackX: 0, trackY: 0 },
        { t: 1, speed: 60, altitude: 32.8084, lat: 0, lon: 0, bearing: 0, trackX: 1, trackY: 0 },
      ],
      baro: [{ t: 0, altitude: 0 }, { t: 1, altitude: 32.8084 }],
      hr: [], gyro: [], orient: [], gravity: [], mic: [], mag: [],
    });
    const last = result.timeline[result.timeline.length - 1];
    const speedMps = 60 / MPS_TO_MPH;
    expect(last.kineticEnergy).toBeCloseTo(0.5 * speedMps * speedMps, 3);
    expect(last.potentialEnergy).toBeCloseTo(9.81 * (32.8084 / METERS_TO_FEET), 2);
  });

  it('does not pull mid-ride slow points back to the station origin', () => {
    const fusedData = Array.from({ length: 40 }, (_, i) => ({
      t: i * 0.1,
      speed: i < 5 ? 0.2 : i > 30 ? 0.4 : 40,
      groundSpeed: 40,
      vx: 10, vy: 0, vz: 0,
      ax: 0, ay: 0, az: 0,
      posX: i * 2,
      posY: 0,
      posZ: 0,
      lateralG: 0, longitudinalG: 0, verticalG: 1,
    }));
    const result = buildTimeline({
      accel: [{ t: 0, gForce: 1 }, { t: 4, gForce: 1 }],
      location: [],
      baro: [], hr: [], gyro: [], orient: [], gravity: [], mic: [], mag: [],
      fusedData,
    });
    const late = result.trackPoints[result.trackPoints.length - 1];
    expect(late.x).toBeGreaterThan(50);
  });

  it('densifies tracks with Catmull-Rom without changing endpoints', () => {
    const pts: TrackPoint[] = [
      { x: 0, y: 0, z: 0, t: 0, speed: 1, gForce: 1 },
      { x: 1, y: 0, z: 0, t: 1, speed: 1, gForce: 1 },
      { x: 2, y: 1, z: 0, t: 2, speed: 1, gForce: 1 },
      { x: 3, y: 1, z: 1, t: 3, speed: 1, gForce: 1 },
    ];
    const dense = catmullRomSpline3D(pts, 4);
    expect(dense.length).toBeGreaterThan(pts.length);
    expect(dense[0].x).toBeCloseTo(0);
    expect(dense[dense.length - 1].x).toBeCloseTo(3);
  });
});
