import { describe, it, expect } from 'vitest';
import { validateProjectDTO, validateTelemetryData } from '../project-schema';
import { TIMELINE_HZ } from '../constants';

describe('project-schema validation and migration', () => {
  it('validates a correct ProjectDTO', () => {
    const validRaw = {
      schemaVersion: 1,
      pipelineVersion: '2.0',
      timelineHz: TIMELINE_HZ,
      id: 'proj-1',
      name: 'Millennium Force',
      updatedAt: 1700000000000,
      hudState: '{"widgets":[]}',
      playbackState: '{"syncOffset":0}',
      telemetryData: {
        timeline: [],
        chartData: [],
        trackPoints: [],
        duration: 120,
        sensorCoverage: { accelerometer: 500 },
        timelineHz: TIMELINE_HZ,
      },
    };

    const res = validateProjectDTO(validRaw);
    expect(res.valid).toBe(true);
    expect(res.data?.id).toBe('proj-1');
    expect(res.data?.name).toBe('Millennium Force');
    expect(res.data?.telemetryData?.duration).toBe(120);
  });

  it('rejects invalid inputs missing required fields', () => {
    expect(validateProjectDTO(null).valid).toBe(false);
    expect(validateProjectDTO({}).valid).toBe(false);
    expect(validateProjectDTO({ id: '123' }).valid).toBe(false);
    expect(validateProjectDTO({ name: 'No ID' }).valid).toBe(false);
  });

  it('invalidates telemetry cache if timelineHz does not match', () => {
    const mismatchedHz = TIMELINE_HZ === 60 ? 10 : 60;
    const rawWithOldHz = {
      id: 'proj-2',
      name: 'Test Ride',
      updatedAt: Date.now(),
      hudState: '{}',
      playbackState: '{}',
      telemetryData: {
        timeline: [],
        chartData: [],
        trackPoints: [],
        duration: 60,
        timelineHz: mismatchedHz,
      },
    };

    const res = validateProjectDTO(rawWithOldHz);
    expect(res.valid).toBe(true);
    expect(res.data?.telemetryData).toBeNull();
    expect(res.warnings).toBeDefined();
    expect(res.warnings?.[0]).toContain('reprocessed');
  });

  it('validates telemetry structural shape', () => {
    expect(validateTelemetryData(null)).toBe(false);
    expect(validateTelemetryData({})).toBe(false);
    expect(validateTelemetryData({ timeline: [], chartData: [], trackPoints: [], duration: 'invalid' })).toBe(false);
    expect(validateTelemetryData({ timeline: [], chartData: [], trackPoints: [], duration: 100, timelineHz: TIMELINE_HZ })).toBe(true);
  });
});
