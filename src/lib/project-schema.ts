import { TIMELINE_HZ } from './constants';
import type { VideoMetadata } from '@/stores/useProjectStore';
import type { ProcessedTelemetry } from './types';

export const CURRENT_SCHEMA_VERSION = 1;
export const CURRENT_PIPELINE_VERSION = '2.2';

export interface PersistedDetectedFile {
  sensor: string;
  path: string;
  name: string;
  size?: number;
  rowCount?: number;
}

export interface VersionedTelemetryData extends ProcessedTelemetry {
  schemaVersion?: number;
  pipelineVersion?: string;
  timelineHz?: number;
  /** True when trackPoints were already Catmull-Rom densified by the pipeline. */
  trackSmoothed?: boolean;
}

export interface ProjectDTO {
  schemaVersion: number;
  pipelineVersion: string;
  timelineHz: number;
  id: string;
  name: string;
  updatedAt: number;
  hudState: string;
  playbackState: string;
  videoFilePath?: string | null;
  detectedFilePaths?: PersistedDetectedFile[] | null;
  telemetryData?: VersionedTelemetryData | null;
  videoMetadata?: VideoMetadata | null;
  displayTimezone?: string;
  // Browser File System Access handles (non-serializable, transient in memory/IDB)
  videoHandle?: any;
  dataDirHandle?: any;
}

export interface ValidationResult<T> {
  valid: boolean;
  data?: T;
  error?: string;
  warnings?: string[];
}

/**
 * Validates whether cached telemetry data conforms to the required structural shape and timeline rate.
 */
export function validateTelemetryData(telemetry: unknown): boolean {
  if (!telemetry || typeof telemetry !== 'object') return false;
  const t = telemetry as Record<string, any>;

  if (!Array.isArray(t.timeline) || !Array.isArray(t.chartData) || !Array.isArray(t.trackPoints)) {
    return false;
  }

  if (typeof t.duration !== 'number' || isNaN(t.duration)) {
    return false;
  }

  // If telemetry specifies a timeline rate, ensure it matches current rate
  if (t.timelineHz !== undefined && t.timelineHz !== TIMELINE_HZ) {
    return false;
  }

  return true;
}

/**
 * Validates and migrates an untrusted raw JSON object into a typed ProjectDTO.
 */
export function validateProjectDTO(raw: unknown): ValidationResult<ProjectDTO> {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Project data must be a valid JSON object.' };
  }

  const obj = raw as Record<string, any>;
  const warnings: string[] = [];

  if (!obj.id || typeof obj.id !== 'string') {
    return { valid: false, error: 'Missing or invalid project "id".' };
  }

  if (!obj.name || typeof obj.name !== 'string') {
    return { valid: false, error: 'Missing or invalid project "name".' };
  }

  const updatedAt = typeof obj.updatedAt === 'number' && !isNaN(obj.updatedAt)
    ? obj.updatedAt
    : Date.now();

  const hudState = typeof obj.hudState === 'string' ? obj.hudState : '{}';
  const playbackState = typeof obj.playbackState === 'string' ? obj.playbackState : '{}';

  let telemetryData: VersionedTelemetryData | null = null;
  if (obj.telemetryData) {
    if (validateTelemetryData(obj.telemetryData)) {
      telemetryData = {
        ...obj.telemetryData,
        schemaVersion: obj.telemetryData.schemaVersion ?? CURRENT_SCHEMA_VERSION,
        pipelineVersion: obj.telemetryData.pipelineVersion ?? CURRENT_PIPELINE_VERSION,
        timelineHz: obj.telemetryData.timelineHz ?? TIMELINE_HZ,
      };
    } else {
      warnings.push('Cached telemetry data was invalid or used an obsolete format and will be reprocessed.');
      telemetryData = null;
    }
  }

  const detectedFilePaths: PersistedDetectedFile[] = Array.isArray(obj.detectedFilePaths)
    ? obj.detectedFilePaths.filter((df: any) => df && typeof df.name === 'string')
    : [];

  const dto: ProjectDTO = {
    schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : CURRENT_SCHEMA_VERSION,
    pipelineVersion: typeof obj.pipelineVersion === 'string' ? obj.pipelineVersion : CURRENT_PIPELINE_VERSION,
    timelineHz: typeof obj.timelineHz === 'number' ? obj.timelineHz : TIMELINE_HZ,
    id: obj.id,
    name: obj.name,
    updatedAt,
    hudState,
    playbackState,
    videoFilePath: obj.videoFilePath ?? null,
    detectedFilePaths,
    telemetryData,
    videoMetadata: obj.videoMetadata ?? null,
    displayTimezone: obj.displayTimezone ?? 'America/Chicago',
    videoHandle: obj.videoHandle,
    dataDirHandle: obj.dataDirHandle,
  };

  return {
    valid: true,
    data: dto,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}
