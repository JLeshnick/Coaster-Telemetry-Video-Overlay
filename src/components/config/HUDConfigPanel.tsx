import { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS } from '@/lib/constants';
import { getAutoMax } from '@/lib/utils';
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
  'friction-circle': 'Friction Circle',
  'speed-bar': 'Speed Bar',
  plot: 'Telemetry Plot',
  'track-map': '2D Track Map',
};

export function HUDConfigPanel() {
  const {
    widgets, addWidget, removeWidget, updateWidget, toggleWidget, setPreset,
    valueAnimation, setValueAnimation, layoutMode, setLayoutMode,
    canvasWidth, canvasHeight, canvasBgColor, setCanvasConfig, allowOutsideBounds
  } = useHUDStore();
  const [addMetric, setAddMetric] = useState<MetricKey>('speed');

  return (
    <div className="space-y-6">
      {/* Layout Mode */}
      <div className="space-y-3">
        <p className="text-xs text-white/40 uppercase tracking-wider">Layout Mode</p>
        <div className="flex gap-2">
          {(['docked', 'freeform', 'grid'] as const).map((m) => (
            <Button
              key={m}
              variant="outline"
              size="sm"
              className={`border-white/20 bg-white/5 text-white/70 hover:text-white capitalize text-xs flex-1 ${
                layoutMode === m ? 'border-purple-500 text-purple-400 font-semibold bg-purple-500/10' : ''
              }`}
              onClick={() => setLayoutMode(m)}
            >
              {m}
            </Button>
          ))}
        </div>
        <div className="flex items-center justify-between mt-4 mb-2">
          <Label className="text-xs text-white/40 uppercase tracking-wider">Canvas Bounds</Label>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs text-white/70">Allow Outside Video</span>
            <input 
              type="checkbox" 
              checked={allowOutsideBounds} 
              onChange={(e) => setCanvasConfig({ allowOutsideBounds: e.target.checked })} 
              className="w-4 h-4 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0" 
            />
          </label>
        </div>

        {allowOutsideBounds && (
          <div className="grid grid-cols-2 gap-2 mt-2 p-3 bg-black/20 rounded-lg border border-white/5">
            <div>
              <Label className="text-[10px] text-white/50">Canvas Width</Label>
              <input
                type="number"
                className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={canvasWidth}
                onChange={(e) => setCanvasConfig({ width: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label className="text-[10px] text-white/50">Canvas Height</Label>
              <input
                type="number"
                className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
                value={canvasHeight}
                onChange={(e) => setCanvasConfig({ height: Number(e.target.value) })}
              />
            </div>
            <div className="col-span-2 mt-1">
              <Label className="text-[10px] text-white/50">Background Color</Label>
              <Select
                value={canvasBgColor}
                onValueChange={(v) => setCanvasConfig({ bgColor: v })}
              >
                <SelectTrigger className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
                  <SelectItem value="transparent">Transparent</SelectItem>
                  <SelectItem value="#000000">Solid Black</SelectItem>
                  <SelectItem value="#ffffff">Solid White</SelectItem>
                  <SelectItem value="#1a1a1a">Dark Gray</SelectItem>
                  <SelectItem value="rgba(0,0,0,0.5)">Semi-Transparent Black</SelectItem>
                  <SelectItem value="rgba(255,255,255,0.5)">Semi-Transparent White</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>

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
            if (!def) return null; // Skip rendering old invalid metrics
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
                        <label className="flex items-center gap-1 ml-2 cursor-pointer">
                          <input type="checkbox" checked={w.lockAspectRatio ?? true} onChange={(e) => updateWidget(w.id, { lockAspectRatio: e.target.checked })} className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0" />
                          <span className="text-[10px] text-white/50">Lock Ratio</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 items-center justify-between">
                  {w.type !== 'plot' && w.type !== 'track-map' ? (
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
                          className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0"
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
                </div>

                {w.type === 'plot' && (
                  <div className="flex flex-col gap-1 pt-2 border-t border-white/5">
                    <span className="text-[10px] text-white/50 uppercase">Plot Traces</span>
                    <div className="flex flex-wrap gap-2">
                      {['speed', 'gForce', 'altitude', 'heartRate', 'leanAngle', 'lateralG'].map(metric => (
                         <label key={metric} className="flex items-center gap-1 cursor-pointer">
                            <input
                               type="checkbox"
                               checked={(w.plotMetrics ?? ['speed', 'gForce', 'altitude']).includes(metric as MetricKey)}
                               onChange={(e) => {
                                  const current = w.plotMetrics ?? ['speed', 'gForce', 'altitude'];
                                  if (e.target.checked) {
                                     updateWidget(w.id, { plotMetrics: [...current, metric as MetricKey] });
                                  } else {
                                     updateWidget(w.id, { plotMetrics: current.filter(m => m !== metric) });
                                  }
                               }}
                               className="w-3.5 h-3.5 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0"
                            />
                            <span className="text-[10px] text-white/70">{METRICS[metric as MetricKey].label}</span>
                         </label>
                      ))}
                    </div>
                  </div>
                )}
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
                valueAnimation === a ? 'border-purple-500 text-purple-400 font-semibold bg-purple-500/10' : ''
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
