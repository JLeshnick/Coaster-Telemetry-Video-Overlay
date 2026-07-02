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

const HUD_FPS = 60;
const ANCHOR_KEYS = Object.keys(ANCHOR_POSITIONS) as WidgetAnchor[];

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function HUDLayer({ videoRef }: Props) {
  const { widgets, valueAnimation, layoutMode, canvasWidth, canvasHeight } = useHUDStore();
  const { getFrame, getInterpolatedFrame, timeline } = useTelemetryStore();
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const [tick, setTick] = useState(0);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);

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

  const containerRef = useRef<HTMLDivElement>(null);
  const dragContextRef = useRef({ offsetX: 0, offsetY: 0, startW: 100, startH: 100, aspect: 1 });
  const [dragTarget, setDragTarget] = useState<string | null>(null);
  const [resizeTarget, setResizeTarget] = useState<string | null>(null);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (layoutMode === 'docked' || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    
    if (dragTarget) {
      let x = (xPct * canvasWidth) + dragContextRef.current.offsetX;
      let y = (yPct * canvasHeight) + dragContextRef.current.offsetY;
      if (layoutMode === 'grid') {
        x = Math.round(x / 40) * 40;
        y = Math.round(y / 40) * 40;
      }
      useHUDStore.getState().updateWidget(dragTarget, {
        x: Math.round(x),
        y: Math.round(y),
      });
    } else if (resizeTarget) {
      const wStore = useHUDStore.getState();
      const targetW = wStore.widgets.find(w => w.id === resizeTarget);
      if (targetW) {
         const mouseX = xPct * canvasWidth;
         const mouseY = yPct * canvasHeight;
         const widgetX = targetW.x ?? 0;
         const widgetY = targetW.y ?? 0;
         
         let newW = (mouseX - widgetX + dragContextRef.current.offsetX) * 2;
         let newH = (mouseY - widgetY + dragContextRef.current.offsetY) * 2;
         
         if (targetW.lockAspectRatio ?? true) {
            newH = newW * dragContextRef.current.aspect;
         }
         
         newW = Math.max(50, newW);
         newH = Math.max(50, newH);
         
         wStore.updateWidget(resizeTarget, {
            width: Math.round(newW),
            height: Math.round(newH)
         });
      }
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
    setResizeTarget(null);
  };

  const renderWidget = (w: typeof widgets[0]) => {
    const def = METRICS[w.metric];
    if (!def) return null;
    const value = getMetricValue(frame, w.metric);
    const autoMax = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def?.defaultMax || 1) : w.maxValue;
    const precision = w.precision ?? 1;

    let child = null;
    let customScale = 1;

    if (w.type === 'track-map') {
      const mapW = w.width ?? (w.size === 'sm' ? 112 : w.size === 'lg' ? 240 : 160);
      const mapH = w.height ?? (w.size === 'sm' ? 112 : w.size === 'lg' ? 240 : 160);
      child = <TrackOverlay width={mapW} height={mapH} />;
    } else if (w.type === 'plot') {
      const plotW = w.width ?? (w.size === 'sm' ? 600 : w.size === 'lg' ? 1400 : 900);
      const plotH = w.height ?? (w.size === 'sm' ? 100 : w.size === 'lg' ? 200 : 140);
      child = (
        <div style={{ width: plotW, height: plotH }}>
          <PlotOverlay canvasW={plotW} canvasH={plotH} metricsToDraw={w.plotMetrics} />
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
      }
      
      if (w.width) {
        const baseW = w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100;
        customScale = w.width / baseW;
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
            width: w.width ?? 100,
            height: w.height ?? 100,
            transform: 'translate(-50%, -50%)', 
            pointerEvents: 'auto' 
          }}
        >
          <div 
            className="cursor-move" 
            style={{ transform: `scale(${customScale})`, transformOrigin: 'center' }}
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
                 startW: w.width ?? 100,
                 startH: w.height ?? 100,
                 aspect: 1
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
          {/* Resize handle */}
          <div 
            className="absolute -bottom-3 -right-3 w-5 h-5 bg-purple-500/80 border border-white rounded-full cursor-nwse-resize opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-50"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = containerRef.current!.getBoundingClientRect();
              const mouseX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
              const mouseY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
              const widgetX = w.x ?? 0;
              const widgetY = w.y ?? 0;
              const startW = w.width ?? 100;
              const startH = w.height ?? 100;
              // To make resize not jump, calculate the offset from where they clicked relative to the natural edge
              const currentEdgeX = widgetX + startW / 2;
              const currentEdgeY = widgetY + startH / 2;
              dragContextRef.current = {
                 offsetX: currentEdgeX - mouseX,
                 offsetY: currentEdgeY - mouseY,
                 startW,
                 startH,
                 aspect: startH / startW
              };
              setResizeTarget(w.id);
            }}
            onPointerUp={(e) => {
              e.currentTarget.releasePointerCapture(e.pointerId);
              setResizeTarget(null);
            }}
          >
            <div className="w-1.5 h-1.5 bg-white rounded-full pointer-events-none" />
          </div>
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
      {layoutMode === 'grid' && (dragTarget || resizeTarget) && (
        <div className="absolute inset-0 pointer-events-none transition-opacity duration-300" style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }} />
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
