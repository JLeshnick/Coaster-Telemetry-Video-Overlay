import { create } from 'zustand';
import type { MetricKey } from '@/lib/types';
import type { WorkflowStep } from '@/lib/types';

// Canonical display order for chart metrics (stable regardless of toggle sequence)
export const DEFAULT_VISIBLE_METRICS: MetricKey[] = ['speed', 'gForce', 'altitude'];
export const METRIC_DISPLAY_ORDER: MetricKey[] = [
  'speed', 'gForce', 'altitude', 'heartRate', 'leanAngle', 'dbfs',
  'roll', 'pitch', 'yaw', 'heading',
  'lateralG', 'longitudinalG', 'verticalG', 'angularVelocity'
];

export type ChartHeight = 'sm' | 'md' | 'lg' | 'xl';
export const CHART_HEIGHT_PX: Record<ChartHeight, number> = {
  sm: 120,
  md: 176,
  lg: 240,
  xl: 320,
};

interface UIState {
  step: WorkflowStep;
  syncPanelTab: 'offset' | 'point' | 'auto';
  isFullscreen: boolean;
  showKeyboardHelp: boolean;
  chartHeight: ChartHeight;
  trackColorBy: 'speed' | 'gForce';
  trackViewMode: '3d' | 'top' | 'side';
  /** True once an export has completed this session (drives the sidebar checkmark). */
  exportCompleted: boolean;
  /**
   * Which HUD preview engine to use in the editor.
   * 'canvas' renders via the same drawHUD used by export (true WYSIWYG);
   * 'react' is the legacy per-component overlay. Escape hatch during rollout.
   */
  previewRenderer: 'react' | 'canvas';
  sidebarWidth: number;
  isChartCollapsed: boolean;
  dataPanelHeight: number;
  showTrimOverlay: boolean;
  unitSystem: 'imperial' | 'metric';
  /** Which telemetry metrics are visible in the chart (shared between normal + fullscreen views) */
  visibleChartMetrics: Set<MetricKey>;
  isResizing: boolean;
  smoothChartTraces: boolean;
  smoothWidgets: boolean;

  setStep: (step: WorkflowStep) => void;
  setSyncPanelTab: (tab: UIState['syncPanelTab']) => void;
  setFullscreen: (f: boolean) => void;
  setShowKeyboardHelp: (s: boolean) => void;
  setChartHeight: (h: ChartHeight) => void;
  setTrackColorBy: (colorBy: 'speed' | 'gForce') => void;
  setTrackViewMode: (mode: '3d' | 'top' | 'side') => void;
  setExportCompleted: (c: boolean) => void;
  setPreviewRenderer: (r: 'react' | 'canvas') => void;
  setSidebarWidth: (w: number) => void;
  setIsChartCollapsed: (c: boolean) => void;
  setDataPanelHeight: (h: number) => void;
  setShowTrimOverlay: (s: boolean) => void;
  setUnitSystem: (sys: 'imperial' | 'metric') => void;
  toggleChartMetric: (metric: MetricKey, on: boolean) => void;
  setIsResizing: (r: boolean) => void;
  setSmoothChartTraces: (b: boolean) => void;
  setSmoothWidgets: (b: boolean) => void;
}

export const useUIStore = create<UIState>((set) => ({
  step: 'start',
  syncPanelTab: 'offset',
  isFullscreen: false,
  showKeyboardHelp: false,
  chartHeight: 'md',
  trackColorBy: 'speed',
  trackViewMode: '3d',
  exportCompleted: false,
  previewRenderer: (typeof localStorage !== 'undefined' && localStorage.getItem('preview-renderer') === 'canvas') ? 'canvas' : 'react',
  sidebarWidth: 420,
  isChartCollapsed: false,
  dataPanelHeight: 200,
  showTrimOverlay: true,
  unitSystem: (typeof localStorage !== 'undefined' && localStorage.getItem('unit-system') === 'metric') ? 'metric' : 'imperial',
  visibleChartMetrics: new Set<MetricKey>(DEFAULT_VISIBLE_METRICS),
  isResizing: false,
  smoothChartTraces: (typeof localStorage !== 'undefined' && localStorage.getItem('smooth-chart-traces') === 'true'),
  smoothWidgets: (typeof localStorage !== 'undefined' && localStorage.getItem('smooth-widgets') === 'true'),

  setStep: (step: WorkflowStep) => {
    set({ step });
    import('@/lib/project-saver').then(({ saveActiveProject }) => {
      saveActiveProject().catch((err) => console.error('Auto-save failed on step change:', err));
    });
  },
  setSyncPanelTab: (syncPanelTab: UIState['syncPanelTab']) => set({ syncPanelTab }),
  setFullscreen: (isFullscreen: boolean) => set({ isFullscreen }),
  setShowKeyboardHelp: (showKeyboardHelp: boolean) => set({ showKeyboardHelp }),
  setChartHeight: (chartHeight: ChartHeight) => set(() => ({ chartHeight, dataPanelHeight: CHART_HEIGHT_PX[chartHeight] })),
  setTrackColorBy: (trackColorBy: 'speed' | 'gForce') => set({ trackColorBy }),
  setTrackViewMode: (trackViewMode: '3d' | 'top' | 'side') => set({ trackViewMode }),
  setExportCompleted: (exportCompleted: boolean) => set({ exportCompleted }),
  setPreviewRenderer: (previewRenderer: 'react' | 'canvas') => {
    try { localStorage.setItem('preview-renderer', previewRenderer); } catch { /* ignore */ }
    set({ previewRenderer });
  },
  setSidebarWidth: (sidebarWidth: number) => set({ sidebarWidth }),
  setIsChartCollapsed: (isChartCollapsed: boolean) => set({ isChartCollapsed }),
  setDataPanelHeight: (dataPanelHeight: number) => set({ dataPanelHeight }),
  setShowTrimOverlay: (showTrimOverlay: boolean) => set({ showTrimOverlay }),
  setUnitSystem: (unitSystem: 'imperial' | 'metric') => {
    try { localStorage.setItem('unit-system', unitSystem); } catch { /* ignore */ }
    set({ unitSystem });
  },
  toggleChartMetric: (metric: MetricKey, on: boolean) =>
    set((state) => {
      const next = new Set(state.visibleChartMetrics);
      if (on) next.add(metric); else next.delete(metric);
      return { visibleChartMetrics: next };
    }),
  setIsResizing: (isResizing: boolean) => set({ isResizing }),
  setSmoothChartTraces: (smoothChartTraces: boolean) => {
    try { localStorage.setItem('smooth-chart-traces', String(smoothChartTraces)); } catch { /* ignore */ }
    set({ smoothChartTraces });
  },
  setSmoothWidgets: (smoothWidgets: boolean) => {
    try { localStorage.setItem('smooth-widgets', String(smoothWidgets)); } catch { /* ignore */ }
    set({ smoothWidgets });
  },
}));
