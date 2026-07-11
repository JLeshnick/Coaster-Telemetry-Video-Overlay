import { useState, useCallback } from 'react';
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
  const { currentTime, syncOffset, setCurrentTime } = usePlaybackStore();
  const { chartHeight, setChartHeight } = useUIStore();
  const [visible, setVisible] = useState<Set<MetricKey>>(new Set(DEFAULT_VISIBLE));

  const toggleMetric = useCallback((metric: MetricKey, on: boolean) => {
    setVisible((prev) => {
      const next = new Set(prev);
      if (on) next.add(metric); else next.delete(metric);
      return next;
    });
  }, []);

  const [isDragging, setIsDragging] = useState(false);

  const handleChartPoint = useCallback((e: any) => {
    if (!e?.activePayload?.length) return;
    const dataTime = e.activePayload[0].payload.t;
    const videoTime = dataTime + syncOffset;
    const video = document.querySelector('video');
    if (video) video.currentTime = videoTime;
    setCurrentTime(videoTime);
  }, [syncOffset, setCurrentTime]);

  const handleMouseDown = useCallback((e: any) => {
    setIsDragging(true);
    handleChartPoint(e);
  }, [handleChartPoint]);

  const handleMouseMove = useCallback((e: any) => {
    if (isDragging) {
      handleChartPoint(e);
    }
  }, [isDragging, handleChartPoint]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const telemetryTime = Math.max(0, currentTime - syncOffset);
  const currentFrame = getInterpolatedFrame(telemetryTime);

  const visibleMetrics = Array.from(visible);
  const yAxisIds = [...new Set(visibleMetrics.map((m) => YAXIS_MAP[m]).filter(Boolean))] as string[];

  const heightPx = CHART_HEIGHT_PX[chartHeight];

  return (
    <div className="flex flex-col gap-1.5 h-full">
      {/* Controls row */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <MetricSelector visible={visible} onChange={toggleMetric} />
        {/* Height selector */}
        <div className="flex gap-0.5 shrink-0">
          {(['sm', 'md', 'lg', 'xl'] as ChartHeight[]).map((h) => (
            <button
              key={h}
              onClick={() => setChartHeight(h)}
              className={`w-6 h-5 text-xs rounded transition-colors ${
                chartHeight === h ? 'text-white font-bold' : 'text-white/30 hover:text-white/60'
              }`}
              style={chartHeight === h ? { color: 'var(--t-primary)' } : {}}
            >
              {HEIGHT_LABELS[h]}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div
        className="min-h-0 cursor-crosshair"
        style={{ height: heightPx }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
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
            {currentFrame && visibleMetrics.map((metric) => {
              const def = METRICS[metric];
              const yId = YAXIS_MAP[metric] ?? 'speed';
              const val = currentFrame[metric as keyof typeof currentFrame] as number | null;
              if (val === null || isNaN(val)) return null;
              return (
                <ReferenceDot
                  key={`dot-${metric}-${telemetryTime}`}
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

            {yAxisIds[0] && (
              <ReferenceLine
                key={`playhead-${telemetryTime}`}
                x={telemetryTime}
                yAxisId={yAxisIds[0]}
                stroke="var(--t-playhead)"
                strokeWidth={1.5}
                strokeDasharray="4 2"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
