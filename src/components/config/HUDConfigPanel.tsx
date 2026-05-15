import { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey, WidgetAnchor, WidgetType } from '@/lib/types';

const ANCHOR_LABELS: Record<WidgetAnchor, string> = {
  'top-left': 'Top Left', 'top-center': 'Top Center', 'top-right': 'Top Right',
  'mid-left': 'Mid Left', 'mid-center': 'Mid Center', 'mid-right': 'Mid Right',
  'bottom-left': 'Bot Left', 'bottom-center': 'Bot Center', 'bottom-right': 'Bot Right',
};

const WIDGET_TYPE_LABELS: Record<WidgetType, string> = {
  gauge: 'Circular Gauge',
  readout: 'Numeric Readout',
  sparkline: 'Sparkline',
  orientation: 'Artificial Horizon',
};

export function HUDConfigPanel() {
  const { widgets, addWidget, removeWidget, updateWidget, toggleWidget, setPreset } = useHUDStore();
  const [addMetric, setAddMetric] = useState<MetricKey>('speed');

  return (
    <div className="space-y-4">
      {/* Presets */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Presets</p>
        <div className="flex flex-wrap gap-2">
          {(['minimal', 'full', 'racing', 'clear'] as const).map((p) => (
            <Button key={p} variant="outline" size="sm"
              className="border-white/20 bg-white/5 text-white/70 hover:text-white capitalize text-xs"
              onClick={() => setPreset(p)}>
              {p}
            </Button>
          ))}
        </div>
      </div>

      {/* Active widgets */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Active Widgets</p>
        <div className="space-y-2">
          {widgets.length === 0 && (
            <p className="text-sm text-white/30 py-2">No widgets. Add one below.</p>
          )}
          {widgets.map((w) => {
            const def = METRICS[w.metric];
            return (
              <div key={w.id} className="glass-panel rounded-lg p-2 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: w.color }} />
                  <span className="text-sm text-white flex-1">{def.label}</span>
                  <button onClick={() => toggleWidget(w.id)} className="text-white/40 hover:text-white transition-colors">
                    {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => removeWidget(w.id)} className="text-white/40 hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex gap-2">
                  <Select
                    value={w.type}
                    onValueChange={(v) => updateWidget(w.id, { type: v as WidgetType })}
                  >
                    <SelectTrigger className="flex-1 h-7 text-xs border-white/20 bg-white/5 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(WIDGET_TYPE_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={w.anchor}
                    onValueChange={(v) => updateWidget(w.id, { anchor: v as WidgetAnchor })}
                  >
                    <SelectTrigger className="flex-1 h-7 text-xs border-white/20 bg-white/5 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(ANCHOR_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2 items-center">
                  <span className="text-xs text-white/40">Max:</span>
                  <input
                    type="number"
                    className="w-20 h-7 bg-white/5 border border-white/20 rounded px-2 text-xs text-white"
                    value={w.maxValue}
                    onChange={(e) => updateWidget(w.id, { maxValue: Number(e.target.value) })}
                  />
                  <span className="text-xs text-white/40">Size:</span>
                  <Select value={w.size} onValueChange={(v) => updateWidget(w.id, { size: v as 'sm' | 'md' | 'lg' })}>
                    <SelectTrigger className="w-16 h-7 text-xs border-white/20 bg-white/5 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sm">S</SelectItem>
                      <SelectItem value="md">M</SelectItem>
                      <SelectItem value="lg">L</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add widget */}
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
    </div>
  );
}
