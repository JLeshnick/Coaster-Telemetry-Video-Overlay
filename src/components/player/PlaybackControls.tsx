import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { formatTime, cn } from '@/lib/utils';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function PlaybackControls({ videoRef }: Props) {
  const { 
    currentTime, duration, isPlaying, playbackRate,
    trimStart, trimEnd, isTrimming,
    setCurrentTime, setPlaying, setPlaybackRate, setIsScrubbing, setTrim, setIsTrimming
  } = usePlaybackStore();

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); setPlaying(true); }
    else { v.pause(); setPlaying(false); }
  };

  const seek = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const limitEnd = trimEnd || duration;
    v.currentTime = Math.max(trimStart, Math.min(limitEnd, currentTime + delta));
  };

  const seekFrame = (direction: 'prev' | 'next') => {
    const v = videoRef.current;
    if (!v) return;
    
    // Pause if currently playing
    if (isPlaying) {
      v.pause();
      setPlaying(false);
    }
    
    const limitEnd = trimEnd || duration;
    // 30fps is the standard frame duration (1 / 30 = ~0.0333s)
    const frameTime = 1 / 30;
    const delta = direction === 'next' ? frameTime : -frameTime;
    const newTime = Math.max(trimStart, Math.min(limitEnd, v.currentTime + delta));
    v.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const onScrubStart = () => {
    setIsScrubbing(true);
    videoRef.current?.pause();
  };

  const onScrubChange = (value: number[]) => {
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

  const onTrimChange = (values: number[]) => {
    const [newStart, newEnd] = values;
    const v = videoRef.current;
    if (!v) return;

    if (newStart !== trimStart) {
      setTrim(newStart, newEnd);
      v.currentTime = newStart;
      setCurrentTime(newStart);
    } else if (newEnd !== (trimEnd || duration)) {
      setTrim(newStart, newEnd);
      v.currentTime = newEnd;
      setCurrentTime(newEnd);
    }
  };

  const onTrimEnd = (values: number[]) => {
    const [newStart, newEnd] = values;
    setTrim(newStart, newEnd);
    setIsScrubbing(false);
  };

  const toggleTrimMode = () => {
    const nextVal = !isTrimming;
    setIsTrimming(nextVal);
    if (!nextVal) {
      const v = videoRef.current;
      if (v) {
        const limitEnd = trimEnd || duration;
        if (v.currentTime < trimStart || v.currentTime > limitEnd) {
          v.currentTime = trimStart;
          setCurrentTime(trimStart);
        }
      }
    }
  };

  const changeRate = (val: string) => {
    const v = videoRef.current;
    const r = parseFloat(val);
    setPlaybackRate(r);
    if (v) v.playbackRate = r;
  };

  const currentTrimEnd = trimEnd || duration;

  return (
    <div className="flex flex-col gap-2 px-3 py-2 bg-black/50 border-t border-white/10">
      {isTrimming ? (
        <div className="flex flex-col gap-1.5 pb-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-amber-400 font-medium flex items-center gap-1">
              <Scissors className="w-3 h-3" /> Trimming Video Start & End
            </span>
            <span className="text-white/60 font-mono">
              {formatTime(trimStart)} - {formatTime(currentTrimEnd)} ({(currentTrimEnd - trimStart).toFixed(1)}s selected)
            </span>
          </div>
          <Slider
            min={0}
            max={duration || 1}
            step={0.05}
            value={[trimStart, currentTrimEnd]}
            onValueChange={onTrimChange}
            onPointerDown={onScrubStart}
            onValueCommit={onTrimEnd}
            className="w-full"
            style={{
              '--t-slider-thumb': '#fbbf24',
              '--t-slider-track': '#fbbf24',
            } as React.CSSProperties}
          />
        </div>
      ) : (
        <Slider
          min={trimStart}
          max={currentTrimEnd || 1}
          step={0.05}
          value={[Math.max(trimStart, Math.min(currentTime, currentTrimEnd))]}
          onValueChange={onScrubChange}
          onPointerDown={onScrubStart}
          onValueCommit={onScrubEnd}
          className="w-full"
        />
      )}

      {/* Controls row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seek(-5)} aria-label="Seek back 5 seconds" title="Back 5s">
            <SkipBack className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seekFrame('prev')} aria-label="Previous frame" title="Previous Frame">
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-9 h-9 text-white" onClick={toggle} aria-label={isPlaying ? "Pause video" : "Play video"}>
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seekFrame('next')} aria-label="Next frame" title="Next Frame">
            <ChevronRight className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 text-white/70" onClick={() => seek(5)} aria-label="Seek forward 5 seconds" title="Forward 5s">
            <SkipForward className="w-4 h-4" />
          </Button>
        </div>

        <span className="text-xs text-white/60 font-mono tabular-nums">
          {formatTime(isTrimming ? currentTime : Math.max(0, currentTime - trimStart))} / {formatTime(isTrimming ? duration : Math.max(0, currentTrimEnd - trimStart))}
        </span>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "w-8 h-8 rounded-lg transition-all",
              isTrimming 
                ? "bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 hover:text-amber-300 font-semibold border border-amber-500/30" 
                : "text-white/70 hover:text-white hover:bg-white/5"
            )}
            onClick={toggleTrimMode}
            aria-label="Toggle trim mode"
            title="Toggle Trim Mode"
          >
            <Scissors className="w-4 h-4" />
          </Button>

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
    </div>
  );
}
