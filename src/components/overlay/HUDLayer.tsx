import { useRef, useEffect, useState, useMemo } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { METRICS, SPARKLINE_WINDOW_S, TIMELINE_HZ, ANCHOR_POSITIONS } from '@/lib/constants';
import type { MetricKey, TelemetryFrame } from '@/lib/types';
import { CircularGauge } from './CircularGauge';
import { NumericReadout } from './NumericReadout';
import { OrientationIndicator } from './OrientationIndicator';
import { MiniSparkline } from './MiniSparkline';
import { FrictionCircle } from './FrictionCircle';
import { SpeedBar } from './SpeedBar';
import { cn } from '@/lib/utils';

function getMetricValue(frame: TelemetryFrame | null, metric: MetricKey): number | null {
  if (!frame) return null;
  return (frame[metric as keyof TelemetryFrame] as number | null) ?? null;
}

// Throttled HUD — re-renders at ~30fps using a tick counter
const HUD_FPS = 30;

export function HUDLayer() {
  const widgets = useHUDStore((s) => s.widgets);
  const { getFrame, timeline } = useTelemetryStore();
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

  const telemetryTime = usePlaybackStore.getState().getTelemetryTime();
  const frame = getFrame(telemetryTime);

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

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {Array.from(byAnchor.entries()).map(([anchor, anchorWidgets]) => (
        <div
          key={anchor}
          className={cn('absolute inset-0 flex p-3 gap-2', ANCHOR_POSITIONS[anchor as keyof typeof ANCHOR_POSITIONS])}
        >
          {anchorWidgets.map((w) => {
            const def = METRICS[w.metric];
            const value = getMetricValue(frame, w.metric);

            if (w.type === 'gauge') {
              return (
                <CircularGauge
                  key={w.id}
                  value={value}
                  label={def.label}
                  unit={def.unit}
                  max={w.maxValue}
                  color={w.color}
                  size={w.size}
                />
              );
            }

            if (w.type === 'readout') {
              return (
                <NumericReadout
                  key={w.id}
                  value={value}
                  label={def.label}
                  unit={def.unit}
                  color={w.color}
                  size={w.size}
                />
              );
            }

            if (w.type === 'sparkline') {
              return (
                <MiniSparkline
                  key={w.id}
                  data={getSparklineData(w.metric)}
                  color={w.color}
                  label={def.label}
                  unit={def.unit}
                  currentValue={value}
                />
              );
            }

            if (w.type === 'orientation') {
              return (
                <OrientationIndicator
                  key={w.id}
                  roll={frame?.roll ?? null}
                  pitch={frame?.pitch ?? null}
                  size={w.size}
                />
              );
            }

            if (w.type === 'friction-circle') {
              return (
                <FrictionCircle
                  key={w.id}
                  latG={frame?.lateralG ?? null}
                  lonG={frame?.longitudinalG ?? null}
                  size={w.size}
                  maxG={w.maxValue || 2.0}
                />
              );
            }

            if (w.type === 'speed-bar') {
              return (
                <SpeedBar
                  key={w.id}
                  value={value}
                  max={w.maxValue}
                  label={def.label}
                  unit={def.unit}
                  color={w.color}
                />
              );
            }

            return null;
          })}
        </div>
      ))}
    </div>
  );
}
