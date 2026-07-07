import { create } from 'zustand';
import type { ChartPoint, ProcessedTelemetry, TelemetryFrame, TrackPoint } from '@/lib/types';
import type { SensorType } from '@/lib/types';
import { TIMELINE_HZ } from '@/lib/constants';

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
  getInterpolatedFrame: (telemetryTime: number) => TelemetryFrame | null;
}

function interpolateValue(v1: number | null, v2: number | null, factor: number): number | null {
  if (v1 === null || v2 === null) return v1 ?? v2;
  return v1 + (v2 - v1) * factor;
}

function interpolateAngle(a1: number | null, a2: number | null, factor: number): number | null {
  if (a1 === null || a2 === null) return a1 ?? a2;
  let diff = a2 - a1;
  // Normalize angular difference to [-180, 180] to find shortest path
  diff = ((diff + 180) % 360 + 360) % 360 - 180;
  return a1 + diff * factor;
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
    const idx = Math.max(0, Math.min(Math.floor(telemetryTime * TIMELINE_HZ), timeline.length - 1));
    return timeline[idx] ?? null;
  },

  // O(1) lookup + linear interpolation for smooth 60fps+ values
  getInterpolatedFrame: (telemetryTime) => {
    const { timeline } = get();
    if (!timeline.length) return null;

    const floatIdx = telemetryTime * TIMELINE_HZ;
    const idx1 = Math.max(0, Math.min(Math.floor(floatIdx), timeline.length - 1));
    const idx2 = Math.max(0, Math.min(idx1 + 1, timeline.length - 1));

    const f1 = timeline[idx1];
    if (idx1 === idx2) return f1;
    const f2 = timeline[idx2];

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
    };
  },
}));
