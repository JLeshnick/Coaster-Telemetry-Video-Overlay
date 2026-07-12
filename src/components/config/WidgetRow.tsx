import { Trash2, Eye, EyeOff, ChevronUp, ChevronDown, GripVertical } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS } from '@/lib/constants';
import { getAutoMax, getCompatibleWidgetTypes, cn } from '@/lib/utils';
import type { MetricKey, WidgetAnchor, WidgetType, HUDWidget } from '@/lib/types';

interface WidgetRowProps {
  widget: HUDWidget;
  layoutMode: 'docked' | 'freeform' | 'grid';
  index: number;
  total: number;
}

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
  'friction-circle': 'Friction Circle',
  'speed-bar': 'Speed Bar',
  plot: 'Telemetry Plot',
  'track-map': '2D Track Map',
  'label-card': 'Text Label Card',
  timer: 'Ride Timer',
  'compass-rose': 'Compass Rose',
  'g-meter-cluster': 'G-Meter Cluster',
  'ride-stats-card': 'Ride Stats Card',
  'timestamp-card': 'Timestamp/Date Card',
};

export function WidgetRow({ widget: w, layoutMode, index, total }: WidgetRowProps) {
  const { removeWidget, updateWidget, toggleWidget, reorderWidget, selectedWidgetId, setSelectedWidgetId } = useHUDStore();
  const def = METRICS[w.metric];
  if (!def) return null;

  const selected = selectedWidgetId === w.id;

  return (
    <div
      className={cn(
        'glass-panel rounded-lg p-2 space-y-2 border transition-colors cursor-pointer',
        selected ? 'border-[var(--t-primary)]/60 bg-[var(--t-btn-bg)]' : 'border-transparent'
      )}
      onClick={() => setSelectedWidgetId(w.id)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <GripVertical className="w-3.5 h-3.5 text-white/25 shrink-0 cursor-grab" aria-hidden />
          <label className="relative w-3.5 h-3.5 rounded-full border border-white/20 shrink-0 cursor-pointer overflow-hidden flex items-center justify-center shadow-sm hover:scale-105 transition-transform" style={{ background: w.color }} title="Change Color" onClick={(e) => e.stopPropagation()}>
            <input
              type="color"
              value={w.color}
              onChange={(e) => updateWidget(w.id, { color: e.target.value })}
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <span className="text-sm text-white font-medium truncate">{def.label}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => reorderWidget(w.id, 'up')}
            disabled={index === 0}
            className="text-white/40 hover:text-white transition-colors disabled:opacity-20 disabled:cursor-not-allowed"
            title="Bring forward (up)"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => reorderWidget(w.id, 'down')}
            disabled={index === total - 1}
            className="text-white/40 hover:text-white transition-colors disabled:opacity-20 disabled:cursor-not-allowed"
            title="Send back (down)"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => toggleWidget(w.id)} className="text-white/40 hover:text-white transition-colors" title="Toggle visibility">
            {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => removeWidget(w.id)} className="text-white/40 hover:text-red-400 transition-colors" title="Remove widget">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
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
            {getCompatibleWidgetTypes(w.metric).map((k) => (
              <SelectItem key={k} value={k}>{WIDGET_TYPE_LABELS[k] || k}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {layoutMode === 'docked' ? (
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
        ) : (
          <div className="flex flex-col gap-1 w-full">
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-white/50">X:</span>
              <input
                type="number"
                className="w-12 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={Math.round(w.x ?? 0)}
                onChange={(e) => updateWidget(w.id, { x: Number(e.target.value) })}
              />
              <span className="text-[10px] text-white/50">Y:</span>
              <input
                type="number"
                className="w-12 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={Math.round(w.y ?? 0)}
                onChange={(e) => updateWidget(w.id, { y: Number(e.target.value) })}
              />
            </div>
            <div className="flex items-center gap-1 mt-1">
              <span className="text-[10px] text-white/50">W:</span>
              <input
                type="number"
                className="w-12 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={w.width ?? (w.size === 'sm' ? 80 : w.size === 'lg' ? 140 : 100)}
                onChange={(e) => updateWidget(w.id, { width: Number(e.target.value) })}
              />
              <span className="text-[10px] text-white/50">H:</span>
              <input
                type="number"
                className="w-12 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={w.height ?? (w.size === 'sm' ? 80 : w.size === 'lg' ? 140 : 100)}
                onChange={(e) => updateWidget(w.id, { height: Number(e.target.value) })}
              />
              <label className="flex items-center gap-1 ml-2 cursor-pointer select-none">
                <input type="checkbox" checked={w.lockAspectRatio ?? true} onChange={(e) => updateWidget(w.id, { lockAspectRatio: e.target.checked })} className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 accent-[var(--t-primary)] focus:ring-0" />
                <span className="text-[10px] text-white/50">Lock Ratio</span>
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 items-center justify-between">
        {w.type !== 'plot' && w.type !== 'track-map' && w.type !== 'label-card' && w.type !== 'timestamp-card' && w.type !== 'timer' && w.type !== 'compass-rose' && w.type !== 'ride-stats-card' ? (
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className="text-xs text-white/40 shrink-0">Max:</span>
            <input
              type="number"
              className="w-14 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white disabled:opacity-50 min-w-0"
              value={w.autoMax ?? true ? getAutoMax(w.metric, def.defaultMax) : w.maxValue}
              disabled={w.autoMax ?? true}
              onChange={(e) => updateWidget(w.id, { maxValue: Number(e.target.value), autoMax: false })}
            />
            <label className="flex items-center gap-1 cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={w.autoMax ?? true}
                onChange={(e) => updateWidget(w.id, { autoMax: e.target.checked })}
                className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 accent-[var(--t-primary)] focus:ring-0"
              />
              <span className="text-[10px] text-white/50">Auto</span>
            </label>
          </div>
        ) : (
          <div className="flex-1" />
        )}
        
        <div className="flex items-center gap-1">
          <span className="text-xs text-white/40">Size:</span>
          <Select value={w.size} onValueChange={(v) => updateWidget(w.id, { size: v as 'sm' | 'md' | 'lg' })}>
            <SelectTrigger className="w-12 h-7 text-xs border-white/20 bg-white/5 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sm">S</SelectItem>
              <SelectItem value="md">M</SelectItem>
              <SelectItem value="lg">L</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {w.type !== 'label-card' && w.type !== 'timestamp-card' && w.type !== 'timer' && w.type !== 'ride-stats-card' && (
          <div className="flex items-center gap-1">
            <span className="text-xs text-white/40" title="Decimal Places">Dec:</span>
            <input
              type="number"
              min="0"
              max="3"
              className="w-10 h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
              value={w.precision ?? 1}
              onChange={(e) => updateWidget(w.id, { precision: Number(e.target.value) })}
            />
          </div>
        )}
      </div>

      {/* Widget Custom Colors tuning panel (shows when selected) */}
      {selected && (
        <div className="pt-3.5 border-t border-white/10 space-y-3 text-left font-sans" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-white/45 uppercase tracking-wider font-bold">Widget Theme Tuning</span>
            <button
              onClick={() => updateWidget(w.id, {
                color: def.defaultColor,
                fontColor: '#ffffff',
                bgColor: '#0a0a14',
                opacity: 0.88
              })}
              className="text-[10px] text-[var(--t-primary)] hover:underline cursor-pointer"
            >
              Reset to Defaults
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {/* Accent Color */}
            <div className="space-y-1">
              <span className="text-[10px] text-white/50 block">Accent</span>
              <div className="flex items-center gap-1.5">
                <label className="relative w-5 h-5 rounded border border-white/20 shrink-0 cursor-pointer overflow-hidden flex items-center justify-center shadow-sm">
                  <span className="absolute inset-0" style={{ background: w.color }} />
                  <input
                    type="color"
                    value={w.color}
                    onChange={(e) => updateWidget(w.id, { color: e.target.value })}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  maxLength={7}
                  className="w-full h-6 bg-white/5 border border-white/15 rounded px-1.5 text-[10px] text-white font-mono uppercase focus:outline-none focus:border-white/30"
                  value={w.color}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('#')) {
                      updateWidget(w.id, { color: val });
                    }
                  }}
                />
              </div>
            </div>

            {/* Font Color */}
            <div className="space-y-1">
              <span className="text-[10px] text-white/50 block">Font</span>
              <div className="flex items-center gap-1.5">
                <label className="relative w-5 h-5 rounded border border-white/20 shrink-0 cursor-pointer overflow-hidden flex items-center justify-center shadow-sm">
                  <span className="absolute inset-0" style={{ background: w.fontColor ?? '#ffffff' }} />
                  <input
                    type="color"
                    value={w.fontColor ?? '#ffffff'}
                    onChange={(e) => updateWidget(w.id, { fontColor: e.target.value })}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  maxLength={7}
                  className="w-full h-6 bg-white/5 border border-white/15 rounded px-1.5 text-[10px] text-white font-mono uppercase focus:outline-none focus:border-white/30"
                  value={w.fontColor ?? '#ffffff'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('#')) {
                      updateWidget(w.id, { fontColor: val });
                    }
                  }}
                />
              </div>
            </div>

            {/* Background Color */}
            <div className="space-y-1">
              <span className="text-[10px] text-white/50 block">Background</span>
              <div className="flex items-center gap-1.5">
                <label className="relative w-5 h-5 rounded border border-white/20 shrink-0 cursor-pointer overflow-hidden flex items-center justify-center shadow-sm">
                  <span className="absolute inset-0" style={{ background: w.bgColor ?? '#0a0a14' }} />
                  <input
                    type="color"
                    value={w.bgColor ?? '#0a0a14'}
                    onChange={(e) => updateWidget(w.id, { bgColor: e.target.value })}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  maxLength={7}
                  className="w-full h-6 bg-white/5 border border-white/15 rounded px-1.5 text-[10px] text-white font-mono uppercase focus:outline-none focus:border-white/30"
                  value={w.bgColor ?? '#0a0a14'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('#')) {
                      updateWidget(w.id, { bgColor: val });
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* Backplate Opacity Slider — hidden for sparkline since it uses canvas backplate */}
          {w.type !== 'sparkline' && (
            <div className="space-y-1.5" data-nodrag>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-white/55 font-semibold uppercase tracking-wider">
                  Background Opacity
                </span>
                <span className="text-[10px] font-mono font-bold text-white/70 tabular-nums">
                  {Math.round((w.opacity ?? 0.88) * 100)}%
                </span>
              </div>
              {/* Checkerboard behind the swatch so transparency is visible */}
              <div className="flex items-center gap-2">
                <div
                  className="w-5 h-5 rounded border border-white/20 shrink-0"
                  style={{
                    backgroundImage: 'linear-gradient(45deg, #555 25%, transparent 25%), linear-gradient(-45deg, #555 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #555 75%), linear-gradient(-45deg, transparent 75%, #555 75%)',
                    backgroundSize: '6px 6px',
                    backgroundPosition: '0 0, 0 3px, 3px -3px, -3px 0px',
                  }}
                >
                  <div
                    className="w-full h-full rounded"
                    style={{ background: w.bgColor ?? '#0a0a14', opacity: w.opacity ?? 0.88 }}
                  />
                </div>
                {/* Wrap in data-nodrag + stopPropagation so dragging the slider
                    doesn't trigger the HUDConfigPanel drag-to-reorder handler */}
                <div
                  className="flex-1"
                  data-nodrag
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="2"
                    className="w-full accent-[var(--t-primary)] h-1.5 rounded-lg cursor-pointer bg-white/10"
                    value={Math.round((w.opacity ?? 0.88) * 100)}
                    onChange={(e) => updateWidget(w.id, { opacity: Number(e.target.value) / 100 })}
                  />
                </div>
              </div>
              <div className="flex justify-between text-[9px] text-white/25 px-0.5">
                <span>Transparent</span>
                <span>Opaque</span>
              </div>
            </div>
          )}
        </div>
      )}

      {w.type === 'plot' && (
        <div className="flex flex-col gap-1 pt-2 border-t border-white/5">
          <span className="text-[10px] text-white/50 uppercase">Plot Traces</span>
          <div className="flex flex-wrap gap-x-2 gap-y-1.5 max-h-24 overflow-y-auto pr-1">
            {(Object.keys(METRICS) as MetricKey[])
              .filter(metric => !['plot', 'trackMap', 'label', 'timer'].includes(metric))
              .map(metric => (
                <label key={metric} className="flex items-center gap-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={(w.plotMetrics ?? ['speed', 'gForce', 'altitude']).includes(metric)}
                    onChange={(e) => {
                      const current = w.plotMetrics ?? ['speed', 'gForce', 'altitude'];
                      if (e.target.checked) {
                        updateWidget(w.id, { plotMetrics: [...current, metric] });
                      } else {
                        updateWidget(w.id, { plotMetrics: current.filter(m => m !== metric) });
                      }
                    }}
                    className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 accent-[var(--t-primary)] focus:ring-0"
                  />
                  <span className="text-[10px] text-white/70">{METRICS[metric].label}</span>
                </label>
            ))}
          </div>
        </div>
      )}

      {/* Sparkline window configuration controls */}
      {w.type === 'sparkline' && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/5 space-y-1">
          <span className="text-[10px] text-white/50 uppercase">Sparkline Window</span>
          <div
            className="flex items-center gap-3"
            data-nodrag
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <input
              type="range"
              min="2"
              max="60"
              step="1"
              className="w-full accent-[var(--t-primary)] h-1 rounded-lg cursor-pointer bg-white/10"
              value={w.sparklineWindowS ?? 10}
              onChange={(e) => updateWidget(w.id, { sparklineWindowS: Number(e.target.value) })}
            />
            <span className="text-[10px] text-white/70 font-mono w-10 text-right shrink-0">
              {w.sparklineWindowS ?? 10}s
            </span>
          </div>
          <span className="text-[9px] text-white/30 leading-normal">
            Control the duration of history data displayed in the sparkline trace.
          </span>
          {/* Centered playhead mode */}
          <label className="flex items-center gap-2 pt-1 cursor-pointer select-none" data-nodrag>
            <input
              type="checkbox"
              checked={w.sparklineCentered ?? false}
              onChange={(e) => updateWidget(w.id, { sparklineCentered: e.target.checked })}
              className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 accent-[var(--t-primary)] focus:ring-0 cursor-pointer"
            />
            <span className="text-[10px] text-white/70">Center playhead</span>
          </label>
          <span className="text-[9px] text-white/30 leading-normal">
            When enabled, the current time is shown in the middle of the trace with equal history on each side.
          </span>
        </div>
      )}

      {/* Label card text controls */}
      {w.type === 'label-card' && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/5">
          <span className="text-[10px] text-white/50 uppercase">Label Text</span>
          <input
            type="text"
            placeholder="Ride name or custom text..."
            className="w-full h-7 bg-white/5 border border-white/20 rounded px-2 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-white/40"
            value={w.labelText ?? ''}
            onChange={(e) => updateWidget(w.id, { labelText: e.target.value })}
          />
          <input
            type="text"
            placeholder="Subtext (optional)..."
            className="w-full h-7 bg-white/5 border border-white/20 rounded px-2 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-white/40"
            value={w.labelSubtext ?? ''}
            onChange={(e) => updateWidget(w.id, { labelSubtext: e.target.value })}
          />
        </div>
      )}

      {/* Timer direction controls */}
      {w.type === 'timer' && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/5">
          <span className="text-[10px] text-white/50 uppercase">Timer Direction</span>
          <div className="flex gap-2">
            {(['up', 'down'] as const).map((dir) => (
              <button
                key={dir}
                className={`flex-1 h-7 rounded text-xs font-semibold border transition-all ${
                  (w.timerDirection ?? 'up') === dir
                    ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/15 text-[var(--t-primary)]'
                    : 'border-white/15 bg-white/5 text-white/50 hover:text-white hover:border-white/30'
                }`}
                onClick={() => updateWidget(w.id, { timerDirection: dir })}
              >
                {dir === 'up' ? '▲ Count Up' : '▼ Count Down'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Timestamp configuration controls */}
      {w.type === 'timestamp-card' && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-white/5 space-y-2">
          {/* Optional Label (Subtext) */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-white/50 uppercase">Subtext Label (Optional)</span>
            <input
              type="text"
              placeholder="Leave blank for no label..."
              className="w-full h-7 bg-white/5 border border-white/20 rounded px-2 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-white/40"
              value={w.labelSubtext ?? ''}
              onChange={(e) => updateWidget(w.id, { labelSubtext: e.target.value })}
            />
          </div>

          {/* Mode Selection */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-white/50 uppercase">Timestamp Mode</span>
            <div className="flex gap-2">
              {(['dynamic', 'static'] as const).map((mode) => (
                <button
                  key={mode}
                  className={`flex-1 h-7 rounded text-xs font-semibold border transition-all ${
                    (w.timestampType ?? 'dynamic') === mode
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/15 text-[var(--t-primary)]'
                      : 'border-white/15 bg-white/5 text-white/50 hover:text-white hover:border-white/30'
                  }`}
                  onClick={() => updateWidget(w.id, { timestampType: mode })}
                >
                  {mode === 'dynamic' ? 'Dynamic' : 'Static'}
                </button>
              ))}
            </div>
          </div>

          {/* Timezone Display */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-white/50 uppercase">Timezone</span>
            <div className="flex gap-2">
              {(['local', 'utc'] as const).map((tz) => (
                <button
                  key={tz}
                  className={`flex-1 h-7 rounded text-xs font-semibold border transition-all ${
                    (w.timestampTimezone ?? 'local') === tz
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/15 text-[var(--t-primary)]'
                      : 'border-white/15 bg-white/5 text-white/50 hover:text-white hover:border-white/30'
                  }`}
                  onClick={() => updateWidget(w.id, { timestampTimezone: tz })}
                >
                  {tz === 'local' ? 'Local Time' : 'UTC'}
                </button>
              ))}
            </div>
          </div>

          {/* Format selection */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-white/50 uppercase">Format Preset</span>
            <Select 
              value={w.timestampFormat ?? 'MM/DD/YYYY HH:mm:ss'} 
              onValueChange={(v) => updateWidget(w.id, { timestampFormat: v })}
            >
              <SelectTrigger className="w-full h-7 text-xs border-white/20 bg-white/5 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MM/DD/YYYY HH:mm:ss">MM/DD/YYYY HH:mm:ss (24h)</SelectItem>
                <SelectItem value="MM/DD/YYYY hh:mm:ss a">MM/DD/YYYY hh:mm:ss a (12h)</SelectItem>
                <SelectItem value="MM/DD/YYYY hh:mm:ss a Z">MM/DD/YYYY hh:mm:ss a Z (with Timezone)</SelectItem>
                <SelectItem value="DD/MM/YYYY HH:mm:ss Z">DD/MM/YYYY HH:mm:ss Z</SelectItem>
                <SelectItem value="YYYY-MM-DD HH:mm:ss">YYYY-MM-DD HH:mm:ss</SelectItem>
                <SelectItem value="HH:mm:ss">HH:mm:ss (Time Only)</SelectItem>
                <SelectItem value="hh:mm:ss a Z">hh:mm:ss a Z</SelectItem>
                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (Date Only)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Custom format string */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-white/50 uppercase">Custom Format String</span>
            <input
              type="text"
              placeholder="e.g. YYYY/MM/DD HH:mm:ss a Z"
              className="w-full h-7 bg-white/5 border border-white/20 rounded px-2 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-white/40 font-mono"
              value={w.timestampFormat ?? ''}
              onChange={(e) => updateWidget(w.id, { timestampFormat: e.target.value })}
            />
            <span className="text-[9px] text-white/30 leading-normal mt-0.5">
              Tokens: YYYY (year), YY (2-digit), MM (month), DD (day), HH (24h), hh (12h), mm (min), ss (sec), a (AM/PM), Z (timezone)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
