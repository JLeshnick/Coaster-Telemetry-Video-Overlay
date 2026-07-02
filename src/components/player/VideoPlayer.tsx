import { useEffect } from 'react';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { HUDLayer } from '@/components/overlay/HUDLayer';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  showHUD?: boolean;
}

export function VideoPlayer({ videoRef, showHUD = true }: Props) {
  const videoUrl = useProjectStore((s) => s.videoUrl);
  const { setCurrentTime, setDuration, setPlaying, setVideoAspectRatio, trimStart, trimEnd } = usePlaybackStore();
  const { layoutMode, canvasWidth, canvasHeight, canvasBgColor, allowOutsideBounds } = useHUDStore();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => {
      const { trimStart, trimEnd } = usePlaybackStore.getState();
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

  return (
    <div className="flex justify-center w-full">
      <div 
        className="relative bg-black rounded-xl overflow-hidden shadow-2xl transition-all duration-300"
        style={allowOutsideBounds ? {
          aspectRatio: `${canvasWidth} / ${canvasHeight}`,
          maxHeight: '62vh',
          height: '62vh',
          backgroundColor: canvasBgColor || 'transparent',
          width: 'auto'
        } : {
          display: 'inline-block'
        }}
      >
        <video
          ref={videoRef}
          src={videoUrl}
          className={allowOutsideBounds ? "block w-full h-full object-contain" : "block max-w-full"}
          style={!allowOutsideBounds ? { maxHeight: '62vh' } : {}}
          preload="metadata"
          playsInline
        />
        {showHUD && <HUDLayer videoRef={videoRef} />}
      </div>
    </div>
  );
}
