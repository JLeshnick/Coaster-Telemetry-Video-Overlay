import { useMemo } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  width?: number;
  height?: number;
}

export function TrackOverlay({ width = 140, height = 140 }: Props) {
  const { trackPoints } = useTelemetryStore();
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const syncOffset = usePlaybackStore((s) => s.syncOffset);

  const telemetryTime = Math.max(0, currentTime - syncOffset);

  // Compute bounding box and path
  const memoizedTrack = useMemo(() => {
    if (!trackPoints.length) return null;

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    for (const p of trackPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const rangeX = maxX - minX;
    const rangeY = maxY - minY;
    const maxRange = Math.max(rangeX, rangeY) || 1;

    // We want to fit inside the SVG size (e.g. 100) with padding
    const padding = 8;
    const usable = 100 - padding * 2;
    const scale = usable / maxRange;

    const offsetX = padding + (usable - rangeX * scale) / 2;
    const offsetY = padding + (usable - rangeY * scale) / 2;

    // Create SVG path data
    // In SVG, positive Y is down, so we invert Y (usable - yScaled)
    let pathData = '';
    const points: Array<{ cx: number; cy: number; t: number }> = [];

    for (let i = 0; i < trackPoints.length; i++) {
      const p = trackPoints[i];
      const cx = offsetX + (p.x - minX) * scale;
      const cy = offsetY + usable - (p.y - minY) * scale;
      points.push({ cx, cy, t: p.t });
      
      if (i === 0) {
        pathData += `M ${cx.toFixed(1)} ${cy.toFixed(1)}`;
      } else {
        pathData += ` L ${cx.toFixed(1)} ${cy.toFixed(1)}`;
      }
    }

    return { pathData, points };
  }, [trackPoints]);

  if (!memoizedTrack) return null;

  // Find closest point to current playback time
  let closest = 0;
  let minDiff = Infinity;
  for (let i = 0; i < memoizedTrack.points.length; i++) {
    const diff = Math.abs(memoizedTrack.points[i].t - telemetryTime);
    if (diff < minDiff) {
      minDiff = diff;
      closest = i;
    }
  }

  const activePoint = memoizedTrack.points[closest];

  return (
    <div 
      className="glass rounded-2xl p-2 flex flex-col items-center justify-center select-none border border-white/10 shadow-lg relative"
      style={{ width, height }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        {/* Track path */}
        <path
          d={memoizedTrack.pathData}
          fill="none"
          stroke="rgba(255, 255, 255, 0.25)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Glowing marker dot */}
        {activePoint && (
          <>
            <circle
              cx={activePoint.cx}
              cy={activePoint.cy}
              r="7"
              fill="rgba(239, 68, 68, 0.4)"
              className="animate-ping"
              style={{ transformOrigin: `${activePoint.cx}px ${activePoint.cy}px` }}
            />
            <circle
              cx={activePoint.cx}
              cy={activePoint.cy}
              r="4"
              fill="#ef4444"
              className="drop-shadow-[0_0_4px_#ef4444]"
            />
          </>
        )}
      </svg>
      <span className="absolute bottom-1 right-2.5 text-[0.55rem] text-white/40 font-mono uppercase tracking-wider">
        MAP
      </span>
    </div>
  );
}
