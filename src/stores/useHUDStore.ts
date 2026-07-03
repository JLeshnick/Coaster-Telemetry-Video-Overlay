import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HUDWidget, MetricKey, WidgetAnchor, WidgetType } from '@/lib/types';
import { METRICS, DEFAULT_HUD_WIDGETS } from '@/lib/constants';
import { generateId } from '@/lib/utils';

interface HUDState {
  widgets: HUDWidget[];
  watermarkText: string;
  valueAnimation: 'smooth' | 'bouncy';
  layoutMode: 'docked' | 'freeform' | 'grid';
  canvasWidth: number;
  canvasHeight: number;
  canvasBgColor: string;
  allowOutsideBounds: boolean;
  marginFillMode: 'color' | 'blur';

  addWidget: (metric: MetricKey, type?: WidgetType, anchor?: WidgetAnchor) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, partial: Partial<HUDWidget>) => void;
  toggleWidget: (id: string) => void;
  setPreset: (preset: 'minimal' | 'full' | 'racing' | 'clear') => void;
  setWatermark: (text: string) => void;
  setValueAnimation: (animation: 'smooth' | 'bouncy') => void;
  setLayoutMode: (mode: 'docked' | 'freeform' | 'grid') => void;
  setCanvasConfig: (config: { width?: number; height?: number; bgColor?: string; allowOutsideBounds?: boolean; marginFillMode?: 'color' | 'blur' }) => void;
  reset: () => void;
}

function makeWidget(
  metric: MetricKey,
  type?: WidgetType,
  anchor?: WidgetAnchor,
  canvasW = 1920,
  canvasH = 1080
): HUDWidget {
  const def = METRICS[metric] || METRICS['plot'];
  const resolvedAnchor = anchor ?? 'top-left';
  const [vPos, hPos] = resolvedAnchor.split('-');
  
  const PADDING = 120;
  
  let x = 0;
  if (hPos === 'left') x = PADDING;
  else if (hPos === 'center') x = canvasW / 2;
  else if (hPos === 'right') x = canvasW - PADDING;
  
  let y = 0;
  if (vPos === 'top') y = PADDING;
  else if (vPos === 'mid') y = canvasH / 2;
  else if (vPos === 'bottom') y = canvasH - PADDING;

  return {
    id: generateId(),
    metric,
    type: type ?? def.defaultWidgetType,
    anchor: resolvedAnchor,
    visible: true,
    color: def.defaultColor,
    maxValue: def.defaultMax,
    autoMax: true,
    size: 'md',
    precision: 1, // Default precision
    x,
    y,
    lockAspectRatio: true,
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
      valueAnimation: 'smooth',
      layoutMode: 'docked',
      canvasWidth: 1920,
      canvasHeight: 1080,
      canvasBgColor: 'transparent',

      allowOutsideBounds: false,
      marginFillMode: 'color',

      addWidget: (metric, type, anchor) =>
        set((s) => ({
          widgets: [...s.widgets, makeWidget(metric, type, anchor ?? 'top-left', s.canvasWidth, s.canvasHeight)],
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
        set((s) => ({ widgets: defs.map((d) => makeWidget(d.metric, undefined, d.anchor, s.canvasWidth, s.canvasHeight)) }));
      },

      setWatermark: (watermarkText) => set({ watermarkText }),
      setValueAnimation: (valueAnimation) => set({ valueAnimation }),
      setLayoutMode: (layoutMode) => set({ layoutMode }),
      setCanvasConfig: (config) =>
        set((s) => ({
          canvasWidth: config.width ?? s.canvasWidth,
          canvasHeight: config.height ?? s.canvasHeight,
          canvasBgColor: config.bgColor ?? s.canvasBgColor,
          allowOutsideBounds: config.allowOutsideBounds ?? s.allowOutsideBounds,
          marginFillMode: config.marginFillMode ?? s.marginFillMode,
        })),
      reset: () => set({
        widgets: DEFAULT_HUD_WIDGETS.map((w) => makeWidget(w.metric, undefined, w.anchor)),
        watermarkText: '',
        valueAnimation: 'smooth',
        layoutMode: 'docked',
        canvasWidth: 1920,
        canvasHeight: 1080,
        canvasBgColor: 'transparent',
        allowOutsideBounds: false,
        marginFillMode: 'color',
      }),
    }),
    {
      name: 'hud-storage',
    }
  )
);
