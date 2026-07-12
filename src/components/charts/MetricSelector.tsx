import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';

const CHART_METRICS: MetricKey[] = [
  'speed', 'gForce', 'altitude', 'heartRate', 'leanAngle', 'dbfs',
  'roll', 'pitch', 'yaw', 'heading',
  'lateralG', 'longitudinalG', 'verticalG', 'angularVelocity'
];

interface Props {
  visible: Set<MetricKey>;
  onChange: (metric: MetricKey, on: boolean) => void;
}

export function MetricSelector({ visible, onChange }: Props) {
  return (
    <div className="grid grid-cols-2 gap-x-1.5 gap-y-3 pr-1 overflow-x-hidden">
      {CHART_METRICS.map((key) => {
        const def = METRICS[key];
        return (
          <div key={key} className="flex items-center gap-1.5">
            <Switch
              id={`metric-${key}`}
              checked={visible.has(key)}
              onCheckedChange={(v) => onChange(key, v)}
              className="scale-75"
            />
            <Label
              htmlFor={`metric-${key}`}
              className="text-xs cursor-pointer font-medium"
              style={{ color: visible.has(key) ? def.defaultColor : 'var(--t-text-muted)' }}
            >
              {def.label}
            </Label>
          </div>
        );
      })}
    </div>
  );
}
