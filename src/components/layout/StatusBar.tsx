import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { formatOffset } from '@/lib/utils';

export function StatusBar() {
  const { duration, sensorCoverage, isReady } = useTelemetryStore();
  const syncOffset = usePlaybackStore((s) => s.syncOffset);

  if (!isReady) return null;

  const sensorCount = Object.keys(sensorCoverage).length;

  return (
    <div className="flex items-center gap-4 px-4 py-1.5 text-xs text-white/40 border-t border-white/10 bg-black/30">
      <span>{sensorCount} sensors loaded</span>
      <span>·</span>
      <span>{Math.round(duration)}s telemetry</span>
      <span>·</span>
      <span>Sync offset: {formatOffset(syncOffset)}</span>
    </div>
  );
}
