import { describe, it, expect } from 'vitest';
import { processAccelerometer, processLocation, processBarometer } from '../metrics';

describe('metrics', () => {
  it('should process accelerometer data', () => {
    const rows = [
      { seconds_elapsed: 0.0, x: 0, y: 0, z: 9.81 },
      { seconds_elapsed: 0.1, x: 0, y: 0, z: 9.81 },
    ] as any[];
    const points = processAccelerometer(rows);
    expect(points).toHaveLength(2);
    expect(points[0].t).toBe(0.0);
    // Baseline tare: average of first magnitudes (which is ~9.81 m/s^2 = 1G)
    // 9.81 - baseline (9.81) / 9.81 + 1 = 1G
    expect(points[0].gForce).toBeCloseTo(1.0);
  });

  it('should process location data and convert m/s to mph', () => {
    const rows = [
      { seconds_elapsed: 0.0, latitude: 40, longitude: -74, altitude: 10, speed: 10, bearing: 180 },
      { seconds_elapsed: 1.0, latitude: 40.0001, longitude: -74, altitude: 20, speed: 20, bearing: 180 },
    ] as any[];
    const points = processLocation(rows);
    expect(points).toHaveLength(2);
    expect(points[0].speed).toBeCloseTo(10 * 2.23694); // 10 m/s -> mph
    expect(points[1].altitude).toBeCloseTo(10 * 3.28084); // 20m - 10m baseline = 10m -> feet
  });

  it('should process barometer data and convert meters to feet', () => {
    const rows = [
      { seconds_elapsed: 0.0, relative_altitude: 10 },
      { seconds_elapsed: 1.0, relativeAltitude: 20 },
    ] as any[];
    const points = processBarometer(rows);
    expect(points).toHaveLength(2);
    expect(points[0].altitude).toBeCloseTo(10 * 3.28084);
    expect(points[1].altitude).toBeCloseTo(20 * 3.28084);
  });

  it('does not double-convert foot-denominated processed height CSVs', () => {
    const rows = [
      { seconds_elapsed: 0.0, relative_altitude: 10 },
      { seconds_elapsed: 1.0, relative_altitude: 20 },
    ] as any[];
    const points = processBarometer(rows, { relative_altitude: 'ft' });
    expect(points[0].altitude).toBeCloseTo(10);
    expect(points[1].altitude).toBeCloseTo(20);
  });
});
