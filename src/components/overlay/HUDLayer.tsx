import { useRef, useEffect, useState, useMemo } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { METRICS, SPARKLINE_WINDOW_S, TIMELINE_HZ, ANCHOR_POSITIONS } from '@/lib/constants';
import type { MetricKey, TelemetryFrame, WidgetAnchor } from '@/lib/types';
import { CircularGauge } from './CircularGauge';
import { NumericReadout } from './NumericReadout';
import { OrientationIndicator } from './OrientationIndicator';
import { MiniSparkline } from './MiniSparkline';
import { FrictionCircle } from './FrictionCircle';
import { SpeedBar } from './SpeedBar';
import { TrackOverlay } from './TrackOverlay';
import { PlotOverlay } from './PlotOverlay';
import { cn, getAutoMax } from '@/lib/utils';

function getMetricValue(frame: TelemetryFrame | null, metric: MetricKey): number | null {
  if (!frame) return null;
  return (frame[metric as keyof TelemetryFrame] as number | null) ?? null;
}

// Throttled HUD — re-renders at ~60fps using a tick counter
const HUD_FPS = 60;
const ANCHOR_KEYS = Object.keys(ANCHOR_POSITIONS) as WidgetAnchor[];

export function HUDLayer() {
  const { widgets, valueAnimation, showTrackOverlay, trackOverlayAnchor, layoutMode, canvasWidth, canvasHeight, showPlotOverlay } = useHUDStore();
  const { getFrame, getInterpolatedFrame, timeline } = useTelemetryStore();
  const [tick, setTick] = useState(0);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    const loop = (ts: number) => {
      if (ts - lastTickRef.current >= 1000 / HUD_FPS) {
        lastTickRef.current = ts;
        setTick((t) => t + 1);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const video = document.querySelector('video');
  const activeTime = video ? video.currentTime : usePlaybackStore.getState().currentTime;
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const telemetryTime = Math.max(0, activeTime - syncOffset);
  const frame = getInterpolatedFrame(telemetryTime);

  const byAnchor = useMemo(() => {
    const map = new Map<string, typeof widgets>();
    for (const w of widgets) {
      if (!w.visible) continue;
      if (!map.has(w.anchor)) map.set(w.anchor, []);
      map.get(w.anchor)!.push(w);
    }
    return map;
  }, [widgets]);

  const getSparklineData = (metric: MetricKey): Array<number | null> => {
    if (!timeline.length || !frame) return [];
    const idx = Math.floor(frame.t * TIMELINE_HZ);
    const windowFrames = SPARKLINE_WINDOW_S * TIMELINE_HZ;
    const start = Math.max(0, idx - windowFrames);
    return timeline
      .slice(start, idx + 1)
      .map((f) => (f[metric as keyof TelemetryFrame] as number | null) ?? null);
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const [dragTarget, setDragTarget] = useState<string | null>(null);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragTarget && layoutMode === 'freeform' && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const xPct = (e.clientX - rect.left) / rect.width;
      const yPct = (e.clientY - rect.top) / rect.height;
      useHUDStore.getState().updateWidget(dragTarget, {
        x: Math.round(xPct * canvasWidth),
        y: Math.round(yPct * canvasHeight),
      });
    }
  };

  const handlePointerUp = () => setDragTarget(null);

  const renderWidget = (w: typeof widgets[0]) => {
    const def = METRICS[w.metric];
    const value = getMetricValue(frame, w.metric);
    const autoMax = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : w.maxValue;
    const precision = w.precision ?? 1;

    let child = null;

    if (w.type === 'gauge') {
      child = <CircularGauge value={value} label={def.label} unit={def.unit} max={resolvedMax} color={w.color} size={w.size} valueAnimation={valueAnimation} precision={precision} />;
    } else if (w.type === 'readout') {
      child = <NumericReadout value={value} label={def.label} unit={def.unit} color={w.color} size={w.size} valueAnimation={valueAnimation} precision={precision} />;
    } else if (w.type === 'sparkline') {
      child = <MiniSparkline data={getSparklineData(w.metric)} color={w.color} label={def.label} unit={def.unit} currentValue={value} precision={precision} />;
    } else if (w.type === 'orientation') {
      child = <OrientationIndicator roll={frame?.roll ?? null} pitch={frame?.pitch ?? null} size={w.size} />;
    } else if (w.type === 'friction-circle') {
      child = <FrictionCircle latG={frame?.lateralG ?? null} lonG={frame?.longitudinalG ?? null} size={w.size} maxG={resolvedMax || 2.0} valueAnimation={valueAnimation} />;
    } else if (w.type === 'speed-bar') {
      child = <SpeedBar value={value} max={resolvedMax} label={def.label} unit={def.unit} color={w.color} valueAnimation={valueAnimation} precision={precision} />;
    }

    if (!child) return null;

    if (layoutMode === 'freeform') {
      const leftPct = ((w.x ?? 0) / canvasWidth) * 100;
      const topPct = ((w.y ?? 0) / canvasHeight) * 100;
      return (
        <div 
          key={w.id} 
          className="absolute cursor-move" 
          style={{ left: `${leftPct}%`, top: `${topPct}%`, transform: 'translate(-50%, -50%)', pointerEvents: 'auto' }}
          onPointerDown={(e) => {
            e.preventDefault();
            setDragTarget(w.id);
          }}
        >
          {child}
        </div>
      );
    }
    return <div key={w.id} className="pointer-events-auto">{child}</div>;
  };

  return (
    <div 
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {layoutMode === 'docked' ? (
        ANCHOR_KEYS.map((anchor) => {
          const anchorWidgets = byAnchor.get(anchor) || [];
          const hasTrackOverlay = showTrackOverlay && trackOverlayAnchor === anchor;

          if (anchorWidgets.length === 0 && !hasTrackOverlay) return null;

          return (
            <div
              key={anchor}
              className={cn('absolute inset-0 flex p-3 gap-2 pointer-events-none', ANCHOR_POSITIONS[anchor])}
            >
              {anchorWidgets.map(renderWidget)}
              {hasTrackOverlay && (
                <div className="pointer-events-auto">
                  <TrackOverlay />
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div className="absolute inset-0">
          {widgets.filter(w => w.visible).map(renderWidget)}
          {showTrackOverlay && (
            <div className="absolute right-4 bottom-4 pointer-events-auto">
              <TrackOverlay />
            </div>
          )}
        </div>
      )}
      
      {showPlotOverlay && (
        <div className="absolute bottom-4 left-4 right-4 h-[140px] pointer-events-none">
           {/* We will render the Plot Overlay Here */}
           <PlotOverlay canvasW={layoutMode === 'freeform' ? canvasWidth : 1920} />
        </div>
      )}
    </div>
  );
}
