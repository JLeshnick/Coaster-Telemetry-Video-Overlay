import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HUDWidget, MetricKey, WidgetAnchor, WidgetType } from '@/lib/types';
import { METRICS, DEFAULT_HUD_WIDGETS } from '@/lib/constants';
import { generateId } from '@/lib/utils';

interface HUDState {
  widgets: HUDWidget[];
  watermarkText: string;
  showTrackOverlay: boolean;
  trackOverlayAnchor: WidgetAnchor;
  showPlotOverlay: boolean;
  valueAnimation: 'smooth' | 'bouncy';
  layoutMode: 'docked' | 'freeform';
  canvasWidth: number;
  canvasHeight: number;
  canvasBgColor: string;

  addWidget: (metric: MetricKey, type?: WidgetType, anchor?: WidgetAnchor) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, partial: Partial<HUDWidget>) => void;
  toggleWidget: (id: string) => void;
  setPreset: (preset: 'minimal' | 'full' | 'racing' | 'clear') => void;
  setWatermark: (text: string) => void;
  setTrackOverlay: (show: boolean) => void;
  setTrackOverlayAnchor: (anchor: WidgetAnchor) => void;
  setPlotOverlay: (show: boolean) => void;
  setValueAnimation: (animation: 'smooth' | 'bouncy') => void;
  setLayoutMode: (mode: 'docked' | 'freeform') => void;
  setCanvasConfig: (config: { width?: number; height?: number; bgColor?: string }) => void;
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
    precision: 1, // Default precision
    x: 0,
    y: 0,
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

export const useHUDStore = create<HUDState>()(
  persist(
    (set) => ({
      widgets: DEFAULT_HUD_WIDGETS.map((w) => makeWidget(w.metric, undefined, w.anchor)),
      watermarkText: '',
      showTrackOverlay: false,
      trackOverlayAnchor: 'bottom-right',
      showPlotOverlay: false,
      valueAnimation: 'smooth',
      layoutMode: 'docked',
      canvasWidth: 1920,
      canvasHeight: 1080,
      canvasBgColor: 'transparent',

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
      setPlotOverlay: (showPlotOverlay) => set({ showPlotOverlay }),
      setValueAnimation: (valueAnimation) => set({ valueAnimation }),
      setLayoutMode: (layoutMode) => set({ layoutMode }),
      setCanvasConfig: (config) =>
        set((s) => ({
          canvasWidth: config.width ?? s.canvasWidth,
          canvasHeight: config.height ?? s.canvasHeight,
          canvasBgColor: config.bgColor ?? s.canvasBgColor,
        })),
    }),
    {
      name: 'hud-storage',
    }
  )
);
