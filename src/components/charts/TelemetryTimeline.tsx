import { useState, useCallback, useRef } from 'react';
import {
  ComposedChart, Line, XAxis, YAxis, ReferenceLine, ReferenceDot, ResponsiveContainer,
  CartesianGrid, Tooltip,
} from 'recharts';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore, CHART_HEIGHT_PX, type ChartHeight } from '@/stores/useUIStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { MetricSelector } from './MetricSelector';

const DEFAULT_VISIBLE: MetricKey[] = ['speed', 'gForce', 'altitude'];

const YAXIS_MAP: Partial<Record<MetricKey, string>> = {
  speed: 'speed',
  gForce: 'gforce',
  altitude: 'alt',
  heartRate: 'hr',
  leanAngle: 'lean',
  dbfs: 'dbfs',
};

// Custom tooltip that flips left when near the right edge
function CustomTooltip({ active, payload, label, coordinate, viewBox }: any) {
  if (!active || !payload?.length) return null;

  const flip = coordinate && viewBox && coordinate.x > (viewBox.width ?? 0) * 0.65;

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
        const def = Object.values(METRICS).find((m) => m.key === p.dataKey);
        return (
          <p key={p.dataKey} style={{ color: p.color, margin: '2px 0' }}>
            {def?.label ?? p.dataKey}: {Number(p.value).toFixed(2)} {def?.unit ?? ''}
          </p>
        );
      })}
    </div>
  );
}

const HEIGHT_LABELS: Record<ChartHeight, string> = { sm: 'S', md: 'M', lg: 'L', xl: 'XL' };

export function TelemetryTimeline() {
  const chartData = useTelemetryStore((s) => s.chartData);
  const getInterpolatedFrame = useTelemetryStore((s) => s.getInterpolatedFrame);
  const { currentTime, syncOffset, setCurrentTime, trimStart, trimEnd, duration, isScrubbing } = usePlaybackStore();
  const { chartHeight, setChartHeight } = useUIStore();
  const [visible, setVisible] = useState<Set<MetricKey>>(new Set(DEFAULT_VISIBLE));
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleMetric = useCallback((metric: MetricKey, on: boolean) => {
    setVisible((prev) => {
      const next = new Set(prev);
      if (on) next.add(metric); else next.delete(metric);
      return next;
    });
  }, []);

  const [isDragging, setIsDragging] = useState(false);

  const scrubTimerRef = useRef<NodeJS.Timeout | null>(null);
  const handleScrub = useCallback((clientX: number) => {
    if (!containerRef.current || !chartData.length) return;
    const rect = containerRef.current.getBoundingClientRect();
    
    const marginL = 45;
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
  }, [chartData, syncOffset, setCurrentTime]);

  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const currentFrame = getInterpolatedFrame(telemetryTime);

  const visibleMetrics = Array.from(visible);
  const yAxisIds = [...new Set(visibleMetrics.map((m) => YAXIS_MAP[m]).filter(Boolean))] as string[];

  const heightPx = CHART_HEIGHT_PX[chartHeight];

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
      <div className="flex-1 min-w-0 relative">
        <div
          ref={containerRef}
          className="min-h-0 select-none relative"
          style={{ height: heightPx }}
        >
        {chartData.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-20" style={{ left: 45, right: 15 }}>
            {/* Trim Start Mask */}
            {trimStartPct > 0 && (
              <div 
                className="absolute top-0 bottom-0 left-0 bg-white/5 backdrop-blur-[2px] border-r border-red-500" 
                style={{ width: `${trimStartPct * 100}%` }} 
              />
            )}
            
            {/* Trim End Mask */}
            {trimEndPct < 1 && (
              <div 
                className="absolute top-0 bottom-0 border-l border-red-500 bg-white/5 backdrop-blur-[2px]" 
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
            data={chartData}
            margin={{ top: 4, right: 8, bottom: 4, left: -8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis
              dataKey="t"
              tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
            />
            {yAxisIds.map((id, i) => (
              <YAxis
                key={id}
                yAxisId={id}
                hide={i > 0}
                tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
            ))}

            <Tooltip
              content={<CustomTooltip />}
              isAnimationActive={false}
              cursor={{ stroke: 'rgba(255,255,255,0.15)', strokeWidth: 1 }}
              wrapperStyle={{ zIndex: 100 }}
            />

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
            {!isScrubbing && currentFrame && visibleMetrics.map((metric) => {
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
      
      {/* Controls Column */}
      <div className="w-44 shrink-0 flex flex-col gap-4">
        {/* Height selector */}
        <div className="flex gap-0.5 items-center bg-black/20 p-1 rounded">
          {(['sm', 'md', 'lg', 'xl'] as ChartHeight[]).map((h) => (
            <button
              key={h}
              onClick={() => setChartHeight(h)}
              className={`flex-1 h-5 text-[10px] rounded transition-colors ${
                chartHeight === h ? 'bg-white/10 text-white font-bold' : 'text-white/30 hover:text-white/60'
              }`}
              style={chartHeight === h ? { color: 'var(--t-primary)' } : {}}
            >
              {HEIGHT_LABELS[h]}
            </button>
          ))}
        </div>
        
        {/* Toggles */}
        <MetricSelector visible={visible} onChange={toggleMetric} />
      </div>
    </div>
  );
}
