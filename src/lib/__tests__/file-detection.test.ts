import { describe, it, expect } from 'vitest';
import { detectFiles, getMissingRequired, PIPELINE_SENSORS } from '../file-detection';

function csv(name: string): File {
  return new File(['seconds_elapsed,x\n0,1'], name, { type: 'text/csv' });
}

describe('file-detection', () => {
  it('detects processed Coaster Logger exports', () => {
    const detected = detectFiles([
      csv('Speed_processed_data.csv'),
      csv('Inversions_processed_data.csv'),
      csv('Jerk_processed_data.csv'),
      csv('Energy_processed_data.csv'),
      csv('Height_processed_data.csv'),
    ]);
    const sensors = detected.map((d) => d.sensor).sort();
    expect(sensors).toEqual(['bankAngle', 'barometer', 'energy', 'jerk', 'speed']);
  });

  it('allows a processed speed + barometer dataset to proceed', () => {
    const detected = detectFiles([csv('Speed_processed_data.csv'), csv('Barometer.csv')]);
    expect(getMissingRequired(detected)).toEqual([]);
  });

  it('includes processed sensors in the pipeline parse list', () => {
    expect(PIPELINE_SENSORS).toEqual(expect.arrayContaining(['speed', 'bankAngle', 'jerk', 'energy']));
  });
});
