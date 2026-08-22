import { create } from 'zustand';
import type { ChartPoint, ProcessedTelemetry, TelemetryFrame, TrackPoint, FusionDiagnostics } from '@/lib/types';
import type { SensorType } from '@/lib/types';
import { TIMELINE_HZ } from '@/lib/constants';
import { useUIStore } from '@/stores/useUIStore';

interface TelemetryState {
  timeline: TelemetryFrame[];
  smoothedTimeline: TelemetryFrame[];
  chartData: ChartPoint[];
  trackPoints: TrackPoint[];
  duration: number;
  sensorCoverage: Partial<Record<SensorType, number>>;
  fusionStats: FusionDiagnostics | null;
  isReady: boolean;

  setData: (data: ProcessedTelemetry) => void;
  clear: () => void;
  getFrame: (telemetryTime: number) => TelemetryFrame | null;
  getInterpolatedFrame: (telemetryTime: number) => TelemetryFrame | null;
}

function interpolateValue(v1: number | null | undefined, v2: number | null | undefined, factor: number): number | null {
  if (v1 === null || v1 === undefined || v2 === null || v2 === undefined) return (v1 ?? v2) ?? null;
  return v1 + (v2 - v1) * factor;
}

function interpolateAngle(a1: number | null | undefined, a2: number | null | undefined, factor: number): number | null {
  if (a1 === null || a1 === undefined || a2 === null || a2 === undefined) return (a1 ?? a2) ?? null;
  let diff = a2 - a1;
  // Normalize angular difference to [-180, 180] to find shortest path
  diff = ((diff + 180) % 360 + 360) % 360 - 180;
  return a1 + diff * factor;
}

function generateSmoothedTimeline(timeline: TelemetryFrame[]): TelemetryFrame[] {
  if (!timeline.length) return [];
  const N = timeline.length;
  const windowSize = 21; // 0.35s window at 60Hz
  const halfWin = Math.floor(windowSize / 2);
  const smoothed: TelemetryFrame[] = new Array(N);

  const angleKeys = new Set(['roll', 'pitch', 'yaw', 'leanAngle', 'heading', 'bankAngle']);
  const scalarKeys = new Set([
    'speed', 'gForce', 'altitude', 'heartRate', 'dbfs', 
    'angularVelocity', 'lateralG', 'longitudinalG', 'verticalG',
    'jerk', 'kineticEnergy', 'potentialEnergy'
  ]);

  for (let i = 0; i < N; i++) {
    const frame = timeline[i];
    const start = Math.max(0, i - halfWin);
    const end = Math.min(N - 1, i + halfWin);

    const nextFrame = { ...frame };

    // Smooth scalars
    for (const key of scalarKeys) {
      let sum = 0;
      let validCount = 0;
      for (let j = start; j <= end; j++) {
        const val = timeline[j][key as keyof TelemetryFrame];
        if (val !== null && typeof val === 'number' && !isNaN(val)) {
          sum += val;
          validCount++;
        }
      }
      if (validCount > 0) {
        nextFrame[key as keyof TelemetryFrame] = sum / validCount;
      }
    }

    // Smooth angles using unit circle coordinates (prevents coordinate wrap glitches)
    for (const key of angleKeys) {
      let sumCos = 0;
      let sumSin = 0;
      let validCount = 0;
      for (let j = start; j <= end; j++) {
        const val = timeline[j][key as keyof TelemetryFrame];
        if (val !== null && typeof val === 'number' && !isNaN(val)) {
          const rad = (val * Math.PI) / 180;
          sumCos += Math.cos(rad);
          sumSin += Math.sin(rad);
          validCount++;
        }
      }
      if (validCount > 0) {
        const avgCos = sumCos / validCount;
        const avgSin = sumSin / validCount;
        const avgRad = Math.atan2(avgSin, avgCos);
        let avgDeg = (avgRad * 180) / Math.PI;
        avgDeg = (avgDeg + 360) % 360;
        nextFrame[key as keyof TelemetryFrame] = avgDeg;
      }
    }

    smoothed[i] = nextFrame;
  }

  return smoothed;
}

export const useTelemetryStore = create<TelemetryState>((set, get) => ({
  timeline: [],
  smoothedTimeline: [],
  chartData: [],
  trackPoints: [],
  duration: 0,
  sensorCoverage: {},
  fusionStats: null,
  isReady: false,

  setData: (data) => {
    const smoothedTimeline = generateSmoothedTimeline(data.timeline);
    set({
      timeline: data.timeline,
      smoothedTimeline,
      chartData: data.chartData,
      trackPoints: data.trackPoints,
      duration: data.duration,
      sensorCoverage: data.sensorCoverage,
      fusionStats: data.fusionStats ?? null,
      isReady: true,
    });
  },

  clear: () =>
    set({
      timeline: [],
      smoothedTimeline: [],
      chartData: [],
      trackPoints: [],
      duration: 0,
      sensorCoverage: {},
      fusionStats: null,
      isReady: false,
    }),

  // O(1) lookup by time. Called at 60fps from RAF — do not cause re-renders.
  getFrame: (telemetryTime) => {
    const { timeline, smoothedTimeline } = get();
    if (!timeline.length) return null;
    const useSmooth = useUIStore.getState().smoothWidgets;
    const activeTimeline = (useSmooth && smoothedTimeline.length) ? smoothedTimeline : timeline;
    const idx = Math.max(0, Math.min(Math.floor(telemetryTime * TIMELINE_HZ), activeTimeline.length - 1));
    return activeTimeline[idx] ?? null;
  },

  // O(1) lookup + linear interpolation for smooth 60fps+ values
  getInterpolatedFrame: (telemetryTime) => {
    const { timeline, smoothedTimeline } = get();
    if (!timeline.length) return null;
    const useSmooth = useUIStore.getState().smoothWidgets;
    const activeTimeline = (useSmooth && smoothedTimeline.length) ? smoothedTimeline : timeline;

    const floatIdx = telemetryTime * TIMELINE_HZ;
    const idx1 = Math.max(0, Math.min(Math.floor(floatIdx), activeTimeline.length - 1));
    const idx2 = Math.max(0, Math.min(idx1 + 1, activeTimeline.length - 1));

    const f1 = activeTimeline[idx1];
    if (idx1 === idx2) return f1;
    const f2 = activeTimeline[idx2];

    const factor = floatIdx - idx1;

    return {
      t: telemetryTime,
      speed: interpolateValue(f1.speed, f2.speed, factor),
      gForce: interpolateValue(f1.gForce, f2.gForce, factor),
      altitude: interpolateValue(f1.altitude, f2.altitude, factor),
      heartRate: interpolateValue(f1.heartRate, f2.heartRate, factor),
      roll: interpolateAngle(f1.roll, f2.roll, factor),
      pitch: interpolateAngle(f1.pitch, f2.pitch, factor),
      yaw: interpolateAngle(f1.yaw, f2.yaw, factor),
      leanAngle: interpolateAngle(f1.leanAngle, f2.leanAngle, factor),
      dbfs: interpolateValue(f1.dbfs, f2.dbfs, factor),
      angularVelocity: interpolateValue(f1.angularVelocity, f2.angularVelocity, factor),
      heading: interpolateAngle(f1.heading, f2.heading, factor),
      trackX: interpolateValue(f1.trackX, f2.trackX, factor),
      trackY: interpolateValue(f1.trackY, f2.trackY, factor),
      trackZ: interpolateValue(f1.trackZ, f2.trackZ, factor),
      lateralG: interpolateValue(f1.lateralG, f2.lateralG, factor),
      longitudinalG: interpolateValue(f1.longitudinalG, f2.longitudinalG, factor),
      verticalG: interpolateValue(f1.verticalG, f2.verticalG, factor),
      jerk: interpolateValue(f1.jerk, f2.jerk, factor),
      bankAngle: interpolateValue(f1.bankAngle, f2.bankAngle, factor),
      kineticEnergy: interpolateValue(f1.kineticEnergy, f2.kineticEnergy, factor),
      potentialEnergy: interpolateValue(f1.potentialEnergy, f2.potentialEnergy, factor),
    };
  },
}));
