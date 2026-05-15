import { useEffect } from 'react';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { HUDLayer } from '@/components/overlay/HUDLayer';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function VideoPlayer({ videoRef }: Props) {
  const videoUrl = useProjectStore((s) => s.videoUrl);
  const { setCurrentTime, setDuration, setPlaying, setVideoAspectRatio } = usePlaybackStore();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => setCurrentTime(video.currentTime);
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
    <div className="flex justify-center">
      {/* inline-block shrinks to exactly the video's rendered size — no black bars */}
      <div className="relative inline-block bg-black rounded-xl overflow-hidden">
        <video
          ref={videoRef}
          src={videoUrl}
          className="block max-w-full"
          style={{ maxHeight: '62vh' }}
          preload="metadata"
          playsInline
        />
        <HUDLayer />
      </div>
    </div>
  );
}
