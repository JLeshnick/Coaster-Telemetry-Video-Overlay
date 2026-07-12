import { useState, useRef, useLayoutEffect } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useHUDStore } from '@/stores/useHUDStore';
import { useUIStore } from '@/stores/useUIStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { WidgetRow } from './WidgetRow';
import { CanvasConfig } from './CanvasConfig';
import { PresetBar } from './PresetBar';
import { WidgetThemePicker } from './WidgetThemePicker';

export function HUDConfigPanel() {
  const {
    widgets, addWidget, valueAnimation, setValueAnimation, layoutMode, moveWidgetToIndex, selectedWidgetId, selectionRevision
  } = useHUDStore();
  const { smoothWidgets, setSmoothWidgets } = useUIStore();
  const [addMetric, setAddMetric] = useState<MetricKey>('speed');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragFromGrip = useRef(false);

  // Refs map for each widget row div
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // When selectedWidgetId changes (e.g. user clicked widget on canvas),
  // scroll that row into view inside the sidebar scroll container.
  useLayoutEffect(() => {
    if (!selectedWidgetId) return;

    let raf1 = 0;
    let raf2 = 0;
    const timeouts: number[] = [];

    const scrollIntoView = () => {
      const rowEl = rowRefs.current.get(selectedWidgetId);
      if (!rowEl) return false;

      const scrollContainer = document.getElementById('hud-config-scroll-container');
      if (!scrollContainer) {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return true;
      }

      const padding = 16;
      const containerHeight = scrollContainer.clientHeight;
      const currentScroll = scrollContainer.scrollTop;

      const rowRect = rowEl.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      const offsetTop = rowRect.top - containerRect.top + currentScroll;
      const offsetBottom = offsetTop + rowRect.height;

      let targetScroll = currentScroll;

      if (offsetTop < currentScroll + padding) {
        targetScroll = Math.max(0, offsetTop - padding);
      } else if (offsetBottom > currentScroll + containerHeight - padding) {
        targetScroll = Math.max(0, offsetBottom - containerHeight + padding);
      }

      if (targetScroll !== currentScroll) {
        scrollContainer.scrollTop = targetScroll;
        if (typeof scrollContainer.scrollTo === 'function') {
          scrollContainer.scrollTo({ top: targetScroll, behavior: 'smooth' });
        }
      }

      return true;
    };

    const schedule = () => {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (!scrollIntoView()) {
            const retryId = window.setTimeout(scrollIntoView, 120);
            timeouts.push(retryId);
          }
        });
      });
      const delayedId = window.setTimeout(scrollIntoView, 240);
      timeouts.push(delayedId);
    };

    schedule();

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [selectionRevision, selectedWidgetId, widgets, layoutMode]);

  return (
    <div className="space-y-6">
      <CanvasConfig />

      <div className="space-y-6">
        <PresetBar />
        <WidgetThemePicker />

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

        {/* Active widgets list */}
        <div>
          <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Active Widgets</p>
          <div className="space-y-2">
            {widgets.length === 0 && (
              <p className="text-sm text-white/30 py-2">No widgets. Add one.</p>
            )}
            {widgets.map((w, i) => (
              <div
                key={w.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(w.id, el);
                  else rowRefs.current.delete(w.id);
                }}
                draggable
                onDragStart={(e) => {
                  if (!dragFromGrip.current) {
                    e.preventDefault();
                    return;
                  }
                  setDragIndex(i);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== i) moveWidgetToIndex(dragIndex, i);
                  setDragIndex(null);
                  dragFromGrip.current = false;
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  dragFromGrip.current = false;
                }}
                className={dragIndex === i ? 'opacity-50' : ''}
              >
                <WidgetRow
                  widget={w}
                  layoutMode={layoutMode}
                  index={i}
                  total={widgets.length}
                  onGripMouseDown={() => { dragFromGrip.current = true; }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Animation Style */}
        <div className="border-t border-white/10 pt-4">
          <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Value Animation Style</p>
          <div className="flex w-full bg-white/5 p-1 rounded-lg border border-white/5 gap-1">
            {(['smooth', 'bouncy'] as const).map((a) => {
              const active = valueAnimation === a;
              return (
                <button
                  key={a}
                  className={`flex-1 text-xs py-1.5 rounded-md transition-all border font-semibold capitalize cursor-pointer flex items-center justify-center ${
                    active
                      ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
                      : 'bg-transparent text-white/40 border-transparent hover:text-white/70 hover:bg-white/3'
                  }`}
                  onClick={() => setValueAnimation(a)}
                >
                  {a}
                </button>
              );
            })}
          </div>
        </div>

        {/* Telemetry Input */}
        <div className="border-t border-white/10 pt-4">
          <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Widget Telemetry Input</p>
          <div className="flex w-full bg-white/5 p-1 rounded-lg border border-white/5 gap-1">
            {([
              { id: false, label: 'Raw Data' },
              { id: true, label: 'Smoothed' }
            ] as const).map((opt) => {
              const active = smoothWidgets === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  className={`flex-1 text-xs py-1.5 rounded-md transition-all border font-semibold capitalize cursor-pointer flex items-center justify-center ${
                    active
                      ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
                      : 'bg-transparent text-white/40 border-transparent hover:text-white/70 hover:bg-white/3'
                  }`}
                  onClick={() => setSmoothWidgets(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
