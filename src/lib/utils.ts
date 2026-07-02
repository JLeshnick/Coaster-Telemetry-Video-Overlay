import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import type { MetricKey, RawRow, TelemetryFrame } from './types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

export function formatOffset(offset: number): string {
  const sign = offset >= 0 ? '+' : '';
  return `${sign}${offset.toFixed(2)}s`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

import { getRowNumber } from './row-utils';

export function generateId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function getAutoMax(metric: MetricKey, defaultMax: number): number {
  const { timeline } = useTelemetryStore.getState();
  if (!timeline || timeline.length === 0) return defaultMax;
  
  let maxVal = -Infinity;
  for (let i = 0; i < timeline.length; i++) {
    const v = timeline[i][metric as any as keyof TelemetryFrame] as number | null;
    if (v !== null && !isNaN(v) && v > maxVal) {
      maxVal = v;
    }
  }
  
  if (maxVal === -Infinity) return defaultMax;
  
  // Nice rounding
  if (metric === 'gForce' || metric === 'lateralG' || metric === 'longitudinalG' || metric === 'verticalG') {
    return Math.max(1, Math.round(maxVal * 10) / 10);
  }
  return Math.max(10, Math.ceil(maxVal));
}
