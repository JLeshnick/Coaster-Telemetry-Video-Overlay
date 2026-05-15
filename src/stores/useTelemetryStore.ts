import { create } from 'zustand';
import type { ChartPoint, ProcessedTelemetry, TelemetryFrame, TrackPoint } from '@/lib/types';
import type { SensorType } from '@/lib/types';

interface TelemetryState {
  timeline: TelemetryFrame[];
  chartData: ChartPoint[];
  trackPoints: TrackPoint[];
  duration: number;
  sensorCoverage: Partial<Record<SensorType, number>>;
  isReady: boolean;

  setData: (data: ProcessedTelemetry) => void;
  clear: () => void;
  getFrame: (telemetryTime: number) => TelemetryFrame | null;
}

export const useTelemetryStore = create<TelemetryState>((set, get) => ({
  timeline: [],
  chartData: [],
  trackPoints: [],
  duration: 0,
  sensorCoverage: {},
  isReady: false,

  setData: (data) =>
    set({
      timeline: data.timeline,
      chartData: data.chartData,
      trackPoints: data.trackPoints,
      duration: data.duration,
      sensorCoverage: data.sensorCoverage,
      isReady: true,
    }),

  clear: () =>
    set({
      timeline: [],
      chartData: [],
      trackPoints: [],
      duration: 0,
      sensorCoverage: {},
      isReady: false,
    }),

  // O(1) lookup by time. Called at 60fps from RAF — do not cause re-renders.
  getFrame: (telemetryTime) => {
    const { timeline } = get();
    if (!timeline.length) return null;
    const idx = Math.max(0, Math.min(Math.floor(telemetryTime * 10), timeline.length - 1));
    return timeline[idx] ?? null;
  },
}));
