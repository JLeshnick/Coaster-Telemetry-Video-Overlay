import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

export function StatusBar() {
  const { duration, sensorCoverage, isReady, chartData } = useTelemetryStore();
  const syncOffset = usePlaybackStore((s) => s.syncOffset);

  if (!isReady) return null;

  const sensorCount = Object.keys(sensorCoverage).length;
  const dataPointsCount = chartData.length;
  const samplingRate = duration > 0 ? Math.round(dataPointsCount / duration) : 0;

  // Compute dataset metrics on-the-fly
  let maxSpeed = 0;
  let maxGForce = 0;
  let maxHeartRate = 0;
  let maxAltitude = -Infinity;
  let minAltitude = Infinity;
  let hasAltitude = false;

  chartData.forEach((row) => {
    if (row.speed !== undefined && row.speed !== null && row.speed > maxSpeed) {
      maxSpeed = row.speed;
    }
    if (row.gForce !== undefined && row.gForce !== null && row.gForce > maxGForce) {
      maxGForce = row.gForce;
    }
    if (row.heartRate !== undefined && row.heartRate !== null && row.heartRate > maxHeartRate) {
      maxHeartRate = row.heartRate;
    }
    if (row.altitude !== undefined && row.altitude !== null) {
      hasAltitude = true;
      if (row.altitude > maxAltitude) maxAltitude = row.altitude;
      if (row.altitude < minAltitude) minAltitude = row.altitude;
    }
  });

  const elevationDiff = hasAltitude ? (maxAltitude - minAltitude) : 0;
  const formattedOffset = `${syncOffset >= 0 ? '+' : ''}${syncOffset.toFixed(2)} sec`;

  return (
    <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 px-4 py-1.5 text-[10px] uppercase font-mono tracking-wider text-[var(--t-text-muted)] opacity-60 border-t border-[var(--t-border)] bg-[var(--t-bg-alt)] select-none">
      <div className="flex items-center gap-1">
        <span>Sensors:</span>
        <span>{sensorCount}</span>
      </div>
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Data Points:</span>
        <span>{dataPointsCount.toLocaleString()}</span>
      </div>
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Rate:</span>
        <span>{samplingRate} Hz</span>
      </div>
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Duration:</span>
        <span>{Math.round(duration)} sec</span>
      </div>
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Max Speed:</span>
        <span>{maxSpeed.toFixed(1)} mph</span>
      </div>
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Max G<span className="normal-case">s</span>:</span>
        <span>{maxGForce.toFixed(2)} G</span>
      </div>
      {maxHeartRate > 0 && (
        <>
          <span>·</span>
          <div className="flex items-center gap-1">
            <span>Max HR:</span>
            <span>{Math.round(maxHeartRate)} bpm</span>
          </div>
        </>
      )}
      {hasAltitude && (
        <>
          <span>·</span>
          <div className="flex items-center gap-1">
            <span>Max Elev:</span>
            <span>{Math.round(maxAltitude)} ft</span>
          </div>
          <span>·</span>
          <div className="flex items-center gap-1">
            <span>Min Elev:</span>
            <span>{Math.round(minAltitude)} ft</span>
          </div>
          <span>·</span>
          <div className="flex items-center gap-1">
            <span>Elev Diff:</span>
            <span>{Math.round(elevationDiff)} ft</span>
          </div>
        </>
      )}
      <span>·</span>
      <div className="flex items-center gap-1">
        <span>Offset:</span>
        <span>{formattedOffset}</span>
      </div>
    </div>
  );
}
