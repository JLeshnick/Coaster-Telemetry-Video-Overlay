import { useEffect, useState } from 'react';
import { CheckCircle, Circle, AlertCircle } from 'lucide-react';
import type { DetectedFile, SensorType } from '@/lib/types';
import { REQUIRED_SENSORS, OPTIONAL_SENSORS } from '@/lib/file-detection';
import { cn } from '@/lib/utils';

interface Props {
  detectedFiles: DetectedFile[];
}

const SENSOR_LABELS: Record<SensorType, string> = {
  accelerometer: 'G-Force / Accelerometer',
  location: 'GPS / Track Coordinates',
  locationPhone: 'GPS (iPhone / Secondary)',
  barometer: 'Barometer / Elevation',
  heartRate: 'Heart Rate',
  gyroscope: 'Gyroscope',
  orientation: 'Orientation / Bank Angle',
  gravity: 'Gravity',
  microphone: 'Microphone',
  magnetometer: 'Magnetometer',
  speed: 'Speed',
  bankAngle: 'Inversions / Bank Angle',
  jerk: 'Jerk',
  energy: 'Kinetic & Potential Energy',
  metadata: 'Metadata',
};

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function SensorRow({ sensor, fileItem, required }: { sensor: SensorType; fileItem?: DetectedFile; required: boolean }) {
  const [lines, setLines] = useState<number | null>(null);

  useEffect(() => {
    if (!fileItem) return;
    if (fileItem.rowCount !== undefined && fileItem.rowCount > 0) {
      setLines(fileItem.rowCount);
      return;
    }
    if (fileItem.file) {
      // Async line counting so we don't freeze the UI
      fileItem.file.text().then(text => {
        // Quick line count
        let count = 0;
        for (let i = 0; i < text.length; i++) {
          if (text[i] === '\n') count++;
        }
        setLines(count);
      }).catch(() => setLines(0));
    }
  }, [fileItem]);

  const found = !!fileItem;

  return (
    <div className={cn('flex items-center gap-2 text-sm py-1.5', found ? 'text-white/80' : required ? 'text-red-400' : 'text-white/30')}>
      {found ? (
        <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
      ) : required ? (
        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
      ) : (
        <Circle className="w-4 h-4 shrink-0" />
      )}
      <div className="flex-1 min-w-0 flex items-center justify-between">
        <span>{SENSOR_LABELS[sensor]}</span>
        {found && fileItem && (
          <span className="text-xs text-white/40 tabular-nums">
            {formatSize(fileItem.file.size)}
            {lines !== null ? ` · ${lines.toLocaleString()} pts` : ''}
          </span>
        )}
        {required && !found && <span className="text-xs text-red-400">required</span>}
      </div>
    </div>
  );
}

export function FileDetector({ detectedFiles }: Props) {
  const getFile = (sensor: SensorType) => detectedFiles.find(d => d.sensor === sensor);

  return (
    <div className="glass-panel p-4 rounded-lg">
      <p className="text-xs text-white/50 uppercase tracking-wider mb-3">Sensor Files</p>
      <div className="space-y-0.5">
        {REQUIRED_SENSORS.map((s) => (
          <SensorRow key={s} sensor={s} fileItem={getFile(s)} required={true} />
        ))}
        <div className="my-2 border-t border-white/10" />
        {OPTIONAL_SENSORS.map((s) => (
          <SensorRow key={s} sensor={s} fileItem={getFile(s)} required={false} />
        ))}
      </div>
    </div>
  );
}
