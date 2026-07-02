import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { formatTime } from '@/lib/utils';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function PlaybackControls({ videoRef }: Props) {
  const { currentTime, duration, isPlaying, playbackRate,
    setCurrentTime, setPlaying, setPlaybackRate, setIsScrubbing } = usePlaybackStore();

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); setPlaying(true); }
    else { v.pause(); setPlaying(false); }
  };

  const seek = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(duration, currentTime + delta));
  };

  const seekFrame = (direction: 'prev' | 'next') => {
    const v = videoRef.current;
    if (!v) return;
    
    // Pause if currently playing
    if (isPlaying) {
      v.pause();
      setPlaying(false);
    }
    
    // 30fps is the standard frame duration (1 / 30 = ~0.0333s)
    const frameTime = 1 / 30;
    const delta = direction === 'next' ? frameTime : -frameTime;
    const newTime = Math.max(0, Math.min(duration, v.currentTime + delta));
    v.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const onScrubStart = () => {
    setIsScrubbing(true);
    videoRef.current?.pause();
  };

  const onScrubChange = (value: number[]) => {
    // Update store immediately so the slider position stays in sync visually;
    // the video's timeupdate event is async and would lag without this.
    setCurrentTime(value[0]);
    const v = videoRef.current;
    if (v) v.currentTime = value[0];
  };

  const onScrubEnd = (value: number[]) => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = value[0];
      if (isPlaying) v.play();
    }
    setCurrentTime(value[0]);
    setIsScrubbing(false);
  };

  const changeRate = (val: string) => {
    const v = videoRef.current;
    const r = parseFloat(val);
    setPlaybackRate(r);
    if (v) v.playbackRate = r;
  };

  return (
    <div className="flex flex-col gap-2 px-3 py-2 bg-black/50 border-t border-white/10">
      {/* Scrubber */}
      <Slider
        min={0}
        max={duration || 1}
        step={0.05}
        value={[currentTime]}
        onValueChange={onScrubChange}
        onPointerDown={onScrubStart}
        onValueCommit={onScrubEnd}
        className="w-full"
      />

      {/* Controls row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seek(-5)} title="Back 5s">
            <SkipBack className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seekFrame('prev')} title="Previous Frame">
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-9 h-9 text-white" onClick={toggle}>
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seekFrame('next')} title="Next Frame">
            <ChevronRight className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seek(5)} title="Forward 5s">
            <SkipForward className="w-4 h-4" />
          </Button>
        </div>

        <span className="text-xs text-white/60 font-mono tabular-nums">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>

        <Select value={String(playbackRate)} onValueChange={changeRate}>
          <SelectTrigger className="w-20 h-7 text-xs border-white/20 bg-white/5 text-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
              <SelectItem key={r} value={String(r)}>{r}x</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
