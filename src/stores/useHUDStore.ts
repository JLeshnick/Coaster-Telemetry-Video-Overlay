import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HUDWidget, MetricKey, WidgetAnchor, WidgetType } from '@/lib/types';
import { METRICS, DEFAULT_HUD_WIDGETS } from '@/lib/constants';
import { generateId, getWidgetDefaultSizes } from '@/lib/utils';

/** Full editor snapshot captured for undo/redo — covers widgets AND canvas/layout config. */
interface EditorSnapshot {
  widgets: HUDWidget[];
  layoutMode: 'docked' | 'freeform' | 'grid';
  splitScreen: 'none' | 'right' | 'bottom';
  canvasWidth: number;
  canvasHeight: number;
  canvasBgColor: string;
  allowOutsideBounds: boolean;
  marginFillMode: 'color' | 'blur';
}

interface HUDState {
  widgets: HUDWidget[];
  watermarkText: string;
  valueAnimation: 'smooth' | 'bouncy';
  layoutMode: 'docked' | 'freeform' | 'grid';
  splitScreen: 'none' | 'right' | 'bottom';
  canvasWidth: number;
  canvasHeight: number;
  canvasBgColor: string;
  allowOutsideBounds: boolean;
  marginFillMode: 'color' | 'blur';

  /** Currently-selected widget in the editor (non-persisted). */
  selectedWidgetId: string | null;
  selectionRevision: number;

  history: EditorSnapshot[];
  future: EditorSnapshot[];
  pushStateToHistory: (customWidgets?: HUDWidget[]) => void;
  undo: () => void;
  redo: () => void;

  addWidget: (metric: MetricKey, type?: WidgetType, anchor?: WidgetAnchor) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, partial: Partial<HUDWidget>) => void;
  toggleWidget: (id: string) => void;
  reorderWidget: (id: string, direction: 'up' | 'down') => void;
  moveWidgetToIndex: (fromIndex: number, toIndex: number) => void;
  setSelectedWidgetId: (id: string | null) => void;
  setPreset: (preset: 'minimal' | 'full' | 'racing' | 'clear') => void;
  setWatermark: (text: string) => void;
  setValueAnimation: (animation: 'smooth' | 'bouncy') => void;
  setLayoutMode: (mode: 'docked' | 'freeform' | 'grid') => void;
  setSplitScreen: (splitScreen: 'none' | 'right' | 'bottom') => void;
  setCanvasConfig: (config: { width?: number; height?: number; bgColor?: string; allowOutsideBounds?: boolean; marginFillMode?: 'color' | 'blur' }) => void;
  reset: () => void;
}

/**
 * Coalescing token for rapid updateWidget calls (color picker drag, slider scrub):
 * the first change in a burst pushes one history entry; subsequent changes to the
 * same widget+fields within the window reuse it, so one logical edit == one undo.
 */
let coalesceToken: string | null = null;
let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
const COALESCE_MS = 600;

function makeWidget(
  metric: MetricKey,
  type?: WidgetType,
  anchor?: WidgetAnchor,
  canvasW = 1920,
  canvasH = 1080
): HUDWidget {
  const def = METRICS[metric] || METRICS['plot'];
  const resolvedAnchor = anchor ?? 'top-left';
  const resolvedType = type ?? def.defaultWidgetType;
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

  const defaultDims = getWidgetDefaultSizes(resolvedType, 'md');

  return {
    id: generateId(),
    metric,
    type: resolvedType,
    anchor: resolvedAnchor,
    visible: true,
    color: def.defaultColor,
    maxValue: def.defaultMax,
    autoMax: true,
    size: 'md',
    precision: 1, // Default precision
    x,
    y,
    width: Math.round(defaultDims.width * 2.4),
    height: Math.round(defaultDims.height * 2.4),
    lockAspectRatio: true,
    fontColor: '#ffffff',
    bgColor: '#0a0a14',
    opacity: 0.88,
    ...(metric === 'timestamp' ? {
      timestampFormat: 'MM/DD/YYYY HH:mm:ss',
      timestampType: 'dynamic',
      timestampTimezone: 'local',
      labelSubtext: ''
    } : {})
  };
}

function clampWidgetPosition(
  w: HUDWidget,
  canvasWidth: number,
  canvasHeight: number,
  allowOutsideBounds: boolean
): HUDWidget {
  if (allowOutsideBounds) return w;
  const x = Math.max(0, Math.min(canvasWidth, w.x ?? 0));
  const y = Math.max(0, Math.min(canvasHeight, w.y ?? 0));
  return { ...w, x, y };
}

/** Capture the undoable editor state from a store slice. */
function snapshotOf(s: HUDState, widgets?: HUDWidget[]): EditorSnapshot {
  return {
    widgets: widgets ?? s.widgets,
    layoutMode: s.layoutMode,
    splitScreen: s.splitScreen,
    canvasWidth: s.canvasWidth,
    canvasHeight: s.canvasHeight,
    canvasBgColor: s.canvasBgColor,
    allowOutsideBounds: s.allowOutsideBounds,
    marginFillMode: s.marginFillMode,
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
    (set, _get) => ({
      widgets: DEFAULT_HUD_WIDGETS.map((w) => makeWidget(w.metric, undefined, w.anchor)),
      watermarkText: '',
      valueAnimation: 'smooth',
      layoutMode: 'docked',
      splitScreen: 'none',
      canvasWidth: 1920,
      canvasHeight: 1080,
      canvasBgColor: 'transparent',
      allowOutsideBounds: false,
      marginFillMode: 'color',

      selectedWidgetId: null,
      selectionRevision: 0,

      history: [],
      future: [],

      pushStateToHistory: (customWidgets) =>
        set((s) => {
          const newHistory = [...s.history, snapshotOf(s, customWidgets)].slice(-30);
          return { history: newHistory, future: [] };
        }),

      undo: () =>
        set((s) => {
          if (s.history.length === 0) return {};
          const previous = s.history[s.history.length - 1];
          const newHistory = s.history.slice(0, -1);
          return {
            ...previous,
            history: newHistory,
            future: [snapshotOf(s), ...s.future],
          };
        }),

      redo: () =>
        set((s) => {
          if (s.future.length === 0) return {};
          const next = s.future[0];
          const newFuture = s.future.slice(1);
          return {
            ...next,
            history: [...s.history, snapshotOf(s)],
            future: newFuture,
          };
        }),

      addWidget: (metric, type, anchor) =>
        set((s) => {
          const defaultAnchor = s.layoutMode === 'docked' ? 'top-left' : 'mid-center';
          const w = makeWidget(metric, type, anchor ?? defaultAnchor, s.canvasWidth, s.canvasHeight);
          const clamped = clampWidgetPosition(w, s.canvasWidth, s.canvasHeight, s.allowOutsideBounds);
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return {
            widgets: [...s.widgets, clamped],
            selectedWidgetId: clamped.id,
            selectionRevision: s.selectionRevision + 1,
            history: newHistory,
            future: [],
          };
        }),

      removeWidget: (id) =>
        set((s) => {
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return {
            widgets: s.widgets.filter((w) => w.id !== id),
            selectedWidgetId: s.selectedWidgetId === id ? null : s.selectedWidgetId,
            selectionRevision: s.selectionRevision + 1,
            history: newHistory,
            future: [],
          };
        }),

      updateWidget: (id, partial) =>
        set((s) => {
          // Coalesce rapid edits to the same widget+fields into one undo entry.
          const token = `${id}:${Object.keys(partial).sort().join(',')}`;
          let history = s.history;
          if (coalesceToken !== token) {
            history = [...s.history, snapshotOf(s)].slice(-30);
          }
          coalesceToken = token;
          if (coalesceTimer) clearTimeout(coalesceTimer);
          coalesceTimer = setTimeout(() => { coalesceToken = null; }, COALESCE_MS);
          return {
            widgets: s.widgets.map((w) => {
              if (w.id !== id) return w;
              const updated = { ...w, ...partial };
              return clampWidgetPosition(updated, s.canvasWidth, s.canvasHeight, s.allowOutsideBounds);
            }),
            history,
            future: [],
          };
        }),

      toggleWidget: (id) =>
        set((s) => {
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return {
            widgets: s.widgets.map((w) =>
              w.id === id ? { ...w, visible: !w.visible } : w,
            ),
            history: newHistory,
            future: [],
          };
        }),

      reorderWidget: (id, direction) =>
        set((s) => {
          const idx = s.widgets.findIndex((w) => w.id === id);
          if (idx === -1) return {};
          const target = direction === 'up' ? idx - 1 : idx + 1;
          if (target < 0 || target >= s.widgets.length) return {};
          const newWidgets = [...s.widgets];
          [newWidgets[idx], newWidgets[target]] = [newWidgets[target], newWidgets[idx]];
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return { widgets: newWidgets, history: newHistory, future: [] };
        }),

      moveWidgetToIndex: (fromIndex, toIndex) =>
        set((s) => {
          if (
            fromIndex === toIndex ||
            fromIndex < 0 || toIndex < 0 ||
            fromIndex >= s.widgets.length || toIndex >= s.widgets.length
          ) return {};
          const newWidgets = [...s.widgets];
          const [moved] = newWidgets.splice(fromIndex, 1);
          newWidgets.splice(toIndex, 0, moved);
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return { widgets: newWidgets, history: newHistory, future: [] };
        }),

      setSelectedWidgetId: (selectedWidgetId) =>
        set((s) => ({
          selectedWidgetId,
          selectionRevision: s.selectionRevision + 1,
        })),

      setPreset: (preset) => {
        const defs = PRESETS[preset] ?? [];
        set((s) => {
          const newWidgets = defs.map((d) => {
            const w = makeWidget(d.metric, undefined, d.anchor, s.canvasWidth, s.canvasHeight);
            return clampWidgetPosition(w, s.canvasWidth, s.canvasHeight, s.allowOutsideBounds);
          });
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return {
            widgets: newWidgets,
            selectedWidgetId: null,
            selectionRevision: s.selectionRevision + 1,
            history: newHistory,
            future: [],
          };
        });
      },

      setWatermark: (watermarkText) => set({ watermarkText }),
      setValueAnimation: (valueAnimation) => set({ valueAnimation }),
      setLayoutMode: (layoutMode) =>
        set((s) => {
          if (layoutMode === s.layoutMode) return {};
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return { layoutMode, history: newHistory, future: [] };
        }),
      setSplitScreen: (splitScreen) =>
        set((s) => {
          if (splitScreen === s.splitScreen) return {};
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return { splitScreen, history: newHistory, future: [] };
        }),
      setCanvasConfig: (config) =>
        set((s) => {
          const newAllowOutside = config.allowOutsideBounds ?? s.allowOutsideBounds;
          const canvasW = config.width ?? s.canvasWidth;
          const canvasH = config.height ?? s.canvasHeight;
          const newWidgets = s.widgets.map(w =>
            clampWidgetPosition(w, canvasW, canvasH, newAllowOutside)
          );
          const newHistory = [...s.history, snapshotOf(s)].slice(-30);
          return {
            canvasWidth: canvasW,
            canvasHeight: canvasH,
            canvasBgColor: config.bgColor ?? s.canvasBgColor,
            allowOutsideBounds: newAllowOutside,
            marginFillMode: config.marginFillMode ?? s.marginFillMode,
            widgets: newWidgets,
            history: newHistory,
            future: [],
          };
        }),
      reset: () => set({
        widgets: DEFAULT_HUD_WIDGETS.map((w) => {
          const widget = makeWidget(w.metric, undefined, w.anchor);
          return clampWidgetPosition(widget, 1920, 1080, false);
        }),
        watermarkText: '',
        valueAnimation: 'smooth',
        layoutMode: 'docked',
        splitScreen: 'none',
        canvasWidth: 1920,
        canvasHeight: 1080,
        canvasBgColor: 'transparent',
        allowOutsideBounds: false,
        marginFillMode: 'color',
        selectedWidgetId: null,
        selectionRevision: 0,
        history: [],
        future: [],
      }),
    }),
    {
      name: 'hud-storage',
      partialize: (state) => ({
        widgets: state.widgets,
        watermarkText: state.watermarkText,
        valueAnimation: state.valueAnimation,
        layoutMode: state.layoutMode,
        splitScreen: state.splitScreen,
        canvasWidth: state.canvasWidth,
        canvasHeight: state.canvasHeight,
        canvasBgColor: state.canvasBgColor,
        allowOutsideBounds: state.allowOutsideBounds,
        marginFillMode: state.marginFillMode,
      }),
    }
  )
);
