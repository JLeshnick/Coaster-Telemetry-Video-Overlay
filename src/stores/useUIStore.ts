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

  setStep: (step: WorkflowStep) => void;
  setRightPanelTab: (tab: UIState['rightPanelTab']) => void;
  setSyncPanelTab: (tab: UIState['syncPanelTab']) => void;
  setFullscreen: (f: boolean) => void;
  setShowKeyboardHelp: (s: boolean) => void;
  setChartHeight: (h: ChartHeight) => void;
}

export const useUIStore = create<UIState>((set) => ({
  step: 'upload',
  rightPanelTab: 'hud',
  syncPanelTab: 'offset',
  isFullscreen: false,
  showKeyboardHelp: false,
  chartHeight: 'md',

  setStep: (step) => set({ step }),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
  setSyncPanelTab: (syncPanelTab) => set({ syncPanelTab }),
  setFullscreen: (isFullscreen) => set({ isFullscreen }),
  setShowKeyboardHelp: (showKeyboardHelp) => set({ showKeyboardHelp }),
  setChartHeight: (chartHeight) => set({ chartHeight }),
}));
