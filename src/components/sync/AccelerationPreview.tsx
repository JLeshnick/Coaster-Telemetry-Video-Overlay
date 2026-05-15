import { useMemo } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

const HEIGHT = 60;
const WIDTH = 400;

export function AccelerationPreview() {
  const chartData = useTelemetryStore((s) => s.chartData);
  const { currentTime, syncOffset } = usePlaybackStore();

  const path = useMemo(() => {
    if (!chartData.length) return '';
    const duration = chartData[chartData.length - 1]?.t ?? 1;
    const maxG = Math.max(...chartData.map((p) => p.gForce ?? 0), 1);

    return chartData.map((p, i) => {
      const x = (p.t / duration) * WIDTH;
      const y = HEIGHT - ((p.gForce ?? 0) / maxG) * HEIGHT * 0.9;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }, [chartData]);

  const duration = chartData[chartData.length - 1]?.t ?? 1;
  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const playheadX = (telemetryTime / duration) * WIDTH;

  if (!chartData.length) {
    return (
      <div className="h-16 flex items-center justify-center text-white/30 text-sm">
        No telemetry data
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <p className="text-xs text-white/40">G-Force Preview (drag slider to align peaks)</p>
      <div className="relative overflow-hidden rounded bg-white/5">
        <svg width="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          {/* Baseline at 1G */}
          <line x1="0" y1={HEIGHT * 0.1} x2={WIDTH} y2={HEIGHT * 0.1} stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
          {/* G-Force waveform */}
          <path d={path} fill="none" stroke="var(--t-primary)" strokeWidth="1.5" />
          {/* Playhead */}
          <line x1={playheadX} y1="0" x2={playheadX} y2={HEIGHT} stroke="var(--t-playhead)" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}
