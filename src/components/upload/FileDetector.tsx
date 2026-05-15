import { CheckCircle, Circle, AlertCircle } from 'lucide-react';
import type { DetectedFile, SensorType } from '@/lib/types';
import { REQUIRED_SENSORS, OPTIONAL_SENSORS } from '@/lib/file-detection';
import { cn } from '@/lib/utils';

interface Props {
  detectedFiles: DetectedFile[];
}

const SENSOR_LABELS: Record<SensorType, string> = {
  accelerometer: 'Accelerometer',
  location: 'GPS (Watch / Primary)',
  locationPhone: 'GPS (iPhone / Secondary)',
  barometer: 'Barometer',
  heartRate: 'Heart Rate',
  gyroscope: 'Gyroscope',
  orientation: 'Orientation',
  gravity: 'Gravity',
  microphone: 'Microphone',
  magnetometer: 'Magnetometer',
  metadata: 'Metadata',
};

function SensorRow({ sensor, found, required }: { sensor: SensorType; found: boolean; required: boolean }) {
  return (
    <div className={cn('flex items-center gap-2 text-sm py-1', found ? 'text-white/80' : required ? 'text-red-400' : 'text-white/30')}>
      {found ? (
        <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
      ) : required ? (
        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
      ) : (
        <Circle className="w-4 h-4 shrink-0" />
      )}
      <span>{SENSOR_LABELS[sensor]}</span>
      {required && !found && <span className="text-xs text-red-400 ml-auto">required</span>}
      {found && <span className="text-xs text-green-400/70 ml-auto">detected</span>}
    </div>
  );
}

export function FileDetector({ detectedFiles }: Props) {
  const foundSensors = new Set(detectedFiles.map((d) => d.sensor));

  return (
    <div className="glass-panel p-4 rounded-lg">
      <p className="text-xs text-white/50 uppercase tracking-wider mb-3">Sensor Files</p>
      <div className="space-y-0.5">
        {REQUIRED_SENSORS.map((s) => (
          <SensorRow key={s} sensor={s} found={foundSensors.has(s)} required={true} />
        ))}
        <div className="my-2 border-t border-white/10" />
        {OPTIONAL_SENSORS.map((s) => (
          <SensorRow key={s} sensor={s} found={foundSensors.has(s)} required={false} />
        ))}
      </div>
    </div>
  );
}
