import { describe, it, expect } from 'vitest';
import { fuseSensors } from '../sensor-fusion';

describe('sensor-fusion', () => {
  it('should run fuseSensors and match baseline characteristics', () => {
    // Construct a small, realistic mock dataset for a ride POV
    const accelRows = Array.from({ length: 50 }, (_, i) => ({
      seconds_elapsed: i * 0.1,
      x: 0.1 * Math.sin(i * 0.5),
      y: 0.2 * Math.cos(i * 0.5),
      z: 9.81 + 1.5 * Math.sin(i * 0.2),
    }));

    const orientRows = Array.from({ length: 50 }, (_, i) => ({
      seconds_elapsed: i * 0.1,
      qw: 1,
      qx: 0,
      qy: 0,
      qz: 0,
    }));

    const locationRows = [
      { seconds_elapsed: 0.0, latitude: 40.0, longitude: -74.0, altitude: 10, speed: 5, bearing: 90, h_accuracy: 5 },
      { seconds_elapsed: 2.0, latitude: 40.0001, longitude: -73.9999, altitude: 12, speed: 6, bearing: 95, h_accuracy: 5 },
      { seconds_elapsed: 4.0, latitude: 40.0002, longitude: -73.9998, altitude: 15, speed: 8, bearing: 100, h_accuracy: 4 },
    ];

    const baroRows = Array.from({ length: 20 }, (_, i) => ({
      seconds_elapsed: i * 0.25,
      relative_altitude: 2 * Math.sin(i * 0.3),
    }));

    const result = fuseSensors({
      accelRows,
      orientRows,
      locationRows,
      baroRows,
    });

    expect(result).not.toBeNull();
    if (result) {
      expect(result.length).toBeGreaterThan(0);
      // Characterization checks: check first point values
      const first = result[0];
      expect(first.t).toBeCloseTo(0.0);
      expect(first.speed).toBeDefined();
      expect(first.verticalG).toBeCloseTo(1.11, 2);

      // Verify that it runs and doesn't crash or return NaN values for core metrics
      const mid = result[Math.floor(result.length / 2)];
      expect(isNaN(mid.speed)).toBe(false);
      expect(isNaN(mid.verticalG)).toBe(false);
      expect(isNaN(mid.lateralG)).toBe(false);
      expect(isNaN(mid.longitudinalG)).toBe(false);
      expect(isNaN(mid.posX)).toBe(false);
      expect(isNaN(mid.posY)).toBe(false);
      expect(isNaN(mid.posZ)).toBe(false);
    }
  });
});
