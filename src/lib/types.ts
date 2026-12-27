export type SensorType =
  | 'accelerometer'
  | 'location'
  | 'locationPhone'
  | 'barometer'
  | 'heartRate'
  | 'gyroscope'
  | 'orientation'
  | 'gravity'
  | 'microphone'
  | 'magnetometer'
  | 'speed'
  | 'bankAngle'
  | 'jerk'
  | 'energy'
  | 'metadata';

export type MetricKey =
  | 'speed'
  | 'gForce'
  | 'altitude'
  | 'heartRate'
  | 'roll'
  | 'pitch'
  | 'yaw'
  | 'leanAngle'
  | 'dbfs'
  | 'angularVelocity'
  | 'heading'
  | 'lateralG'
  | 'longitudinalG'
  | 'verticalG'
  | 'jerk'
  | 'bankAngle'
  | 'kineticEnergy'
  | 'potentialEnergy'
  | 'plot'
  | 'trackMap'
  | 'label'
  | 'timer'
  | 'compassRose'
  | 'gMeterCluster'
  | 'rideStats'
  | 'timestamp';

export type WidgetType = 'gauge' | 'readout' | 'sparkline' | 'orientation' | 'friction-circle' | 'speed-bar' | 'plot' | 'track-map' | 'label-card' | 'timer' | 'compass-rose' | 'g-meter-cluster' | 'ride-stats-card' | 'timestamp-card';

export type WidgetAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'mid-left'
  | 'mid-center'
  | 'mid-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type WorkflowStep = 'start' | 'upload' | 'sync' | 'design' | 'export';

export interface HUDWidget {
  id: string;
  metric: MetricKey;
  type: WidgetType;
  anchor: WidgetAnchor;
  visible: boolean;
  color: string;
  maxValue: number;
  autoMax?: boolean;
  size: 'sm' | 'md' | 'lg';
  precision?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  lockAspectRatio?: boolean;
  plotMetrics?: MetricKey[];
  // Label / Timer / Timestamp widget extras
  labelText?: string;        // custom text displayed in the label-card widget
  labelSubtext?: string;     // smaller secondary line below the main label (also used for optional timestamp subtext)
  timerDirection?: 'up' | 'down'; // count up from 0 or down from a set value
  timestampFormat?: string;   // MM/DD/YYYY HH:MM:SS, etc.
  timestampType?: 'static' | 'dynamic'; // static record date vs dynamic incrementing timestamp
  timestampTimezone?: 'local' | 'utc';  // local system timezone or UTC timezone
  fontColor?: string;         // custom text/font color
  bgColor?: string;           // custom background color
  opacity?: number;           // custom transparency (0 = fully transparent, 1 = solid background)
  sparklineWindowS?: number;  // custom history window size in seconds for sparkline traces
  sparklineCentered?: boolean; // when true, the current time is shown in the center of the sparkline with equal history and future on each side
}

// Raw parsed row from a CSV file (before processing)
export interface RawRow {
  seconds_elapsed: number;
  [key: string]: number | string;
}

// One frame in the unified 10Hz timeline
export interface TelemetryFrame {
  t: number;
  speed: number | null;
  gForce: number | null;
  altitude: number | null;
  heartRate: number | null;
  roll: number | null;
  pitch: number | null;
  yaw: number | null;
  leanAngle: number | null;
  dbfs: number | null;
  angularVelocity: number | null;
  heading: number | null;
  trackX: number | null;
  trackY: number | null;
  trackZ: number | null;
  lateralG: number | null;
  longitudinalG: number | null;
  verticalG: number | null;
  jerk?: number | null;
  bankAngle?: number | null;
  kineticEnergy?: number | null;
  potentialEnergy?: number | null;
}

// Downsampled point for chart rendering
export interface ChartPoint {
  t: number;
  speed: number | null;
  gForce: number | null;
  altitude: number | null;
  heartRate: number | null;
  roll: number | null;
  pitch: number | null;
  yaw: number | null;
  leanAngle: number | null;
  dbfs: number | null;
  angularVelocity: number | null;
  heading: number | null;
  lateralG: number | null;
  longitudinalG: number | null;
  verticalG: number | null;
  jerk?: number | null;
  bankAngle?: number | null;
  kineticEnergy?: number | null;
  potentialEnergy?: number | null;
}

// 3D track point for the Plotly map
export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  t: number;
  speed: number | null;
  gForce: number | null;
}

export interface FusionDiagnostics {
  gForceCorrelation: number;
  bankAngleAlignment: number;
  altitudeConsistency: number;
  noiseReductionDb: number;
  peakGForce: number;
  minGForce: number;
  maxSpeedMph: number;
  peakAltitudeFt: number;
  status: 'optimal' | 'good' | 'degraded';
}

export interface ProcessedTelemetry {
  timeline: TelemetryFrame[];
  smoothedTimeline?: TelemetryFrame[];
  chartData: ChartPoint[];
  trackPoints: TrackPoint[];
  duration: number;
  sensorCoverage: Partial<Record<SensorType, number>>;
  fusionStats?: FusionDiagnostics;
}

export interface DetectedFile {
  sensor: SensorType;
  file: File;
  rowCount?: number;
}

export interface SyncPoint {
  videoTime: number;
  dataTime: number;
  label: string;
}

export interface MetricDef {
  key: MetricKey;
  label: string;
  unit: string;
  defaultMax: number;
  defaultColor: string;
  defaultWidgetType: WidgetType;
}
