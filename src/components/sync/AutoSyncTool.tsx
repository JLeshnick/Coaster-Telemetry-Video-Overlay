import { useState } from 'react';
import { Zap, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { detectAutoSyncPeaks } from '@/lib/sync-helpers';
import type { DetectedPeak } from '@/lib/sync-helpers';
import { formatOffset, formatTime } from '@/lib/utils';

export function AutoSyncTool({ videoRef: _videoRef }: { videoRef: React.RefObject<HTMLVideoElement | null> }) {
  const chartData = useTelemetryStore((s) => s.chartData);
  const { currentTime, setSyncOffset, setSyncPoint, setSyncConfirmed } = usePlaybackStore();
  const [peaks, setPeaks] = useState<DetectedPeak[] | null>(null);
  const [applied, setApplied] = useState<string | null>(null);

  const detect = () => {
    const found = detectAutoSyncPeaks(chartData);
    setPeaks(found);
  };

  const applyPeak = (peak: DetectedPeak) => {
    const offset = currentTime - peak.time;
    setSyncOffset(offset);
    setSyncPoint({
      videoTime: currentTime,
      telemetryTime: peak.time,
      source: 'auto',
      label: `Auto Synced peak: "${peak.label}" (Video: ${formatTime(currentTime)} ↔ Telemetry Peak: ${formatTime(peak.time)})`
    });
    setSyncConfirmed(true);
    setApplied(peak.label);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">
        Detect key moments in the telemetry data. Pause the video at the matching moment,
        then apply the suggested offset.
      </p>

      <Button
        variant="outline"
        className="w-full border-white/20 bg-white/5 text-white hover:bg-white/10 gap-2"
        onClick={detect}
      >
        <Zap className="w-4 h-4 text-yellow-400" />
        Detect Key Moments
      </Button>

      {peaks !== null && (
        <div className="space-y-2">
          {peaks.length === 0 ? (
            <p className="text-sm text-white/40 text-center py-4">No prominent peaks detected</p>
          ) : (
            peaks.map((peak, i) => (
              <div key={i} className="glass-panel rounded-lg p-3 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white/80 truncate">{peak.label}</p>
                  <p className="text-xs text-white/40">
                    Pause video here: <span className="text-white/60">{formatTime(currentTime)}</span>
                    {' → '}Offset: <span style={{ color: 'var(--t-primary)' }}>{formatOffset(currentTime - peak.time)}</span>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 gap-1 border-[var(--t-primary)]/30 hover:bg-[var(--t-primary)]/20"
                  style={{ color: 'var(--t-primary)' }}
                  onClick={() => applyPeak(peak)}
                >
                  {applied === peak.label ? <Check className="w-3 h-3" /> : null}
                  Apply
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {applied && (
        <div className="flex items-center gap-2 text-sm text-green-400 bg-green-400/10 rounded-lg p-3">
          <Check className="w-4 h-4" />
          Applied: {applied}
        </div>
      )}
    </div>
  );
}
