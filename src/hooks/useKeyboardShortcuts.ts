import { useEffect } from 'react';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';

interface Options {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  enabled: boolean;
}

export function useKeyboardShortcuts({ videoRef, enabled }: Options) {
  useEffect(() => {
    if (!enabled) return;

    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // Undo / Redo keyboard shortcuts
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useHUDStore.getState().redo();
        } else {
          useHUDStore.getState().undo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useHUDStore.getState().redo();
        return;
      }

      const { adjustSyncOffset, setPlaying } = usePlaybackStore.getState();
      const video = videoRef.current;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          if (video) {
            if (video.paused) { video.play(); setPlaying(true); }
            else { video.pause(); setPlaying(false); }
          }
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (video) video.currentTime = Math.max(0, video.currentTime - (e.shiftKey ? 5 : 1));
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (video) video.currentTime = Math.min(video.duration, video.currentTime + (e.shiftKey ? 5 : 1));
          break;
        case '[':
          e.preventDefault();
          adjustSyncOffset(e.shiftKey ? -0.5 : -0.05);
          break;
        case ']':
          e.preventDefault();
          adjustSyncOffset(e.shiftKey ? 0.5 : 0.05);
          break;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, videoRef]);
}
