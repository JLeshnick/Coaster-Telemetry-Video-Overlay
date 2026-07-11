import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PlaybackState {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playbackRate: number;
  syncOffset: number;
  syncPoint: { videoTime: number; telemetryTime: number; source: 'point' | 'auto' | 'manual'; method?: string; label?: string } | null;
  syncConfirmed: boolean;
  isScrubbing: boolean;
  videoAspectRatio: number | null;
  trimStart: number;
  trimEnd: number;
  isTrimming: boolean;

  // Derived: telemetry time = currentTime - syncOffset
  getTelemetryTime: () => number;

  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setPlaying: (p: boolean) => void;
  setPlaybackRate: (r: number) => void;
  setSyncOffset: (offset: number) => void;
  setSyncPoint: (point: { videoTime: number; telemetryTime: number; source: 'point' | 'auto' | 'manual'; method?: string; label?: string } | null) => void;
  setSyncConfirmed: (confirmed: boolean) => void;
  adjustSyncOffset: (delta: number) => void;
  setIsScrubbing: (s: boolean) => void;
  setVideoAspectRatio: (ratio: number) => void;
  setTrim: (start: number, end: number) => void;
  setIsTrimming: (t: boolean) => void;
  toggleTrimMode: (video: HTMLVideoElement | null) => void;
  reset: () => void;
}

export const usePlaybackStore = create<PlaybackState>()(
  persist(
    (set, get) => ({
      currentTime: 0,
      duration: 0,
      isPlaying: false,
      playbackRate: 1,
      syncOffset: 0,
      syncPoint: null,
      syncConfirmed: false,
      isScrubbing: false,
      videoAspectRatio: null,
      trimStart: 0,
      trimEnd: 0, // 0 implies end of video
      isTrimming: false,

      getTelemetryTime: () => {
        const { currentTime, syncOffset } = get();
        return Math.max(0, currentTime - syncOffset);
      },

      setCurrentTime: (currentTime) => set({ currentTime }),
      setDuration: (duration) => set((s) => ({ duration, trimEnd: s.trimEnd === 0 ? duration : s.trimEnd })),
      setPlaying: (isPlaying) => set({ isPlaying }),
      setPlaybackRate: (playbackRate) => set({ playbackRate }),

      setSyncOffset: (syncOffset) => set({ syncOffset }),
      setSyncPoint: (syncPoint) => set({ syncPoint }),
      setSyncConfirmed: (syncConfirmed) => set({ syncConfirmed }),

      adjustSyncOffset: (delta) =>
        set((s) => {
          const nextOffset = Math.round((s.syncOffset + delta) * 1000) / 1000;
          return {
            syncOffset: nextOffset,
            syncConfirmed: true,
            // If adjusted, mark as manual source
            syncPoint: {
              videoTime: s.currentTime,
              telemetryTime: Math.max(0, s.currentTime - nextOffset),
              source: 'manual'
            }
          };
        }),

      setIsScrubbing: (isScrubbing) => set({ isScrubbing }),
      setVideoAspectRatio: (videoAspectRatio) => set({ videoAspectRatio }),
      setTrim: (trimStart, trimEnd) => set({ trimStart, trimEnd }),
      setIsTrimming: (isTrimming) => set({ isTrimming }),

      toggleTrimMode: (video) => {
        const nextVal = !get().isTrimming;
        set({ isTrimming: nextVal });
        if (!nextVal && video) {
          const { trimStart, trimEnd, duration, currentTime } = get();
          const limitEnd = trimEnd || duration;
          if (currentTime < trimStart || currentTime > limitEnd) {
            video.currentTime = trimStart;
            set({ currentTime: trimStart });
          }
        }
      },

      reset: () =>
        set(() => ({ 
          currentTime: 0, 
          duration: 0, 
          isPlaying: false, 
          syncOffset: 0,
          syncPoint: null,
          syncConfirmed: false,
          isScrubbing: false,
          videoAspectRatio: null,
          trimStart: 0,
          trimEnd: 0,
          isTrimming: false
        })),
    }),
    {
      name: 'playback-storage',
      partialize: (state) => ({
        syncOffset: state.syncOffset,
        syncPoint: state.syncPoint,
        syncConfirmed: state.syncConfirmed,
        trimStart: state.trimStart,
        trimEnd: state.trimEnd,
        isTrimming: state.isTrimming
      }),
    }
  )
);
