import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  ComposedChart, Line, XAxis, YAxis, ReferenceDot, ResponsiveContainer,
  CartesianGrid, Tooltip,
} from 'recharts';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore, METRIC_DISPLAY_ORDER } from '@/stores/useUIStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { MetricSelector } from './MetricSelector';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';


const YAXIS_MAP: Partial<Record<MetricKey, string>> = {
  speed: 'speed',
  gForce: 'gforce',
  lateralG: 'gforce',
  longitudinalG: 'gforce',
  verticalG: 'gforce',
  altitude: 'alt',
  heartRate: 'hr',
  leanAngle: 'deg',
  roll: 'deg',
  pitch: 'deg',
  yaw: 'deg',
  heading: 'deg',
  dbfs: 'dbfs',
  angularVelocity: 'degps',
};

const YAXIS_WIDTH = 35;

const getMetricUnit = (metric: MetricKey, system: 'imperial' | 'metric') => {
  if (metric === 'speed') return system === 'metric' ? 'KMH' : 'MPH';
  if (metric === 'altitude') return system === 'metric' ? 'M' : 'FT';
  const def = METRICS[metric];
  if (!def) return '';
  if (def.unit === '°') return 'DEG';
  if (def.unit === 'G') return 'Gs';
  return def.unit;
};

// Custom tooltip that flips left when near the right edge
function CustomTooltip({ active, payload, label, coordinate, viewBox }: any) {
  if (!active || !payload?.length) return null;

  const flip = coordinate && viewBox && coordinate.x > (viewBox.width ?? 0) * 0.65;
  const system = useUIStore.getState().unitSystem;

  return (
    <div
      style={{
        transform: flip ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
        background: 'rgba(10,10,15,0.95)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 8,
        padding: '6px 10px',
        fontSize: 11,
        pointerEvents: 'none',
        minWidth: 120,
        maxWidth: 180,
      }}
    >
      <p style={{ color: 'rgba(255,255,255,0.5)', marginBottom: 4 }}>
        t = {Number(label).toFixed(2)}s
      </p>
      {payload.map((p: any) => {
        const metricKey = p.dataKey as MetricKey;
        const def = METRICS[metricKey];
        const unit = getMetricUnit(metricKey, system);
        return (
          <p key={p.dataKey} style={{ color: p.color, margin: '2px 0' }}>
            {def?.label ?? p.dataKey}: {Number(p.value).toFixed(2)} {unit}
          </p>
        );
      })}
    </div>
  );
}


export function TelemetryTimeline() {
  const chartData = useTelemetryStore((s) => s.chartData);
  const getInterpolatedFrame = useTelemetryStore((s) => s.getInterpolatedFrame);
  const { currentTime, syncOffset, setCurrentTime, trimStart, trimEnd, duration, isScrubbing } = usePlaybackStore();
  const { showTrimOverlay, visibleChartMetrics, toggleChartMetric, isResizing, smoothChartTraces } = useUIStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [chartHeightPx, setChartHeightPx] = useState(200);

  useEffect(() => {
    if (!containerRef.current) return;
    let lastRan = 0;
    let timeoutId: NodeJS.Timeout;
    
    const updateHeight = (height: number) => {
      setChartHeightPx(height);
    };

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.contentRect.height;
        const now = Date.now();
        if (now - lastRan >= 100) {
          updateHeight(height);
          lastRan = now;
        } else {
          clearTimeout(timeoutId);
          timeoutId = setTimeout(() => {
            updateHeight(height);
            lastRan = Date.now();
          }, 100);
        }
      }
    });
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      clearTimeout(timeoutId);
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
  // The outer wrapper whose height we measure to constrain the scroll area
  const controlsWrapperRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({
    isScrollable: false,
    isAtTop: true,
    isAtBottom: false,
  });

  const checkScroll = useCallback(() => {
    const t = scrollRef.current;
    if (!t) return;
    const isScrollable = t.scrollHeight > t.clientHeight + 2;
    setScrollState({
      isScrollable,
      isAtTop: t.scrollTop <= 2,
      isAtBottom: t.scrollHeight - t.scrollTop - t.clientHeight < 2,
    });
  }, []);

  const handleScroll = useCallback(() => {
    checkScroll();
  }, [checkScroll]);

  // Re-check whenever visible metrics change (content height changes)
  useEffect(() => {
    const id = requestAnimationFrame(() => checkScroll());
    return () => cancelAnimationFrame(id);
  }, [visibleChartMetrics, checkScroll]);

  // Observe the scroll container itself for size changes
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(() => checkScroll());
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [checkScroll]);

  // Observe the outer controls wrapper — when the panel is resized vertically
  // the wrapper's clientHeight changes, which constrains the scroll container.
  useEffect(() => {
    const el = controlsWrapperRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(() => checkScroll());
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [checkScroll]);

  // Watch for DOM content changes inside the scroll container
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const mo = new MutationObserver(() => {
      requestAnimationFrame(() => checkScroll());
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [checkScroll]);

  const tickCount = Math.max(3, Math.min(10, Math.floor(chartHeightPx / 40)));

  // Always sort in canonical display order so yAxisIds never reorders when metrics are toggled
  const visibleMetrics = METRIC_DISPLAY_ORDER.filter((m) => visibleChartMetrics.has(m));
  const yAxisIds = [...new Set(visibleMetrics.map((m) => YAXIS_MAP[m]).filter(Boolean))] as string[];

  // Dynamic spacing offsets for stacking multiple left Y-axes natively
  const chartLeftMargin = 8;
  const overlayLeft = chartLeftMargin + yAxisIds.length * 35;

  const unitSystem = useUIStore((s) => s.unitSystem);
  const convertedChartData = useMemo(() => {
    let data = chartData;
    if (unitSystem === 'metric') {
      data = chartData.map((d) => {
        const next = { ...d };
        if ('speed' in next && next.speed !== null) next.speed = next.speed * 1.60934;
        if ('altitude' in next && next.altitude !== null) next.altitude = next.altitude / 3.28084;
        return next;
      });
    }

    if ((isResizing || smoothChartTraces) && data.length > 150) {
      const factor = Math.ceil(data.length / 150);
      const downsampled = [];
      for (let i = 0; i < data.length; i += factor) {
        downsampled.push(data[i]);
      }
      if (downsampled[downsampled.length - 1] !== data[data.length - 1]) {
        downsampled.push(data[data.length - 1]);
      }
      return downsampled;
    }

    return data;
  }, [chartData, unitSystem, isResizing, smoothChartTraces]);

  const toggleMetric = useCallback((metric: MetricKey, on: boolean) => {
    toggleChartMetric(metric, on);
  }, [toggleChartMetric]);

  const [isDragging, setIsDragging] = useState(false);

  const scrubTimerRef = useRef<NodeJS.Timeout | null>(null);
  const handleScrub = useCallback((clientX: number) => {
    if (!containerRef.current || !chartData.length) return;
    const rect = containerRef.current.getBoundingClientRect();
    
    const marginL = overlayLeft;
    const marginR = 15;
    const chartW = rect.width - marginL - marginR;
    const clickX = clientX - rect.left - marginL;
    const pct = Math.max(0, Math.min(1, clickX / chartW));
    
    const minT = chartData[0].t;
    const maxT = chartData[chartData.length - 1].t;
    const dataTime = minT + pct * (maxT - minT);
    let videoTime = dataTime + syncOffset;
    
    // Clamp to trim bounds
    const state = usePlaybackStore.getState();
    const limitEnd = state.trimEnd || state.duration;
    videoTime = Math.max(state.trimStart, Math.min(limitEnd, videoTime));

    setCurrentTime(videoTime);
    const video = document.querySelector('video');
    if (video) {
      if (!scrubTimerRef.current) {
        video.currentTime = videoTime;
        scrubTimerRef.current = setTimeout(() => {
          scrubTimerRef.current = null;
        }, 50);
      }
    }
  }, [chartData, syncOffset, setCurrentTime, overlayLeft]);

  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const currentFrame = getInterpolatedFrame(telemetryTime);

  // Map absolute times to X-axis percentages for native overlay rendering
  const minT = chartData.length > 0 ? chartData[0].t : 0;
  const maxT = chartData.length > 0 ? chartData[chartData.length - 1].t : 1;
  const getPct = (t: number) => {
    if (maxT === minT) return 0;
    return Math.max(0, Math.min(1, (t - minT) / (maxT - minT)));
  };

  const playheadPct = getPct(telemetryTime);
  const trimStartPct = getPct(Math.max(0, trimStart - syncOffset));
  const limitEnd = trimEnd || duration;
  const trimEndPct = getPct(Math.max(0, limitEnd - syncOffset));

  return (
    <div className="flex flex-row gap-4 h-full select-none pt-6 pl-2">
      {/* Chart */}
      <div className="flex-1 min-w-0 relative h-full">
        <div
          ref={containerRef}
          className="min-h-0 select-none relative h-full"
        >

        {chartData.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-20" style={{ left: overlayLeft, right: 15 }}>
            {/* Trim Start Mask */}
            {showTrimOverlay && trimStartPct > 0 && (
              <div 
                className="absolute top-0 bottom-0 left-0 bg-[var(--t-bg-alt)]/90 border-r-2 border-red-500" 
                style={{ width: `${trimStartPct * 100}%` }} 
              />
            )}
            
            {/* Trim End Mask */}
            {showTrimOverlay && trimEndPct < 1 && (
              <div 
                className="absolute top-0 bottom-0 border-l-2 border-red-500 bg-[var(--t-bg-alt)]/90" 
                style={{ right: -15, width: `calc(${(1 - trimEndPct) * 100}% + 15px)` }} 
              />
            )}
            
            {/* Playhead */}
            <div 
              className="absolute top-0 bottom-0 w-px bg-[var(--t-playhead)] shadow-[0_0_8px_var(--t-playhead)]"
              style={{ left: `${playheadPct * 100}%` }}
            >
              <div 
                className="absolute top-[-24px] left-1/2 -translate-x-1/2 w-4 h-[24px] bg-[var(--t-playhead)] rounded-t shadow-md cursor-grab active:cursor-grabbing pointer-events-auto flex items-center justify-center gap-[2px]"
                onPointerDown={(e) => {
                  setIsDragging(true);
                  usePlaybackStore.getState().setIsScrubbing(true);
                  e.preventDefault();
                  e.stopPropagation();
                  handleScrub(e.clientX);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (isDragging) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleScrub(e.clientX);
                  }
                }}
                onPointerUp={(e) => {
                  setIsDragging(false);
                  usePlaybackStore.getState().setIsScrubbing(false);
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }}
                onPointerCancel={(e) => {
                  setIsDragging(false);
                  usePlaybackStore.getState().setIsScrubbing(false);
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }}
              >
                <div className="w-px h-2.5 bg-black/30" />
                <div className="w-px h-2.5 bg-black/30" />
              </div>
            </div>
          </div>
        )}

        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={convertedChartData}
            margin={{ top: 20, right: 8, bottom: 4, left: chartLeftMargin }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis
              dataKey="t"
              tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
            />
            {yAxisIds.map((id) => {
              const metric = visibleMetrics.find((m) => YAXIS_MAP[m] === id);
              const color = metric ? METRICS[metric].defaultColor : 'rgba(255,255,255,0.3)';
              const unit = metric ? getMetricUnit(metric, unitSystem) : '';
              return (
                <YAxis
                  key={id}
                  yAxisId={id}
                  orientation="left"
                  width={YAXIS_WIDTH}
                  tickCount={tickCount}
                  tick={{ fill: color, fontSize: 9.5 }}
                  tickLine={false}
                  axisLine={{ stroke: color, opacity: 0.15 }}
                  padding={{ top: 18, bottom: 0 }}
                  label={{
                    content: ({ viewBox }: any) => {
                      if (!viewBox) return null;
                      const x = viewBox.x + viewBox.width - 8;
                      const y = viewBox.y + 2;
                      return (
                        <text
                          x={x}
                          y={y}
                          textAnchor="end"
                          dominantBaseline="hanging"
                          fill={color}
                          fontSize={11}
                          fontWeight="bold"
                        >
                          {unit}
                        </text>
                      );
                    },
                  }}
                />
              );
            })}

            {!isResizing && (
              <Tooltip
                content={<CustomTooltip />}
                isAnimationActive={false}
                cursor={{ stroke: 'rgba(255,255,255,0.15)', strokeWidth: 1 }}
                wrapperStyle={{ zIndex: 100 }}
              />
            )}

            {visibleMetrics.map((metric) => {
              const def = METRICS[metric];
              const yId = YAXIS_MAP[metric] ?? 'speed';
              return (
                <Line
                  key={metric}
                  type="monotone"
                  dataKey={metric}
                  yAxisId={yId}
                  stroke={def.defaultColor}
                  strokeWidth={1.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              );
            })}

            {/* Glowing dots tracking the playhead position on each line */}
            {!isResizing && !isScrubbing && currentFrame && visibleMetrics.map((metric) => {
              const def = METRICS[metric];
              const yId = YAXIS_MAP[metric] ?? 'speed';
              const val = currentFrame[metric as keyof typeof currentFrame] as number | null;
              if (val === null || isNaN(val)) return null;
              return (
                <ReferenceDot
                  key={`dot-${metric}`}
                  x={telemetryTime}
                  y={val}
                  yAxisId={yId}
                  r={4}
                  fill={def.defaultColor}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              );
            })}

          </ComposedChart>
        </ResponsiveContainer>
        </div>
      </div>
      
      {/* Controls Column — outer wrapper is the height reference; inner div scrolls */}
      <div
        ref={controlsWrapperRef}
        className="w-44 shrink-0 relative flex flex-col min-h-0 h-full overflow-hidden"
      >
        {/* Top fade — only shown when not at the top */}
        {scrollState.isScrollable && !scrollState.isAtTop && (
          <div className="absolute top-0 left-0 right-0 h-6 bg-gradient-to-b from-[var(--t-bg)] to-transparent pointer-events-none flex items-start justify-center pt-0.5 z-10">
            <span className="text-[8px] uppercase tracking-widest text-white/50 font-bold">▲ Scroll</span>
          </div>
        )}

        {/* Scrollable content — absolutely fills the wrapper so overflow is measurable */}
        <div
          ref={scrollRef}
          className="absolute inset-0 overflow-y-auto scrollbar-none flex flex-col gap-3 pb-4"
          onScroll={handleScroll}
        >
          <div className="flex items-center gap-1.5 px-0.5 pb-2.5 border-b border-[var(--t-border)]">
            <Switch
              id="smooth-chart-traces"
              checked={smoothChartTraces}
              onCheckedChange={(v) => useUIStore.getState().setSmoothChartTraces(v)}
              className="scale-75"
            />
            <Label
              htmlFor="smooth-chart-traces"
              className="text-xs cursor-pointer font-bold text-[var(--t-text)]"
            >
              Smooth Traces
            </Label>
          </div>
          <MetricSelector visible={visibleChartMetrics} onChange={toggleMetric} />
        </div>

        {/* Bottom fade — only shown when not at the bottom */}
        {scrollState.isScrollable && !scrollState.isAtBottom && (
          <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-[var(--t-bg)] to-transparent pointer-events-none flex items-end justify-center pb-0.5 z-10">
            <span className="text-[8px] uppercase tracking-widest text-white/50 animate-pulse font-bold">▼ Scroll</span>
          </div>
        )}
      </div>
    </div>
  );
}
