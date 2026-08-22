import { useState, useCallback, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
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
    const updateHeight = (height: number) => setChartHeightPx(height);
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
    return () => { observer.disconnect(); clearTimeout(timeoutId); };
  }, []);

  // ── Scroll fade ────────────────────────────────────────────────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const outerColRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({
    isScrollable: false,
    isAtTop: true,
    isAtBottom: false,
  });

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isScrollable = el.scrollHeight > el.clientHeight + 2;
    setScrollState({
      isScrollable,
      isAtTop: el.scrollTop <= 2,
      isAtBottom: el.scrollHeight - el.scrollTop - el.clientHeight < 2,
    });
  }, []);

  const handleScroll = useCallback(() => checkScroll(), [checkScroll]);

  const scheduleScrollCheck = useCallback(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => checkScroll()));
  }, [checkScroll]);

  // Observe BOTH the outer column (clientHeight changes on panel resize)
  // AND the scroll container (scrollHeight changes when content is added/removed).
  useEffect(() => {
    const scrollEl = scrollRef.current;
    const outerEl = outerColRef.current;
    if (!scrollEl || !outerEl) return;

    const roScroll = new ResizeObserver(() => scheduleScrollCheck());
    const roOuter = new ResizeObserver(() => scheduleScrollCheck());
    const mo = new MutationObserver(() => scheduleScrollCheck());

    roScroll.observe(scrollEl);
    roOuter.observe(outerEl);
    mo.observe(scrollEl, { childList: true, subtree: true });

    scheduleScrollCheck();

    return () => {
      roScroll.disconnect();
      roOuter.disconnect();
      mo.disconnect();
    };
  }, [scheduleScrollCheck]);

  // ── Chart metrics / axes ───────────────────────────────────────────────────
  const tickCount = Math.max(3, Math.min(10, Math.floor(chartHeightPx / 40)));
  const visibleMetrics = useMemo(
    () => METRIC_DISPLAY_ORDER.filter((m) => visibleChartMetrics.has(m)),
    [visibleChartMetrics]
  );
  const visibleMetricsKey = visibleMetrics.join('|');
  const yAxisIds = [...new Set(visibleMetrics.map((m) => YAXIS_MAP[m]).filter(Boolean))] as string[];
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
      for (let i = 0; i < data.length; i += factor) downsampled.push(data[i]);
      if (downsampled[downsampled.length - 1] !== data[data.length - 1]) downsampled.push(data[data.length - 1]);
      return downsampled;
    }
    return data;
  }, [chartData, unitSystem, isResizing, smoothChartTraces]);

  const convertedDataLength = convertedChartData.length;

  useLayoutEffect(() => {
    scheduleScrollCheck();
  }, [scheduleScrollCheck, visibleMetricsKey, chartHeightPx, convertedDataLength]);

  const toggleMetric = useCallback((metric: MetricKey, on: boolean) => {
    toggleChartMetric(metric, on);
  }, [toggleChartMetric]);

  // ── Scrubbing ──────────────────────────────────────────────────────────────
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
    const state = usePlaybackStore.getState();
    const limitEnd = state.trimEnd || state.duration;
    videoTime = Math.max(state.trimStart, Math.min(limitEnd, videoTime));
    setCurrentTime(videoTime);
    const video = document.querySelector('video');
    if (video && !scrubTimerRef.current) {
      video.currentTime = videoTime;
      scrubTimerRef.current = setTimeout(() => { scrubTimerRef.current = null; }, 50);
    }
  }, [chartData, syncOffset, setCurrentTime, overlayLeft]);

  // ── Derived values ─────────────────────────────────────────────────────────
  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const currentFrame = getInterpolatedFrame(telemetryTime);
  const minT = chartData.length > 0 ? chartData[0].t : 0;
  const maxT = chartData.length > 0 ? chartData[chartData.length - 1].t : 1;
  const getPct = (t: number) => maxT === minT ? 0 : Math.max(0, Math.min(1, (t - minT) / (maxT - minT)));
  const playheadPct = getPct(telemetryTime);
  const trimStartPct = getPct(Math.max(0, trimStart - syncOffset));
  const limitEnd = trimEnd || duration;
  const trimEndPct = getPct(Math.max(0, limitEnd - syncOffset));

  const showTopFade = scrollState.isScrollable && !scrollState.isAtTop;
  const showBottomFade = scrollState.isScrollable && !scrollState.isAtBottom;

  return (
    <div className="flex flex-row gap-4 select-none pl-2" style={{ height: '100%' }}>
      {/* ── Chart ── */}
      <div className="flex-1 min-w-0 relative min-h-0">
        <div ref={containerRef} className="absolute inset-0">
          {chartData.length > 0 && (
            <div className="absolute inset-0 pointer-events-none z-20" style={{ left: overlayLeft, right: 15 }}>
              {showTrimOverlay && trimStartPct > 0 && (
                <div className="absolute top-0 bottom-0 left-0 bg-[var(--t-bg-alt)]/90 border-r-2 border-red-500" style={{ width: `${trimStartPct * 100}%` }} />
              )}
              {showTrimOverlay && trimEndPct < 1 && (
                <div className="absolute top-0 bottom-0 border-l-2 border-red-500 bg-[var(--t-bg-alt)]/90" style={{ right: -15, width: `calc(${(1 - trimEndPct) * 100}% + 15px)` }} />
              )}
              <div className="absolute top-0 bottom-0 w-px bg-[var(--t-playhead)] shadow-[0_0_8px_var(--t-playhead)]" style={{ left: `${playheadPct * 100}%` }}>
                <div
                  className="absolute top-[-24px] left-1/2 -translate-x-1/2 w-4 h-[24px] bg-[var(--t-playhead)] rounded-t shadow-md cursor-grab active:cursor-grabbing pointer-events-auto flex items-center justify-center gap-[2px]"
                  onPointerDown={(e) => {
                    setIsDragging(true);
                    usePlaybackStore.getState().setIsScrubbing(true);
                    e.preventDefault(); e.stopPropagation();
                    handleScrub(e.clientX);
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => { if (isDragging) { e.preventDefault(); e.stopPropagation(); handleScrub(e.clientX); } }}
                  onPointerUp={(e) => { setIsDragging(false); usePlaybackStore.getState().setIsScrubbing(false); e.currentTarget.releasePointerCapture(e.pointerId); }}
                  onPointerCancel={(e) => { setIsDragging(false); usePlaybackStore.getState().setIsScrubbing(false); e.currentTarget.releasePointerCapture(e.pointerId); }}
                >
                  <div className="w-px h-2.5 bg-black/30" />
                  <div className="w-px h-2.5 bg-black/30" />
                </div>
              </div>
            </div>
          )}
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={convertedChartData} margin={{ top: 20, right: 8, bottom: 4, left: chartLeftMargin }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="t" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.1)' }} tickFormatter={(v) => `${Number(v).toFixed(0)}s`} />
              {yAxisIds.map((id) => {
                const metric = visibleMetrics.find((m) => YAXIS_MAP[m] === id);
                const color = metric ? METRICS[metric].defaultColor : 'rgba(255,255,255,0.3)';
                const unit = metric ? getMetricUnit(metric, unitSystem) : '';
                return (
                  <YAxis key={id} yAxisId={id} orientation="left" width={YAXIS_WIDTH} tickCount={tickCount}
                    tick={{ fill: color, fontSize: 9.5 }} tickLine={false} axisLine={{ stroke: color, opacity: 0.15 }}
                    padding={{ top: 18, bottom: 0 }}
                    label={{ content: ({ viewBox }: any) => {
                      if (!viewBox) return null;
                      return <text x={viewBox.x + viewBox.width - 8} y={viewBox.y + 2} textAnchor="end" dominantBaseline="hanging" fill={color} fontSize={11} fontWeight="bold">{unit}</text>;
                    }}}
                  />
                );
              })}
              {!isResizing && <Tooltip content={<CustomTooltip />} isAnimationActive={false} cursor={{ stroke: 'rgba(255,255,255,0.15)', strokeWidth: 1 }} wrapperStyle={{ zIndex: 100 }} />}
              {visibleMetrics.map((metric) => {
                const def = METRICS[metric];
                const yId = YAXIS_MAP[metric] ?? 'speed';
                return <Line key={metric} type="monotone" dataKey={metric} yAxisId={yId} stroke={def.defaultColor} strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />;
              })}
              {!isResizing && !isScrubbing && currentFrame && visibleMetrics.map((metric) => {
                const def = METRICS[metric];
                const yId = YAXIS_MAP[metric] ?? 'speed';
                const val = currentFrame[metric as keyof typeof currentFrame] as number | null;
                if (val === null || isNaN(val)) return null;
                return <ReferenceDot key={`dot-${metric}`} x={telemetryTime} y={val} yAxisId={yId} r={4} fill={def.defaultColor} stroke="#ffffff" strokeWidth={1.5} />;
              })}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Controls Column ──────────────────────────────────────────────────
          The outer col is `relative` with no explicit height — it stretches to
          fill the flex row via align-items:stretch (default). The scroll
          container is `absolute inset-0` so its clientHeight always equals the
          outer col's rendered height, making overflow reliably measurable.
      ────────────────────────────────────────────────────────────────────── */}
      <div
        ref={outerColRef}
        className="w-44 shrink-0 relative"
        style={{ minHeight: 0, alignSelf: 'stretch' }}
      >
        {/* Top fade */}
        <div
          className="absolute top-0 left-0 right-0 h-8 pointer-events-none z-10 transition-opacity duration-200"
          style={{ opacity: showTopFade ? 1 : 0 }}
        >
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(to bottom, rgba(10,12,24,0.95) 0%, rgba(10,12,24,0.55) 55%, rgba(10,12,24,0) 100%)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            }}
          />
          <div className="relative h-full flex flex-col items-center justify-start pt-1 gap-0.5">
            <span className="text-[9px] uppercase tracking-[0.35em] text-white/45 font-semibold">Scroll Up</span>
            <span className="text-[10px] text-white/35 leading-none">▲</span>
          </div>
        </div>

        {/* Scroll container — absolutely fills outer col */}
        <div
          ref={scrollRef}
          className="absolute inset-0 overflow-y-auto scrollbar-none flex flex-col gap-3 pb-4 pt-4"
          onScroll={handleScroll}
        >
          <div className="flex items-center gap-1.5 px-0.5 pb-2.5 border-b border-[var(--t-border)]">
            <Switch
              id="smooth-chart-traces"
              checked={smoothChartTraces}
              onCheckedChange={(v) => useUIStore.getState().setSmoothChartTraces(v)}
              className="scale-75"
            />
            <Label htmlFor="smooth-chart-traces" className="text-xs cursor-pointer font-bold text-[var(--t-text)]">
              Smooth Traces
            </Label>
          </div>
          <MetricSelector visible={visibleChartMetrics} onChange={toggleMetric} />
        </div>

        {/* Bottom fade */}
        <div
          className="absolute bottom-0 left-0 right-0 h-12 pointer-events-none z-10 transition-opacity duration-200"
          style={{ opacity: showBottomFade ? 1 : 0 }}
        >
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(to top, rgba(10,12,24,0.96) 0%, rgba(10,12,24,0.6) 55%, rgba(10,12,24,0) 100%)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
            }}
          />
          <div className="relative h-full flex flex-col items-center justify-end pb-2 gap-0.5">
            <span className="text-[9px] uppercase tracking-[0.35em] text-white/50 font-semibold">Scroll for more</span>
            <span className="text-[11px] text-white/40 leading-none animate-pulse">▼</span>
          </div>
        </div>
      </div>
    </div>
  );
}
