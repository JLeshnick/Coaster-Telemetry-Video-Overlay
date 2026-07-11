import { useEffect } from 'react';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { useUIStore } from '@/stores/useUIStore';
import { HUDLayer } from '@/components/overlay/HUDLayer';
import { HUDCanvasLayer } from '@/components/overlay/HUDCanvasLayer';
import { HUDInteractionLayer } from '@/components/overlay/HUDInteractionLayer';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  showHUD?: boolean;
  interactive?: boolean;
  hudMode?: 'sync' | 'design';
  /** When provided, caps the video element height so it can fill a flex container */
  maxVideoHeight?: number;
}

export function VideoPlayer({ videoRef, showHUD = true, interactive = false, hudMode = 'design', maxVideoHeight }: Props) {
  const videoUrl = useProjectStore((s) => s.videoUrl);
  const { setCurrentTime, setDuration, setPlaying, setVideoAspectRatio } = usePlaybackStore();
  const videoAspectRatio = usePlaybackStore((s) => s.videoAspectRatio);
  const { canvasWidth, canvasHeight, canvasBgColor, allowOutsideBounds, marginFillMode, splitScreen } = useHUDStore();
  const previewRenderer = useUIStore((s) => s.previewRenderer);

  const forceCanvasLayout = allowOutsideBounds || splitScreen !== 'none';

  useEffect(() => {
    const mainVideo = videoRef.current;
    const bgVideo = document.getElementById('preview-bg-video') as HTMLVideoElement | null;
    if (!mainVideo || !bgVideo) return;

    const syncTime = () => {
      bgVideo.currentTime = mainVideo.currentTime;
    };
    const onPlay = () => {
      bgVideo.play().catch(() => {});
    };
    const onPause = () => {
      bgVideo.pause();
    };

    mainVideo.addEventListener('timeupdate', syncTime);
    mainVideo.addEventListener('play', onPlay);
    mainVideo.addEventListener('pause', onPause);

    // Sync initial state
    bgVideo.currentTime = mainVideo.currentTime;
    if (!mainVideo.paused) {
      bgVideo.play().catch(() => {});
    } else {
      bgVideo.pause();
    }

    return () => {
      mainVideo.removeEventListener('timeupdate', syncTime);
      mainVideo.removeEventListener('play', onPlay);
      mainVideo.removeEventListener('pause', onPause);
    };
  }, [videoRef, marginFillMode, allowOutsideBounds, splitScreen]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => {
      const { trimStart, trimEnd, isScrubbing } = usePlaybackStore.getState();
      if (isScrubbing) return;
      const currentTrimEnd = trimEnd || video.duration;
      if (video.currentTime >= currentTrimEnd) {
        video.pause();
        video.currentTime = trimStart;
        setPlaying(false);
        setCurrentTime(trimStart);
      } else if (video.currentTime < trimStart) {
        video.currentTime = trimStart;
        setCurrentTime(trimStart);
      } else {
        setCurrentTime(video.currentTime);
      }
    };
    const onMeta = () => {
      setDuration(video.duration);
      if (video.videoWidth && video.videoHeight) {
        setVideoAspectRatio(video.videoWidth / video.videoHeight);
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);

    video.addEventListener('timeupdate', onTime);
    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);

    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
    };
  }, [videoRef, setCurrentTime, setDuration, setPlaying, setVideoAspectRatio]);

  let videoStyle: React.CSSProperties = {};
  let videoClass = "block relative z-10";

  if (forceCanvasLayout) {
    videoClass = "block object-contain z-10 absolute";
    if (splitScreen === 'right') {
      videoStyle = { left: 0, top: 0, width: '50%', height: '100%' };
    } else if (splitScreen === 'bottom') {
      videoStyle = { left: 0, top: 0, width: '100%', height: '50%' };
    } else {
      videoStyle = { left: 0, top: 0, width: '100%', height: '100%' };
    }
  } else {
    videoStyle = { maxHeight: '100%', maxWidth: '100%', display: 'block' };
    videoClass = "block relative z-10";
  }

  return (
    <div className="flex items-center justify-center w-full h-full min-h-0 relative">
      <div 
        className="relative bg-black rounded-xl overflow-hidden shadow-2xl transition-all duration-300 flex items-center justify-center"
        style={forceCanvasLayout ? {
          aspectRatio: `${canvasWidth} / ${canvasHeight}`,
          maxHeight: '100%',
          maxWidth: '100%',
          width: 'auto',
          height: 'auto',
          backgroundColor: canvasBgColor || 'transparent',
        } : {
          aspectRatio: videoAspectRatio ? `${videoAspectRatio}` : undefined,
          maxHeight: '100%',
          maxWidth: '100%',
          width: 'auto',
          height: 'auto',
        }}
      >
        {forceCanvasLayout && marginFillMode === 'blur' && (
          <video
            id="preview-bg-video"
            src={videoUrl}
            className="absolute inset-0 w-full h-full object-cover blur-2xl saturate-[130%] opacity-40 pointer-events-none"
            muted
            playsInline
          />
        )}
        <video
          ref={videoRef}
          src={videoUrl}
          className={videoClass}
          style={videoStyle}
          preload="metadata"
          playsInline
        />
        {/* Sync step: always show the minimal canvas alignment overlay. */}
        {hudMode === 'sync' && <HUDCanvasLayer videoRef={videoRef} hudMode="sync" />}

        {/* Design/export: full HUD via the selected renderer. */}
        {showHUD && hudMode !== 'sync' && (previewRenderer === 'canvas'
          ? <>
              <HUDCanvasLayer videoRef={videoRef} hudMode="design" />
              {interactive && <HUDInteractionLayer />}
            </>
          : <HUDLayer videoRef={videoRef} />)}
      </div>
    </div>
  );
}

