import { create } from 'zustand';
import type { WorkflowStep } from '@/lib/types';

export type ChartHeight = 'sm' | 'md' | 'lg' | 'xl';
export const CHART_HEIGHT_PX: Record<ChartHeight, number> = {
  sm: 120,
  md: 176,
  lg: 240,
  xl: 320,
};

interface UIState {
  step: WorkflowStep;
  rightPanelTab: 'hud' | 'track' | 'export';
  syncPanelTab: 'offset' | 'point' | 'auto';
  isFullscreen: boolean;
  showKeyboardHelp: boolean;
  chartHeight: ChartHeight;
  trackColorBy: 'speed' | 'gForce';

  setStep: (step: WorkflowStep) => void;
  setRightPanelTab: (tab: UIState['rightPanelTab']) => void;
  setSyncPanelTab: (tab: UIState['syncPanelTab']) => void;
  setFullscreen: (f: boolean) => void;
  setShowKeyboardHelp: (s: boolean) => void;
  setChartHeight: (h: ChartHeight) => void;
  setTrackColorBy: (colorBy: 'speed' | 'gForce') => void;
}

export const useUIStore = create<UIState>((set) => ({
  step: 'start',
  rightPanelTab: 'hud',
  syncPanelTab: 'offset',
  isFullscreen: false,
  showKeyboardHelp: false,
  chartHeight: 'md',
  trackColorBy: 'speed',

  setStep: (step: WorkflowStep) => {
    set({ step });
    import('@/lib/project-saver').then(({ saveActiveProject }) => {
      saveActiveProject().catch((err) => console.error('Auto-save failed on step change:', err));
    });
  },
  setRightPanelTab: (rightPanelTab: UIState['rightPanelTab']) => set({ rightPanelTab }),
  setSyncPanelTab: (syncPanelTab: UIState['syncPanelTab']) => set({ syncPanelTab }),
  setFullscreen: (isFullscreen: boolean) => set({ isFullscreen }),
  setShowKeyboardHelp: (showKeyboardHelp: boolean) => set({ showKeyboardHelp }),
  setChartHeight: (chartHeight: ChartHeight) => set({ chartHeight }),
  setTrackColorBy: (trackColorBy: 'speed' | 'gForce') => set({ trackColorBy }),
}));
