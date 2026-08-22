import { describe, it, expect, beforeEach, vi } from 'vitest';
import { resetProjectSession, getCurrentSessionId, isSessionActive } from '../session';
import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';

describe('session reset and monotonic tokens', () => {
  beforeEach(() => {
    resetProjectSession();
  });

  it('increments session token on each reset', () => {
    const s1 = getCurrentSessionId();
    expect(isSessionActive(s1)).toBe(true);

    const s2 = resetProjectSession();
    expect(s2).toBe(s1 + 1);
    expect(isSessionActive(s1)).toBe(false);
    expect(isSessionActive(s2)).toBe(true);
  });

  it('completely resets project, telemetry, playback, and HUD stores', () => {
    // Populate stores with dirty mock data
    useProjectStore.getState().setProjectName('Test Ride');
    useProjectStore.getState().setProjectId('proj-123');
    useTelemetryStore.getState().setData({
      timeline: [{ t: 0, speed: 50, gForce: 2, altitude: 100, heartRate: null, roll: null, pitch: null, yaw: null, leanAngle: null, dbfs: null, angularVelocity: null, heading: null, trackX: null, trackY: null, trackZ: null, lateralG: null, longitudinalG: null, verticalG: null }],
      chartData: [],
      trackPoints: [],
      duration: 10,
      sensorCoverage: { accelerometer: 100 },
    });
    usePlaybackStore.getState().setDuration(120);
    usePlaybackStore.getState().setCurrentTime(45);
    useHUDStore.getState().setWatermark('My Watermark');

    expect(useProjectStore.getState().projectName).toBe('Test Ride');
    expect(useTelemetryStore.getState().isReady).toBe(true);
    expect(usePlaybackStore.getState().currentTime).toBe(45);
    expect(useHUDStore.getState().watermarkText).toBe('My Watermark');

    // Perform session reset
    resetProjectSession();

    // Verify all stores are clean
    expect(useProjectStore.getState().projectName).toBeNull();
    expect(useProjectStore.getState().projectId).toBeNull();
    expect(useProjectStore.getState().videoFile).toBeNull();
    expect(useTelemetryStore.getState().isReady).toBe(false);
    expect(useTelemetryStore.getState().timeline).toEqual([]);
    expect(usePlaybackStore.getState().currentTime).toBe(0);
    expect(usePlaybackStore.getState().duration).toBe(0);
    expect(useHUDStore.getState().watermarkText).toBe('');
  });

  it('revokes blob URL on reset', () => {
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = () => {};
    }
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');
    useProjectStore.setState({ videoUrl: 'blob:http://localhost/test-uuid' });

    resetProjectSession();

    expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost/test-uuid');
    revokeSpy.mockRestore();
  });
});
