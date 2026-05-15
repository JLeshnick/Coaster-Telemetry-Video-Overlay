import { useEffect, useRef } from 'react';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { HUDLayer } from '@/components/overlay/HUDLayer';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function VideoPlayer({ videoRef }: Props) {
  const videoUrl = useProjectStore((s) => s.videoUrl);
  const { setCurrentTime, setDuration, setPlaying } = usePlaybackStore();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => setCurrentTime(video.currentTime);
    const onMeta = () => setDuration(video.duration);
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
  }, [videoRef, setCurrentTime, setDuration, setPlaying]);

  return (
    <div className="relative w-full bg-black rounded-xl overflow-hidden" style={{ aspectRatio: '16/9' }}>
      <video
        ref={videoRef}
        src={videoUrl}
        className="w-full h-full object-contain"
        preload="metadata"
        playsInline
      />
      <HUDLayer />
    </div>
  );
}
