import { motion } from 'motion/react';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  color: string;
  size?: 'sm' | 'md' | 'lg';
  direction?: 'up' | 'down';
}

const SIZES = {
  sm: { time: '1.1rem', label: '0.55rem' },
  md: { time: '1.55rem', label: '0.65rem' },
  lg: { time: '2.1rem', label: '0.75rem' },
};

function formatTimer(seconds: number): string {
  const absS = Math.max(0, seconds);
  const m = Math.floor(absS / 60);
  const s = Math.floor(absS % 60);
  const tenths = Math.floor((absS % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function RideTimer({ color, size = 'md', direction = 'up' }: Props) {
  const sz = SIZES[size];
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const duration = usePlaybackStore((s) => s.duration);

  // telemetry-relative time
  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const displayTime = direction === 'up'
    ? telemetryTime
    : Math.max(0, duration - telemetryTime);

  const formatted = formatTimer(displayTime);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl flex flex-col items-center justify-center gap-0.5 shadow-lg border border-white/10 px-4 py-2"
      style={{ boxShadow: `0 4px 20px ${color}25`, borderColor: `${color}30` }}
    >
      <span
        className="font-bold font-mono leading-none tracking-widest"
        style={{ fontSize: sz.time, color, textShadow: `0 0 10px ${color}60` }}
      >
        {formatted}
      </span>
      <span
        className="text-white/45 font-semibold uppercase tracking-widest"
        style={{ fontSize: sz.label }}
      >
        {direction === 'up' ? 'ELAPSED' : 'REMAINING'}
      </span>
    </motion.div>
  );
}
