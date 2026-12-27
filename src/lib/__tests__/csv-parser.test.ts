import { describe, it, expect } from 'vitest';
import { parseCSV, validateSensorCSV, detectTimestampUnit, normalizeTimestampToSeconds } from '../csv-parser';

describe('csv-parser', () => {
  it('should parse simple CSV and normalize headers', async () => {
    const csvContent = 'LoggingTime,X,Y,Z\n1.0,0.1,0.2,0.3\n2.0,0.4,0.5,0.6';
    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    expect(result.rows).toHaveLength(2);
    expect(result.headers).toContain('seconds_elapsed');
    expect(result.headers).toContain('x');
    expect(result.rows[0].seconds_elapsed).toBe(1.0);
    expect(result.rows[0].x).toBe(0.1);
  });

  it('should detect timestamp units correctly across scales', () => {
    expect(detectTimestampUnit(1.5)).toBe('s');
    expect(detectTimestampUnit(1700000000)).toBe('s');
    expect(detectTimestampUnit(1700000000000)).toBe('ms');
    expect(detectTimestampUnit(1700000000000000)).toBe('us');
    expect(detectTimestampUnit(1780000000000000000)).toBe('ns');

    expect(normalizeTimestampToSeconds(1700000000000)).toBe(1700000000);
    expect(normalizeTimestampToSeconds(1780000000000000000)).toBe(1780000000);
  });

  it('should detect and convert nanosecond timestamps and compute median epoch', async () => {
    const minNano = 1780000000000000000;
    const csvContent = `LoggingTime,Time,X\n0,${minNano},0.1\n1,${minNano + 1000000000},0.2\n2,${minNano + 2000000000},0.3`;
    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    expect(result.epochSeconds).toBeCloseTo(1780000000, 1);
    expect(result.rows[0].seconds_elapsed).toBe(0);
    expect(result.rows[1].seconds_elapsed).toBe(1);
  });

  it('should preserve null for missing/blank/NaN cells rather than fabricating 0', async () => {
    const csvContent = 'seconds_elapsed,x,y,z\n1.0,0.5,,NaN\n2.0,1.2,3.4,5.6';
    const file = new File([csvContent], 'accel.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].x).toBe(0.5);
    expect(result.rows[0].y).toBeNull();
    expect(result.rows[0].z).toBeNull();
  });

  it('should validate sensor required columns', async () => {
    const validAccel = 'seconds_elapsed,x,y,z\n1.0,0.1,0.2,0.3';
    const validParsed = await parseCSV(new File([validAccel], 'accel.csv', { type: 'text/csv' }));
    expect(validateSensorCSV('accelerometer', validParsed).valid).toBe(true);

    const invalidAccel = 'seconds_elapsed,altitude,speed\n1.0,100,50';
    const invalidParsed = await parseCSV(new File([invalidAccel], 'bad.csv', { type: 'text/csv' }));
    const validation = validateSensorCSV('accelerometer', invalidParsed);
    expect(validation.valid).toBe(false);
    expect(validation.error).toContain('missing required X, Y, Z');

    const validLoc = 'seconds_elapsed,latitude,longitude\n1.0,37.5,-122.1';
    const locParsed = await parseCSV(new File([validLoc], 'loc.csv', { type: 'text/csv' }));
    expect(validateSensorCSV('location', locParsed).valid).toBe(true);
  });

  it('matches normalized jerk headers after stripping punctuation', async () => {
    const csvContent = 'seconds_elapsed,Jerk (m/s^3)\n0.0,1.5\n0.1,1.7';
    const result = await parseCSV(new File([csvContent], 'jerk.csv', { type: 'text/csv' }));
    expect(result.headers).toContain('jerk');
    expect(result.rows[0].jerk).toBe(1.5);
  });

  it('preserves foot and mph units from original headers', async () => {
    const height = await parseCSV(new File(['seconds_elapsed,Height (ft)\n0,10\n1,20'], 'Height_processed_data.csv'));
    expect(height.detectedUnits.relative_altitude).toBe('ft');
    const speed = await parseCSV(new File(['seconds_elapsed,Speed (mph)\n0,30\n1,40'], 'Speed_processed_data.csv'));
    expect(speed.detectedUnits.speed).toBe('mph');
  });

  it('should deduplicate rows within 1ms tolerance', async () => {
    const csvContent = 'LoggingTime,X\n1.0,0.1\n1.0005,0.2\n1.002,0.3';
    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].seconds_elapsed).toBe(1.0);
    expect(result.rows[1].seconds_elapsed).toBe(1.002);
  });
});
