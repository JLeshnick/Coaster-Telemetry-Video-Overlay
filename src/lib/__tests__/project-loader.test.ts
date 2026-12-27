import { describe, it, expect, beforeEach } from 'vitest';
import { rehydrateProject } from '../project-loader';
import { resetProjectSession } from '../session';
import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';

describe('project-loader rehydrate isolation & transactional staging', () => {
  beforeEach(() => {
    resetProjectSession();
  });

  it('rehydrates valid project data atomically', async () => {
    const payload = {
      schemaVersion: 1,
      pipelineVersion: '2.0',
      timelineHz: 10,
      id: 'ride-456',
      name: 'Iron Gwazi',
      updatedAt: 1700000000000,
      hudState: '{"widgets":[],"watermarkText":"Gwazi POV"}',
      playbackState: '{"syncConfirmed":true,"syncOffset":5.2}',
      telemetryData: {
        timeline: [{ t: 0, speed: 76, gForce: 4.2, altitude: 200, heartRate: null, roll: null, pitch: null, yaw: null, leanAngle: null, dbfs: null, angularVelocity: null, heading: null, trackX: null, trackY: null, trackZ: null, lateralG: null, longitudinalG: null, verticalG: null }],
        chartData: [],
        trackPoints: [],
        duration: 85,
        sensorCoverage: { accelerometer: 850 },
      },
    };

    const res = await rehydrateProject(payload, { alreadyResolved: true });

    expect(res.ok).toBe(true);
    expect(res.landingStep).toBe('design');
    expect(useProjectStore.getState().projectName).toBe('Iron Gwazi');
    expect(useProjectStore.getState().projectId).toBe('ride-456');
    expect(useTelemetryStore.getState().isReady).toBe(true);
    expect(useTelemetryStore.getState().duration).toBe(85);
  });

  it('does not re-spline cached track points on reload', async () => {
    const trackPoints = Array.from({ length: 8 }, (_, i) => ({
      x: i, y: i, z: 0, t: i, speed: 10, gForce: 1,
    }));
    const payload = {
      schemaVersion: 1,
      pipelineVersion: '2.2',
      timelineHz: 60,
      id: 'ride-roundtrip',
      name: 'Round Trip',
      updatedAt: 1700000000000,
      hudState: '{}',
      playbackState: '{}',
      telemetryData: {
        timeline: [{ t: 0, speed: 10, gForce: 1, altitude: 0, heartRate: null, roll: -12, pitch: null, yaw: null, leanAngle: null, dbfs: null, angularVelocity: null, heading: null, trackX: null, trackY: null, trackZ: null, lateralG: null, longitudinalG: null, verticalG: null }],
        chartData: [],
        trackPoints,
        duration: 8,
        sensorCoverage: {},
        trackSmoothed: true,
      },
    };

    const first = await rehydrateProject(payload, { alreadyResolved: true });
    expect(first.ok).toBe(true);
    expect(useTelemetryStore.getState().trackPoints).toHaveLength(8);

    const second = await rehydrateProject(payload, { alreadyResolved: true });
    expect(second.ok).toBe(true);
    expect(useTelemetryStore.getState().trackPoints).toHaveLength(8);
  });

  it('cleans up and resets session when payload is invalid', async () => {
    // Set up prior dirty store state
    useProjectStore.getState().setProjectName('Old Project');
    useTelemetryStore.getState().setData({
      timeline: [{ t: 0, speed: 10, gForce: 1, altitude: 0, heartRate: null, roll: null, pitch: null, yaw: null, leanAngle: null, dbfs: null, angularVelocity: null, heading: null, trackX: null, trackY: null, trackZ: null, lateralG: null, longitudinalG: null, verticalG: null }],
      chartData: [],
      trackPoints: [],
      duration: 10,
      sensorCoverage: {},
    });

    const badPayload = { id: '', name: '' }; // Missing required schema fields
    const res = await rehydrateProject(badPayload, { alreadyResolved: true });

    expect(res.ok).toBe(false);
    expect(res.landingStep).toBe('upload');
    expect(res.error).toBeDefined();

    // Verify stores were cleaned rather than retaining the old project
    expect(useProjectStore.getState().projectName).toBeNull();
    expect(useTelemetryStore.getState().isReady).toBe(false);
    expect(useTelemetryStore.getState().timeline).toEqual([]);
  });
});
