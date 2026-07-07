import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { Activity, ShieldCheck, HelpCircle, HardDrive, Cpu } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DiagnosticsTab() {
  const { timeline, duration, sensorCoverage, isReady } = useTelemetryStore();
  const { syncOffset, syncPoint } = usePlaybackStore();
  const { projectName, projectId } = useProjectStore();

  const rowCount = timeline.length;
  const hz = duration > 0 ? (rowCount / duration).toFixed(1) : '0.0';

  // Human readable titles for sensors
  const sensorLabels: Record<string, string> = {
    gForce: 'G-Force Accelerometer',
    altitude: 'Barometric Altitude',
    speed: 'GPS Velocity Speed',
    heartRate: 'Biometric Heart Rate',
    leanAngle: 'IMU Tilt/Lean Angle',
    dbfs: 'Audio DBFS Volume',
    angularVelocity: 'IMU Angular Velocity',
    heading: 'Compass Gyro Heading'
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-white mb-1">Telemetry Sensor Diagnostics</h3>
        <p className="text-xxs text-white/40 leading-none">
          Verify parsed telemetry structure, database row coverage, and active filter parameters
        </p>
      </div>

      {!isReady ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-white/30 border border-dashed border-white/10 rounded-xl bg-white/1">
          <Activity className="w-10 h-10 mb-2 opacity-50 text-white/40" />
          <p className="text-xs font-semibold">No active telemetry loaded</p>
          <p className="text-[10px] mt-1">Upload telemetry logs first to view sensor diagnostics.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Timeline Summary Box */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white/3 border border-white/8 rounded-xl p-3.5 space-y-1">
              <span className="text-[10px] text-white/40 font-semibold block uppercase tracking-wider">Log Size</span>
              <span className="text-base font-bold text-white font-mono">{rowCount.toLocaleString()} <span className="text-xs font-normal text-white/50">rows</span></span>
            </div>
            <div className="bg-white/3 border border-white/8 rounded-xl p-3.5 space-y-1">
              <span className="text-[10px] text-white/40 font-semibold block uppercase tracking-wider">Log Duration</span>
              <span className="text-base font-bold text-white font-mono">{duration.toFixed(1)} <span className="text-xs font-normal text-white/50">s</span></span>
            </div>
            <div className="bg-white/3 border border-white/8 rounded-xl p-3.5 space-y-1">
              <span className="text-[10px] text-white/40 font-semibold block uppercase tracking-wider">Sample Rate</span>
              <span className="text-base font-bold text-white font-mono">{hz} <span className="text-xs font-normal text-white/50">Hz</span></span>
            </div>
          </div>

          {/* Sync status card */}
          <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                Active Synchronization Offset
              </h4>
              <span className="text-xs font-mono text-[var(--t-primary)] font-bold">
                {syncOffset > 0 ? `+${syncOffset.toFixed(2)}` : syncOffset.toFixed(2)}s
              </span>
            </div>
            <div className="text-[11px] text-white/60 space-y-1">
              <p><span className="text-white/30">Active Project:</span> <span className="text-white/80 font-semibold font-mono">{projectName}</span></p>
              <p><span className="text-white/30">Project UUID:</span> <span className="text-white/80 font-mono text-[10px]">{projectId || 'None'}</span></p>
              <p>
                <span className="text-white/30">Alignment Method:</span>{' '}
                <span className="text-white/80">
                  {syncPoint?.method ? `${syncPoint.method}` : syncOffset !== 0 ? 'Manual tuning' : 'Starting aligned (Default)'}
                </span>
              </p>
              {syncPoint?.label && (
                <p><span className="text-white/30">Match Node:</span> <span className="text-[var(--t-primary)] font-mono">{syncPoint.label}</span></p>
              )}
            </div>
          </div>

          {/* Sensor Coverage List */}
          <div className="space-y-3.5 text-left">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[var(--t-primary)]" />
              Parsed Sensor Columns Coverage
            </h4>
            <div className="space-y-3 bg-white/2 border border-white/5 p-4 rounded-xl">
              {Object.keys(sensorLabels).map((key) => {
                const coverage = sensorCoverage[key as keyof typeof sensorCoverage] ?? 0;
                const percentage = Math.round(coverage * 100);
                const hasCoverage = percentage > 0;

                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={cn("font-medium", hasCoverage ? "text-white/80" : "text-white/30")}>
                        {sensorLabels[key]}
                      </span>
                      <span className={cn("font-bold font-mono text-xxs", hasCoverage ? "text-[var(--t-primary)]" : "text-white/20")}>
                        {percentage}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden border border-white/5">
                      <div 
                        className={cn(
                          "h-full transition-all duration-500 rounded-full",
                          hasCoverage ? "bg-[var(--t-primary)]" : "bg-white/0"
                        )}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
