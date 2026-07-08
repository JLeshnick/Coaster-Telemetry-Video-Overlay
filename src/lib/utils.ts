import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import type { MetricKey, RawRow, TelemetryFrame, WidgetType } from './types';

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

export function getWidgetDefaultSizes(type: string, size?: 'sm' | 'md' | 'lg') {
  const s = size || 'md';
  switch (type) {
    case 'track-map': {
      const val = s === 'sm' ? 112 : s === 'lg' ? 240 : 160;
      return { width: val, height: val };
    }
    case 'plot': {
      const w = s === 'sm' ? 600 : s === 'lg' ? 1400 : 900;
      const h = s === 'sm' ? 100 : s === 'lg' ? 200 : 140;
      return { width: w, height: h };
    }
    case 'gauge': {
      const val = s === 'sm' ? 80 : s === 'lg' ? 136 : 104;
      return { width: val, height: val };
    }
    case 'readout': {
      const val = s === 'sm' ? 80 : s === 'lg' ? 120 : 100;
      return { width: val, height: val };
    }
    case 'speed-bar': {
      const w = s === 'lg' ? 240 : s === 'sm' ? 160 : 192;
      const h = s === 'lg' ? 80 : s === 'sm' ? 52 : 64;
      return { width: w, height: h };
    }
    case 'friction-circle': {
      const val = s === 'sm' ? 80 : s === 'lg' ? 160 : 120;
      return { width: val, height: val };
    }
    case 'orientation': {
      const val = s === 'sm' ? 72 : s === 'lg' ? 128 : 100;
      return { width: val, height: val };
    }
    case 'sparkline': {
      const w = s === 'lg' ? 160 : s === 'sm' ? 100 : 120;
      const h = s === 'lg' ? 100 : s === 'sm' ? 64 : 80;
      return { width: w, height: h };
    }
    case 'label-card':
    case 'timestamp-card': {
      const w = s === 'sm' ? 160 : s === 'lg' ? 340 : 240;
      const h = s === 'sm' ? 52  : s === 'lg' ? 100 : 70;
      return { width: w, height: h };
    }
    case 'timer': {
      const w = s === 'sm' ? 120 : s === 'lg' ? 240 : 170;
      const h = s === 'sm' ? 56  : s === 'lg' ? 100 : 72;
      return { width: w, height: h };
    }
    case 'compass-rose': {
      const val = s === 'sm' ? 80 : s === 'lg' ? 160 : 120;
      return { width: val, height: val };
    }
    case 'g-meter-cluster': {
      const w = s === 'sm' ? 120 : s === 'lg' ? 220 : 170;
      const h = s === 'sm' ? 70  : s === 'lg' ? 120 : 96;
      return { width: w, height: h };
    }
    case 'ride-stats-card': {
      const w = s === 'sm' ? 180 : s === 'lg' ? 320 : 250;
      const h = s === 'sm' ? 80  : s === 'lg' ? 150 : 110;
      return { width: w, height: h };
    }
    default: {
      const val = s === 'lg' ? 120 : s === 'sm' ? 80 : 100;
      return { width: val, height: val };
    }
  }
}

export function getCompatibleWidgetTypes(metric: MetricKey): WidgetType[] {
  switch (metric) {
    case 'plot':
      return ['plot'];
    case 'trackMap':
      return ['track-map'];
    case 'label':
      return ['label-card'];
    case 'timestamp':
      return ['timestamp-card'];
    case 'timer':
      return ['timer'];
    case 'compassRose':
      return ['compass-rose'];
    case 'gMeterCluster':
      return ['g-meter-cluster'];
    case 'rideStats':
      return ['ride-stats-card'];
    case 'heading':
      return ['compass-rose', 'gauge', 'readout', 'sparkline', 'speed-bar'];
    case 'gForce':
      return ['g-meter-cluster', 'friction-circle', 'gauge', 'readout', 'sparkline', 'speed-bar'];
    case 'roll':
    case 'pitch':
    case 'yaw':
      return ['orientation', 'gauge', 'readout', 'sparkline', 'speed-bar'];
    default:
      return ['gauge', 'readout', 'sparkline', 'speed-bar'];
  }
}

