import { describe, it, expect } from 'vitest';
import { generateSmoothedTimeline } from '../timeline-smooth';
import type { TelemetryFrame } from '../types';

function frame(partial: Partial<TelemetryFrame> & { t: number }): TelemetryFrame {
  return {
    speed: 0, gForce: 1, altitude: 0, heartRate: null,
    roll: 0, pitch: 0, yaw: 0, leanAngle: 0, dbfs: null,
    angularVelocity: null, heading: 0, trackX: null, trackY: null, trackZ: null,
    lateralG: null, longitudinalG: null, verticalG: null,
    jerk: null, bankAngle: -10, kineticEnergy: null, potentialEnergy: null,
    ...partial,
  };
}

describe('generateSmoothedTimeline', () => {
  it('preserves negative roll and bank angle', () => {
    const timeline = Array.from({ length: 30 }, (_, i) => frame({
      t: i / 60,
      roll: -15,
      pitch: -8,
      bankAngle: -45,
      heading: 10,
    }));
    const smoothed = generateSmoothedTimeline(timeline);
    expect(smoothed[10].roll).toBeLessThan(0);
    expect(smoothed[10].pitch).toBeLessThan(0);
    expect(smoothed[10].bankAngle).toBeCloseTo(-45, 5);
    expect(smoothed[10].heading).toBeGreaterThanOrEqual(0);
    expect(smoothed[10].heading!).toBeLessThan(360);
  });
});
