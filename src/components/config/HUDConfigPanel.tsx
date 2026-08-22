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
  const scrollAttemptRef = useRef<number | null>(null);
  const retryTimeoutRef = useRef<number | null>(null);

  // When selectedWidgetId changes (e.g. user clicked widget on canvas),
  // scroll that row into view inside the sidebar scroll container.
  useLayoutEffect(() => {
    if (!selectedWidgetId) return;

    const ensureVisible = () => {
      const rowEl = rowRefs.current.get(selectedWidgetId);
      if (!rowEl) return false;

      const scrollContainer =
        (rowEl.closest('#hud-config-scroll-container') as HTMLDivElement | null) ??
        (document.getElementById('hud-config-scroll-container') as HTMLDivElement | null);

      if (!scrollContainer) return false;

      const padding = 16;
      const containerRect = scrollContainer.getBoundingClientRect();
      const rowRect = rowEl.getBoundingClientRect();
      const rowTop = rowRect.top - containerRect.top + scrollContainer.scrollTop;
      const rowBottom = rowTop + rowRect.height;
      const viewTop = scrollContainer.scrollTop + padding;
      const viewBottom = scrollContainer.scrollTop + scrollContainer.clientHeight - padding;

      if (rowTop >= viewTop && rowBottom <= viewBottom) {
        return true;
      }

      let target = scrollContainer.scrollTop;
      if (rowTop < viewTop) {
        target = rowTop - padding;
      } else if (rowBottom > viewBottom) {
        target = rowBottom - scrollContainer.clientHeight + padding;
      }

      scrollContainer.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
      return true;
    };

    let cancelled = false;
    let attempts = 0;

    const run = () => {
      if (cancelled) return;
      attempts += 1;
      const didScroll = ensureVisible();
      if (!didScroll && attempts < 10) {
        scrollAttemptRef.current = requestAnimationFrame(run);
      }
    };

    run();

    retryTimeoutRef.current = window.setTimeout(() => {
      attempts = 0;
      run();
    }, 320);

    return () => {
      cancelled = true;
      if (scrollAttemptRef.current !== null) {
        cancelAnimationFrame(scrollAttemptRef.current);
        scrollAttemptRef.current = null;
      }
      if (retryTimeoutRef.current !== null) {
        window.clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [selectionRevision, selectedWidgetId]);

  return (
    <div className="space-y-5 text-left">
      <CanvasConfig />

      {/* Add widget */}
      <div className="pt-2 border-t" style={{ borderColor: 'var(--t-border)' }}>
        <label className="block mb-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
          Add New Widget
        </label>
        <div className="flex gap-2">
          <Select value={addMetric} onValueChange={(v) => setAddMetric(v as MetricKey)}>
            <SelectTrigger className="flex-1 h-9 text-xs border rounded-md bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
              {Object.values(METRICS).map((m) => (
                <SelectItem key={m.key} value={m.key}>{m.label} ({m.unit || 'Graphic'})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="h-9 px-3 bg-[var(--t-primary)] text-[var(--t-on-primary)] hover:opacity-90 font-semibold cursor-pointer"
            onClick={() => addWidget(addMetric)}
          >
            <Plus className="w-4 h-4 mr-1" />
            <span>Add</span>
          </Button>
        </div>
      </div>

      {/* Preset HUD Layouts */}
      <div className="pt-2 border-t" style={{ borderColor: 'var(--t-border)' }}>
        <PresetBar />
      </div>

      {/* Active widgets list */}
      <div className="pt-2 border-t" style={{ borderColor: 'var(--t-border)' }}>
        <div className="flex items-center justify-between mb-2">
          <label className="text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
            Active Widgets ({widgets.length})
          </label>
        </div>
        <div className="space-y-2">
          {widgets.length === 0 && (
            <p className="text-xs text-[var(--t-text-muted)] py-4 text-center border border-dashed rounded-lg" style={{ borderColor: 'var(--t-border)' }}>
              No active widgets on canvas. Choose a metric above and click "Add".
            </p>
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
      <div className="border-t pt-3" style={{ borderColor: 'var(--t-border)' }}>
        <label className="block mb-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
          Value Animation Style
        </label>
        <div className="flex w-full bg-[var(--t-bg-alt)] p-1 rounded-lg border gap-1" style={{ borderColor: 'var(--t-border)' }}>
          {(['smooth', 'bouncy'] as const).map((a) => {
            const active = valueAnimation === a;
            return (
              <button
                key={a}
                className={`flex-1 text-xs py-1.5 rounded-md transition-all border font-semibold capitalize cursor-pointer flex items-center justify-center ${
                  active
                    ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                    : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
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
      <div className="border-t pt-3" style={{ borderColor: 'var(--t-border)' }}>
        <label className="block mb-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
          Widget Telemetry Input
        </label>
        <div className="flex w-full bg-[var(--t-bg-alt)] p-1 rounded-lg border gap-1" style={{ borderColor: 'var(--t-border)' }}>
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
                    ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                    : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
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
  );
}
