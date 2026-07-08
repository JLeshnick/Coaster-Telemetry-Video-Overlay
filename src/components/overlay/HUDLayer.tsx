import { useRef, useEffect, useState, useMemo } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useProjectStore } from '@/stores/useProjectStore';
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
import { LabelCard } from './LabelCard';
import { RideTimer } from './RideTimer';
import { CompassRose } from './CompassRose';
import { GMeterCluster } from './GMeterCluster';
import { RideStatsCard } from './RideStatsCard';
import { cn, getAutoMax, getWidgetDefaultSizes } from '@/lib/utils';
import { useWidgetInteraction } from '@/hooks/useWidgetInteraction';

function formatTimestamp(
  baseDateStr: string | null,
  elapsedSeconds: number,
  format: string,
  type: 'static' | 'dynamic',
  timezone: 'local' | 'utc'
): string {
  if (!baseDateStr) return '—';
  try {
    let date = new Date(baseDateStr);
    if (isNaN(date.getTime())) {
      const iso = baseDateStr.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').replace(' ', 'T');
      date = new Date(iso);
      if (isNaN(date.getTime())) return baseDateStr;
    }

    if (type === 'dynamic') {
      date.setTime(date.getTime() + elapsedSeconds * 1000);
    }

    const isUTC = timezone === 'utc';
    const yr = isUTC ? date.getUTCFullYear() : date.getFullYear();
    const mo = isUTC ? date.getUTCMonth() + 1 : date.getMonth() + 1;
    const dy = isUTC ? date.getUTCDate() : date.getDate();
    const hr24 = isUTC ? date.getUTCHours() : date.getHours();
    const min = isUTC ? date.getUTCMinutes() : date.getMinutes();
    const sec = isUTC ? date.getUTCSeconds() : date.getSeconds();

    const hr12 = hr24 % 12 || 12;
    const ampm = hr24 >= 12 ? 'PM' : 'AM';

    let tzStr = '';
    if (isUTC) {
      tzStr = 'UTC';
    } else {
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date);
        tzStr = parts.find(p => p.type === 'timeZoneName')?.value || '';
      } catch (_) {
        const match = date.toString().match(/\(([^)]+)\)$/);
        tzStr = match ? match[1] : '';
      }
    }

    const pad = (n: number) => String(n).padStart(2, '0');

    let result = format;
    
    // Normalize users typing MM for minutes (e.g. HH:MM:SS -> HH:mm:ss)
    if (result.includes('HH:') || result.includes('hh:')) {
      result = result.replace(/(HH|hh):MM/g, '$1:mm');
    }

    result = result.replace('YYYY', String(yr));
    result = result.replace('YY', String(yr).slice(-2));
    result = result.replace('MM', pad(mo));
    result = result.replace('DD', pad(dy));
    result = result.replace('HH', pad(hr24));
    result = result.replace('hh', pad(hr12));
    result = result.replace('mm', pad(min));
    result = result.replace('ss', pad(sec));
    result = result.replace('a', ampm);
    result = result.replace('Z', tzStr);

    return result;
  } catch {
    return baseDateStr;
  }
}

function getMetricValue(frame: TelemetryFrame | null, metric: MetricKey): number | null {
  if (!frame) return null;
  return (frame[metric as keyof TelemetryFrame] as number | null) ?? null;
}

const HUD_FPS = 60;
const ANCHOR_KEYS = Object.keys(ANCHOR_POSITIONS) as WidgetAnchor[];

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

const resizeHandles = [
  { name: 'tl', dirX: -1, dirY: -1, className: '-top-1.5 -left-1.5 cursor-nwse-resize' },
  { name: 'tc', dirX: 0,  dirY: -1, className: '-top-1.5 left-[50%] -translate-x-[50%] cursor-ns-resize' },
  { name: 'tr', dirX: 1,  dirY: -1, className: '-top-1.5 -right-1.5 cursor-nesw-resize' },
  { name: 'ml', dirX: -1, dirY: 0,  className: 'top-[50%] -left-1.5 -translate-y-[50%] cursor-ew-resize' },
  { name: 'mr', dirX: 1,  dirY: 0,  className: 'top-[50%] -right-1.5 -translate-y-[50%] cursor-ew-resize' },
  { name: 'bl', dirX: -1, dirY: 1,  className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
  { name: 'bc', dirX: 0,  dirY: 1,  className: '-bottom-1.5 left-[50%] -translate-x-[50%] cursor-ns-resize' },
  { name: 'br', dirX: 1,  dirY: 1,  className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' }
];

export function HUDLayer({ videoRef }: Props) {
  const { widgets, valueAnimation, layoutMode, canvasWidth, canvasHeight } = useHUDStore();
  const { getFrame, getInterpolatedFrame, timeline } = useTelemetryStore();
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const [tick, setTick] = useState(0);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1.0);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setPreviewScale(entry.contentRect.width / canvasWidth);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [canvasWidth]);

  useEffect(() => {
    if (!isPlaying) {
       // Force one re-render when paused to catch seek events if necessary,
       // or we can rely on something else. Actually seeking also updates currentTime in store.
       return;
    }
    const loop = (ts: number) => {
      if (ts - lastTickRef.current >= 1000 / HUD_FPS) {
        lastTickRef.current = ts;
        setTick((t) => t + 1);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying]);

  const storeCurrentTime = usePlaybackStore((s) => s.currentTime);
  const video = videoRef.current;
  const activeTime = isPlaying && video ? video.currentTime : storeCurrentTime;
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

  const {
    dragTarget, setDragTarget, resizeTarget, setResizeTarget, dragContextRef,
    handlePointerMove, handlePointerUp, snappedGuides
  } = useWidgetInteraction(containerRef);

  const renderWidget = (w: typeof widgets[0]) => {
    const def = METRICS[w.metric];
    if (!def) return null;
    const value = getMetricValue(frame, w.metric);
    const autoMax = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def?.defaultMax || 1) : w.maxValue;
    const precision = w.precision ?? 1;

    let child = null;
    let customScale = 1;

    const defaultDims = getWidgetDefaultSizes(w.type, w.size);
    const baseW = w.width ?? defaultDims.width;
    const baseH = w.height ?? defaultDims.height;
    const wW = baseW * previewScale;
    const wH = baseH * previewScale;

    if (w.type === 'track-map') {
      child = <TrackOverlay width={wW} height={wH} />;
    } else if (w.type === 'plot') {
      child = (
        <div style={{ width: wW, height: wH }}>
          <PlotOverlay canvasW={wW} canvasH={wH} metricsToDraw={w.plotMetrics} />
        </div>
      );
    } else {
      if (w.type === 'gauge') {
        child = <CircularGauge value={value} label={def?.label} unit={def?.unit} max={resolvedMax} color={w.color} size={w.size} valueAnimation={valueAnimation} precision={precision} />;
      } else if (w.type === 'readout') {
        child = <NumericReadout value={value} label={def?.label} unit={def?.unit} color={w.color} size={w.size} valueAnimation={valueAnimation} precision={precision} />;
      } else if (w.type === 'sparkline') {
        child = <MiniSparkline data={getSparklineData(w.metric)} color={w.color} label={def?.label} unit={def?.unit} currentValue={value} precision={precision} />;
      } else if (w.type === 'orientation') {
        child = <OrientationIndicator roll={frame?.roll ?? null} pitch={frame?.pitch ?? null} size={w.size} />;
      } else if (w.type === 'friction-circle') {
        child = <FrictionCircle latG={frame?.lateralG ?? null} lonG={frame?.longitudinalG ?? null} size={w.size} maxG={resolvedMax || 2.0} valueAnimation={valueAnimation} />;
      } else if (w.type === 'speed-bar') {
        child = <SpeedBar value={value} max={resolvedMax} label={def?.label} unit={def?.unit} color={w.color} valueAnimation={valueAnimation} precision={precision} />;
      } else if (w.type === 'label-card') {
        child = <LabelCard text={w.labelText ?? def?.label ?? 'Label'} subtext={w.labelSubtext} color={w.color} size={w.size} />;
      } else if (w.type === 'timestamp-card') {
        const projectStore = useProjectStore.getState();
        const baseDate = projectStore.videoMetadata?.recordDate || null;
        const formattedDate = formatTimestamp(
          baseDate,
          activeTime,
          w.timestampFormat ?? 'MM/DD/YYYY HH:MM:SS',
          w.timestampType ?? 'dynamic',
          w.timestampTimezone ?? 'local'
        );
        child = <LabelCard text={formattedDate} subtext={w.labelSubtext} color={w.color} size={w.size} />;
      } else if (w.type === 'timer') {
        child = <RideTimer color={w.color} size={w.size} direction={w.timerDirection ?? 'up'} />;
      } else if (w.type === 'compass-rose') {
        const headingVal = frame?.heading ?? value;
        child = <CompassRose heading={headingVal} size={w.size} color={w.color} precision={precision} />;
      } else if (w.type === 'g-meter-cluster') {
        child = <GMeterCluster latG={frame?.lateralG ?? null} lonG={frame?.longitudinalG ?? null} vertG={frame?.verticalG ?? null} maxG={resolvedMax || 5.0} size={w.size} valueAnimation={valueAnimation} />;
      } else if (w.type === 'ride-stats-card') {
        child = <RideStatsCard size={w.size} color={w.color} />;
      }
      
      if (w.width) {
        // customScale scales the default dims to match the requested 1920-relative width, 
        // AND then scales it down to the actual display preview size.
        customScale = (w.width / defaultDims.width) * previewScale;
      } else {
        // Fall back to previewScale so it starts aligned with the display container width.
        customScale = previewScale;
      }
    }

    if (!child) return null;

    if (layoutMode === 'freeform' || layoutMode === 'grid') {
      const leftPct = ((w.x ?? 0) / canvasWidth) * 100;
      const topPct = ((w.y ?? 0) / canvasHeight) * 100;
      return (
        <div 
          key={w.id} 
          className="absolute group flex items-center justify-center" 
          style={{ 
            left: `${leftPct}%`, 
            top: `${topPct}%`, 
            width: wW,
            height: wH,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'auto' 
          }}
        >
          <div 
            className="cursor-move flex items-center justify-center" 
            style={{ 
              width: defaultDims.width,
              height: defaultDims.height,
              transform: `scale(${customScale})`, 
              transformOrigin: 'center' 
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = containerRef.current!.getBoundingClientRect();
              const mouseX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
              const mouseY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
              dragContextRef.current = {
                 offsetX: (w.x ?? 0) - mouseX,
                 offsetY: (w.y ?? 0) - mouseY,
                 startW: baseW,
                 startH: baseH,
                 aspect: 1,
                 dirX: 0,
                 dirY: 0
              };
              setDragTarget(w.id);
            }}
            onPointerUp={(e) => {
              e.currentTarget.releasePointerCapture(e.pointerId);
              setDragTarget(null);
            }}
          >
            {child}
          </div>
          {/* Resize handles */}
          {resizeHandles.map((h) => (
            <div 
              key={h.name}
              className={cn(
                "absolute w-3 h-3 bg-white border border-[var(--t-primary)] rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-50",
                h.className
              )}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = containerRef.current!.getBoundingClientRect();
                const mouseX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
                const mouseY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
                const widgetX = w.x ?? 0;
                const widgetY = w.y ?? 0;
                
                dragContextRef.current = {
                   offsetX: (baseW / 2) - h.dirX * (mouseX - widgetX),
                   offsetY: (baseH / 2) - h.dirY * (mouseY - widgetY),
                   startW: baseW,
                   startH: baseH,
                   aspect: baseH / baseW,
                   dirX: h.dirX,
                   dirY: h.dirY
                };
                setResizeTarget(w.id);
              }}
              onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture(e.pointerId);
                setResizeTarget(null);
              }}
            />
          ))}
        </div>
      );
    }

    return <div key={w.id} className="pointer-events-auto">{child}</div>;
  };

  return (
    <div 
      ref={containerRef}
      className="absolute inset-0 z-20 pointer-events-none overflow-hidden"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {layoutMode === 'grid' && (dragTarget || resizeTarget) && (
        <div className="absolute inset-0 pointer-events-none transition-opacity duration-300" style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }} />
      )}
      
      {/* Snapping Guidelines Overlay */}
      {layoutMode === 'freeform' && dragTarget && snappedGuides && (
        <div className="absolute inset-0 pointer-events-none z-50">
          {snappedGuides.x !== null && (
            <div 
              className="absolute top-0 bottom-0 border-l border-dashed border-[var(--t-primary)]/80 shadow-[0_0_4px_rgba(34,211,238,0.4)]"
              style={{ left: `${(snappedGuides.x / canvasWidth) * 100}%` }}
            />
          )}
          {snappedGuides.y !== null && (
            <div 
              className="absolute left-0 right-0 border-t border-dashed border-[var(--t-primary)]/80 shadow-[0_0_4px_rgba(34,211,238,0.4)]"
              style={{ top: `${(snappedGuides.y / canvasHeight) * 100}%` }}
            />
          )}
        </div>
      )}

      {layoutMode === 'docked' ? (
        ANCHOR_KEYS.map((anchor) => {
          const anchorWidgets = byAnchor.get(anchor) || [];

          if (anchorWidgets.length === 0) return null;

          return (
            <div
              key={anchor}
              className={cn('absolute inset-0 flex p-3 gap-2 pointer-events-none', ANCHOR_POSITIONS[anchor])}
            >
              {anchorWidgets.map(renderWidget)}
            </div>
          );
        })
      ) : (
        <div className="absolute inset-0">
          {widgets.filter(w => w.visible).map(renderWidget)}
        </div>
      )}
    </div>
  );
}
