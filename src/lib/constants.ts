import type { MetricDef, MetricKey, WidgetAnchor } from './types';

export const METRICS: Record<MetricKey, MetricDef> = {
  speed: {
    key: 'speed',
    label: 'Speed',
    unit: 'MPH',
    defaultMax: 80,
    defaultColor: '#4ade80',
    defaultWidgetType: 'gauge',
  },
  gForce: {
    key: 'gForce',
    label: 'G-Force',
    unit: 'G',
    defaultMax: 5,
    defaultColor: '#22d3ee',
    defaultWidgetType: 'gauge',
  },
  altitude: {
    key: 'altitude',
    label: 'Altitude',
    unit: 'FT',
    defaultMax: 300,
    defaultColor: '#c084fc',
    defaultWidgetType: 'readout',
  },
  heartRate: {
    key: 'heartRate',
    label: 'Heart Rate',
    unit: 'BPM',
    defaultMax: 200,
    defaultColor: '#f87171',
    defaultWidgetType: 'gauge',
  },
  roll: {
    key: 'roll',
    label: 'Roll',
    unit: '°',
    defaultMax: 180,
    defaultColor: '#fb923c',
    defaultWidgetType: 'orientation',
  },
  pitch: {
    key: 'pitch',
    label: 'Pitch',
    unit: '°',
    defaultMax: 90,
    defaultColor: '#facc15',
    defaultWidgetType: 'readout',
  },
  yaw: {
    key: 'yaw',
    label: 'Yaw',
    unit: '°',
    defaultMax: 360,
    defaultColor: '#a78bfa',
    defaultWidgetType: 'readout',
  },
  leanAngle: {
    key: 'leanAngle',
    label: 'Lean',
    unit: '°',
    defaultMax: 90,
    defaultColor: '#38bdf8',
    defaultWidgetType: 'gauge',
  },
  dbfs: {
    key: 'dbfs',
    label: 'Audio',
    unit: 'dBFS',
    defaultMax: 0,
    defaultColor: '#f472b6',
    defaultWidgetType: 'readout',
  },
  angularVelocity: {
    key: 'angularVelocity',
    label: 'Ang. Vel.',
    unit: '°/s',
    defaultMax: 360,
    defaultColor: '#34d399',
    defaultWidgetType: 'sparkline',
  },
  heading: {
    key: 'heading',
    label: 'Heading',
    unit: '°',
    defaultMax: 360,
    defaultColor: '#60a5fa',
    defaultWidgetType: 'readout',
  },
  lateralG: {
    key: 'lateralG',
    label: 'Lateral G',
    unit: 'G',
    defaultMax: 4,
    defaultColor: '#fb923c',
    defaultWidgetType: 'gauge',
  },
  longitudinalG: {
    key: 'longitudinalG',
    label: 'Long. G',
    unit: 'G',
    defaultMax: 5,
    defaultColor: '#facc15',
    defaultWidgetType: 'gauge',
  },
  verticalG: {
    key: 'verticalG',
    label: 'Vert. G',
    unit: 'G',
    defaultMax: 5,
    defaultColor: '#c084fc',
    defaultWidgetType: 'gauge',
  },
  plot: {
    key: 'plot',
    label: 'Telemetry Plot',
    unit: '',
    defaultMax: 1,
    defaultColor: '#ffffff',
    defaultWidgetType: 'plot',
  },
  trackMap: {
    key: 'trackMap',
    label: '2D Track Map',
    unit: '',
    defaultMax: 1,
    defaultColor: '#ffffff',
    defaultWidgetType: 'track-map',
  },
  label: {
    key: 'label',
    label: 'Text Label',
    unit: '',
    defaultMax: 1,
    defaultColor: '#ffffff',
    defaultWidgetType: 'label-card',
  },
  timer: {
    key: 'timer',
    label: 'Ride Timer',
    unit: '',
    defaultMax: 1,
    defaultColor: '#facc15',
    defaultWidgetType: 'timer',
  },
};

export const ANCHOR_POSITIONS: Record<WidgetAnchor, string> = {
  'top-left': 'items-start justify-start',
  'top-center': 'items-start justify-center',
  'top-right': 'items-start justify-end',
  'mid-left': 'items-center justify-start',
  'mid-center': 'items-center justify-center',
  'mid-right': 'items-center justify-end',
  'bottom-left': 'items-end justify-start',
  'bottom-center': 'items-end justify-center',
  'bottom-right': 'items-end justify-end',
};

export const TIMELINE_HZ = 10;
export const TIMELINE_STEP = 1 / TIMELINE_HZ;
export const MAX_DURATION_S = 7200;
export const CHART_MAX_POINTS = 2500;
export const SPARKLINE_WINDOW_S = 10;

export const DEFAULT_HUD_WIDGETS = [
  { metric: 'speed' as MetricKey, anchor: 'top-left' as WidgetAnchor },
  { metric: 'gForce' as MetricKey, anchor: 'top-right' as WidgetAnchor },
  { metric: 'altitude' as MetricKey, anchor: 'bottom-left' as WidgetAnchor },
];
