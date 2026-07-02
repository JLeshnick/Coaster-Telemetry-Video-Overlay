import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { WidgetRow } from './WidgetRow';
import { CanvasConfig } from './CanvasConfig';
import { PresetBar } from './PresetBar';

export function HUDConfigPanel() {
  const {
    widgets, addWidget, valueAnimation, setValueAnimation, layoutMode
  } = useHUDStore();
  const [addMetric, setAddMetric] = useState<MetricKey>('speed');

  return (
    <div className="space-y-6">
      {/* Canvas configuration options */}
      <CanvasConfig />

      {/* Preset selection bar */}
      <PresetBar />

      {/* Active widgets list */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Active Widgets</p>
        <div className="space-y-2">
          {widgets.length === 0 && (
            <p className="text-sm text-white/30 py-2">No widgets. Add one below.</p>
          )}
          {widgets.map((w) => (
            <WidgetRow key={w.id} widget={w} layoutMode={layoutMode} />
          ))}
        </div>
      </div>

      {/* Add widget dropdown */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Add Widget</p>
        <div className="flex gap-2">
          <Select value={addMetric} onValueChange={(v) => setAddMetric(v as MetricKey)}>
            <SelectTrigger className="flex-1 h-8 text-sm border-white/20 bg-white/5 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(METRICS).map((m) => (
                <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="h-8 bg-white/10 hover:bg-white/20 text-white border border-white/20"
            onClick={() => addWidget(addMetric)}
          >
            <Plus className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Animation Style */}
      <div className="border-t border-white/10 pt-4">
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Value Animation Style</p>
        <div className="flex gap-2">
          {(['smooth', 'bouncy'] as const).map((a) => (
            <Button
              key={a}
              variant="outline"
              size="sm"
              className={`border-white/20 bg-white/5 text-white/70 hover:text-white capitalize text-xs flex-1 ${
                valueAnimation === a ? 'border-[var(--t-primary)] text-[var(--t-primary)] font-semibold bg-[var(--t-btn-bg)]' : ''
              }`}
              onClick={() => setValueAnimation(a)}
            >
              {a}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
