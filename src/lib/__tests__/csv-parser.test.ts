import { describe, it, expect } from 'vitest';
import { parseCSV } from '../csv-parser';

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

  it('should detect and convert nanosecond timestamps', async () => {
    const minNano = 1780000000000000000;
    const csvContent = `LoggingTime,X\n${minNano},0.1\n${minNano + 1000000000},0.2`;
    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    expect(result.epochSeconds).toBe(minNano / 1e9);
    expect(result.rows[0].seconds_elapsed).toBe(0);
    expect(result.rows[1].seconds_elapsed).toBe(1);
  });

  it('should deduplicate rows within 1ms tolerance', async () => {
    const csvContent = 'LoggingTime,X\n1.0,0.1\n1.0005,0.2\n1.002,0.3';
    const file = new File([csvContent], 'test.csv', { type: 'text/csv' });
    const result = await parseCSV(file);

    // 1.0005 is within 1ms of 1.0, so it should be skipped
    // 1.002 is 1.5ms after 1.0005, but 2ms after 1.0. Wait, in loop:
    // r0 = 1.0 (added, lastT=1.0)
    // r1 = 1.0005 (diff 0.0005 < 0.001 -> skipped)
    // r2 = 1.002 (diff to lastT (1.0) = 0.002 >= 0.001 -> added)
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].seconds_elapsed).toBe(1.0);
    expect(result.rows[1].seconds_elapsed).toBe(1.002);
  });
});
