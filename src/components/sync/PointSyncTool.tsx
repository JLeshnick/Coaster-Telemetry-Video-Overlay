import { useState, useCallback, useRef } from 'react';
import { MapPin, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { formatTime, formatOffset } from '@/lib/utils';
import {
  LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip,
} from 'recharts';

type Metric = 'gForce' | 'altitude' | 'speed';

const METRIC_OPTIONS: Array<{ key: Metric; label: string; color: string; unit: string }> = [
  { key: 'altitude', label: 'Altitude', color: '#c084fc', unit: 'ft' },
  { key: 'gForce', label: 'G-Force', color: '#22d3ee', unit: 'G' },
  { key: 'speed', label: 'Speed', color: '#4ade80', unit: 'mph' },
];

// Approximately how many px the chart's left axis/margin consumes
const CHART_LEFT_MARGIN = 30;
const CHART_RIGHT_MARGIN = 8;

export function PointSyncTool({ videoRef }: { videoRef: React.RefObject<HTMLVideoElement | null> }) {
  const [videoAnchor, setVideoAnchor] = useState<number | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<Metric>('altitude');
  const [clickedDataTime, setClickedDataTime] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { currentTime, setSyncOffset, setSyncPoint, setSyncConfirmed } = usePlaybackStore();
  const chartData = useTelemetryStore((s) => s.chartData);

  const captureVideoTime = useCallback(() => {
    videoRef.current?.pause();
    setVideoAnchor(currentTime);
    setClickedDataTime(null);
  }, [currentTime, videoRef]);

  // Convert a click's X position directly into a data time — more reliable than
  // relying on Recharts activePayload, which requires hovering first.
  const handleChartClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container || !chartData.length) return;

    const rect = container.getBoundingClientRect();
    const usableWidth = rect.width - CHART_LEFT_MARGIN - CHART_RIGHT_MARGIN;
    const clickX = e.clientX - rect.left - CHART_LEFT_MARGIN;
    const fraction = Math.max(0, Math.min(1, clickX / usableWidth));

    const maxT = chartData[chartData.length - 1].t;
    const minT = chartData[0].t;
    const dataTime = minT + fraction * (maxT - minT);
    setClickedDataTime(dataTime);
  }, [chartData]);

  const applySync = useCallback(() => {
    if (videoAnchor !== null && clickedDataTime !== null) {
      const offset = videoAnchor - clickedDataTime;
      setSyncOffset(parseFloat(offset.toFixed(2)));
      setSyncPoint({
        videoTime: videoAnchor,
        telemetryTime: clickedDataTime,
        source: 'point',
        label: `Aligned Video at ${videoAnchor.toFixed(1)}s with Telemetry Peak at ${clickedDataTime.toFixed(1)}s`
      });
      setSyncConfirmed(true);
    }
  }, [videoAnchor, clickedDataTime, setSyncOffset, setSyncPoint, setSyncConfirmed]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!chartData.length) return;
    const minT = chartData[0].t;
    const maxT = chartData[chartData.length - 1].t;
    const current = clickedDataTime ?? minT;
    const step = 0.5; // 0.5s step size
    
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setClickedDataTime(Math.min(maxT, current + step));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setClickedDataTime(Math.max(minT, current - step));
    }
  }, [chartData, clickedDataTime]);

  const metric = METRIC_OPTIONS.find((m) => m.key === selectedMetric)!;
  const canApply = videoAnchor !== null && clickedDataTime !== null;
  const previewOffset = canApply ? videoAnchor! - clickedDataTime! : null;

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">
        Pause the video at a known moment (like the top of the lift hill), then click the
        matching point in the chart below to sync.
      </p>

      {/* Step 1 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${videoAnchor !== null ? 'bg-green-500' : 'bg-white/20'}`}>
            {videoAnchor !== null ? <Check className="w-3 h-3" /> : '1'}
          </div>
          <span className="text-white/70">Pause video at a landmark</span>
          {videoAnchor !== null && (
            <Badge variant="outline" className="ml-auto border-green-500/30 text-green-400 text-xs">
              {formatTime(videoAnchor)}
            </Badge>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full border-white/20 bg-white/5 text-white hover:bg-white/10"
          onClick={captureVideoTime}
        >
          <MapPin className="w-3 h-3 mr-2" />
          Capture current video time ({formatTime(currentTime)})
        </Button>
      </div>

      {/* Step 2 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${clickedDataTime !== null ? 'bg-green-500' : 'bg-white/20'}`}>
            {clickedDataTime !== null ? <Check className="w-3 h-3" /> : '2'}
          </div>
          <span className="text-white/70">Click the matching point in the chart</span>
          {clickedDataTime !== null && (
            <Badge variant="outline" className="ml-auto border-green-500/30 text-green-400 text-xs">
              {formatTime(clickedDataTime)}
            </Badge>
          )}
        </div>

        {/* Metric selector */}
        <div className="flex gap-1">
          {METRIC_OPTIONS.map((m) => (
            <button
              key={m.key}
              className={`px-2 py-1 rounded text-xs transition-colors ${selectedMetric === m.key ? 'text-white font-medium' : 'text-white/40 hover:text-white/70'}`}
              style={selectedMetric === m.key ? { borderBottom: `2px solid ${m.color}` } : {}}
              onClick={() => setSelectedMetric(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Clickable chart — uses direct div onClick, not Recharts onClick */}
        <div
          ref={containerRef}
          tabIndex={0}
          role="slider"
          aria-label="Telemetry timeline chart"
          aria-valuemin={chartData[0]?.t ?? 0}
          aria-valuemax={chartData[chartData.length - 1]?.t ?? 0}
          aria-valuenow={clickedDataTime ?? undefined}
          aria-valuetext={clickedDataTime !== null ? `${clickedDataTime.toFixed(1)}s` : 'Not selected'}
          className="h-36 bg-white/5 rounded cursor-crosshair select-none relative focus:outline-none focus:ring-1 focus:ring-[var(--t-primary)]/50"
          onClick={handleChartClick}
          onKeyDown={handleKeyDown}
        >
          {/* Visual click indicator line */}
          {clickedDataTime !== null && chartData.length > 0 && (() => {
            const maxT = chartData[chartData.length - 1].t;
            const minT = chartData[0].t;
            const frac = (clickedDataTime - minT) / (maxT - minT);
            const pct = `${(frac * 100).toFixed(2)}%`;
            return (
              <div
                className="absolute top-0 bottom-0 w-px bg-red-400/60 pointer-events-none"
                style={{ left: `calc(${CHART_LEFT_MARGIN}px + ${pct} * (100% - ${CHART_LEFT_MARGIN + CHART_RIGHT_MARGIN}px))` }}
              />
            );
          })()}
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 4, right: CHART_RIGHT_MARGIN, bottom: 4, left: CHART_LEFT_MARGIN - 20 }}>
              <XAxis dataKey="t" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} tickLine={false} tickFormatter={(v) => `${Number(v).toFixed(0)}s`} />
              <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 11 }}
                labelFormatter={(v) => `t=${Number(v).toFixed(1)}s`}
                formatter={(v) => [`${Number(v).toFixed(2)} ${metric.unit}`, metric.label]}
              />
              <Line type="monotone" dataKey={selectedMetric} stroke={metric.color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-white/30 text-center">Click anywhere on the chart to select that time</p>
      </div>

      {/* Preview & Apply */}
      {previewOffset !== null && (
        <div className="flex items-center justify-between bg-white/5 rounded-lg p-3">
          <span className="text-sm text-white/60">Calculated offset:</span>
          <span className="text-lg font-mono font-bold" style={{ color: 'var(--t-primary)' }}>{formatOffset(previewOffset)}</span>
        </div>
      )}

      <Button
        variant="primary"
        onClick={applySync}
        disabled={!canApply}
        className="w-full disabled:opacity-40"
      >
        Apply Sync
      </Button>
    </div>
  );
}
