import { useMemo } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  width?: number;
  height?: number;
}

function pointsToSmoothSvgPath(pts: Array<{ cx: number; cy: number }>): string {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0].cx.toFixed(1)} ${pts[0].cy.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].cx.toFixed(1)} ${pts[0].cy.toFixed(1)} L ${pts[1].cx.toFixed(1)} ${pts[1].cy.toFixed(1)}`;
  }

  let d = `M ${pts[0].cx.toFixed(1)} ${pts[0].cy.toFixed(1)}`;

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[0];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i < pts.length - 2 ? pts[i + 2] : p2;

    // Catmull-Rom to Cubic Bezier conversion
    const cp1x = p1.cx + (p2.cx - p0.cx) / 6;
    const cp1y = p1.cy + (p2.cy - p0.cy) / 6;
    const cp2x = p2.cx - (p3.cx - p1.cx) / 6;
    const cp2y = p2.cy - (p3.cy - p1.cy) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.cx.toFixed(1)} ${p2.cy.toFixed(1)}`;
  }

  return d;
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

    // Fit inside SVG with padding
    const padding = 8;
    const usable = 100 - padding * 2;
    const scale = usable / maxRange;

    const offsetX = padding + (usable - rangeX * scale) / 2;
    const offsetY = padding + (usable - rangeY * scale) / 2;

    const points: Array<{ cx: number; cy: number; t: number }> = [];

    for (let i = 0; i < trackPoints.length; i++) {
      const p = trackPoints[i];
      const cx = offsetX + (p.x - minX) * scale;
      const cy = offsetY + usable - (p.y - minY) * scale;
      points.push({ cx, cy, t: p.t });
    }

    const pathData = pointsToSmoothSvgPath(points);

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
