import { create } from 'zustand';
import type { HUDWidget, MetricKey, WidgetAnchor, WidgetType } from '@/lib/types';
import { METRICS, DEFAULT_HUD_WIDGETS } from '@/lib/constants';
import { generateId } from '@/lib/utils';

interface HUDState {
  widgets: HUDWidget[];
  watermarkText: string;
  showTrackOverlay: boolean;
  trackOverlayAnchor: WidgetAnchor;
  valueAnimation: 'smooth' | 'bouncy';

  addWidget: (metric: MetricKey, type?: WidgetType, anchor?: WidgetAnchor) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, partial: Partial<HUDWidget>) => void;
  toggleWidget: (id: string) => void;
  setPreset: (preset: 'minimal' | 'full' | 'racing' | 'clear') => void;
  setWatermark: (text: string) => void;
  setTrackOverlay: (show: boolean) => void;
  setTrackOverlayAnchor: (anchor: WidgetAnchor) => void;
  setValueAnimation: (animation: 'smooth' | 'bouncy') => void;
}

function makeWidget(
  metric: MetricKey,
  type?: WidgetType,
  anchor?: WidgetAnchor,
): HUDWidget {
  const def = METRICS[metric];
  return {
    id: generateId(),
    metric,
    type: type ?? def.defaultWidgetType,
    anchor: anchor ?? 'top-left',
    visible: true,
    color: def.defaultColor,
    maxValue: def.defaultMax,
    autoMax: true,
    size: 'md',
  };
}

const PRESETS: Record<string, Array<{ metric: MetricKey; anchor: WidgetAnchor }>> = {
  minimal: [
    { metric: 'speed', anchor: 'top-left' },
    { metric: 'gForce', anchor: 'top-right' },
  ],
  full: [
    { metric: 'speed', anchor: 'top-left' },
    { metric: 'gForce', anchor: 'top-right' },
    { metric: 'altitude', anchor: 'bottom-left' },
    { metric: 'heartRate', anchor: 'bottom-right' },
    { metric: 'leanAngle', anchor: 'mid-left' },
    { metric: 'dbfs', anchor: 'bottom-center' },
  ],
  racing: [
    { metric: 'speed', anchor: 'top-left' },
    { metric: 'gForce', anchor: 'top-center' },
    { metric: 'leanAngle', anchor: 'top-right' },
    { metric: 'angularVelocity', anchor: 'mid-right' },
  ],
  clear: [],
};

export const useHUDStore = create<HUDState>((set) => ({
  widgets: DEFAULT_HUD_WIDGETS.map((w) => makeWidget(w.metric, undefined, w.anchor)),
  watermarkText: '',
  showTrackOverlay: false,
  trackOverlayAnchor: 'bottom-right',
  valueAnimation: 'smooth',

  addWidget: (metric, type, anchor) =>
    set((s) => ({
      widgets: [...s.widgets, makeWidget(metric, type, anchor ?? 'top-left')],
    })),

  removeWidget: (id) =>
    set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),

  updateWidget: (id, partial) =>
    set((s) => ({
      widgets: s.widgets.map((w) => (w.id === id ? { ...w, ...partial } : w)),
    })),

  toggleWidget: (id) =>
    set((s) => ({
      widgets: s.widgets.map((w) =>
        w.id === id ? { ...w, visible: !w.visible } : w,
      ),
    })),

  setPreset: (preset) => {
    const defs = PRESETS[preset] ?? [];
    set({ widgets: defs.map((d) => makeWidget(d.metric, undefined, d.anchor)) });
  },

  setWatermark: (watermarkText) => set({ watermarkText }),
  setTrackOverlay: (showTrackOverlay) => set({ showTrackOverlay }),
  setTrackOverlayAnchor: (trackOverlayAnchor) => set({ trackOverlayAnchor }),
  setValueAnimation: (valueAnimation) => set({ valueAnimation }),
}));
