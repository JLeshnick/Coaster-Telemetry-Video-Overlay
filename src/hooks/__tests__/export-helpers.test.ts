import { describe, it, expect } from 'vitest';
import { exportEndTime } from '../useVideoExport';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

describe('export duration helpers', () => {
  it('treats trimEnd === 0 as the end of the video', () => {
    expect(exportEndTime(0, 42)).toBe(42);
    expect(exportEndTime(12, 42)).toBe(12);
  });

  it('documents trimEnd 0 as end-of-video in the playback store', () => {
    expect(usePlaybackStore.getState().trimEnd).toBe(0);
  });
});
