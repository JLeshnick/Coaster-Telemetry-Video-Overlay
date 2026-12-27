import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { generateId } from './utils';
import { CURRENT_SCHEMA_VERSION, CURRENT_PIPELINE_VERSION, type ProjectDTO, type VersionedTelemetryData } from './project-schema';
import { TIMELINE_HZ } from './constants';

export async function saveActiveProject(): Promise<boolean> {
  const pStore = useProjectStore.getState();
  const { projectName, projectId } = pStore;
  if (!projectName) return false;

  const hudState = localStorage.getItem('hud-storage') || '{}';
  const playbackState = localStorage.getItem('playback-storage') || '{}';

  const detectedFilePaths = pStore.detectedFiles.map((d) => ({
    sensor: d.sensor,
    path: (d.file as any).path || '',
    name: d.file.name,
    size: d.file.size,
    rowCount: d.rowCount,
  }));

  const telemetryStore = useTelemetryStore.getState();
  const telemetryData: VersionedTelemetryData | null = telemetryStore.timeline.length > 0 ? {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    pipelineVersion: CURRENT_PIPELINE_VERSION,
    timelineHz: TIMELINE_HZ,
    timeline: telemetryStore.timeline,
    chartData: telemetryStore.chartData,
    trackPoints: telemetryStore.trackPoints,
    duration: telemetryStore.duration || 0,
    sensorCoverage: telemetryStore.sensorCoverage || {},
    fusionStats: telemetryStore.fusionStats ?? undefined,
    smoothedTimeline: telemetryStore.smoothedTimeline,
    trackSmoothed: true,
  } : null;

  const saveTime = Date.now();
  const id = projectId || generateId();

  const videoMetadata = pStore.videoMetadata;

  const projectData: ProjectDTO = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    pipelineVersion: CURRENT_PIPELINE_VERSION,
    timelineHz: TIMELINE_HZ,
    id,
    name: projectName,
    updatedAt: saveTime,
    hudState,
    playbackState,
    videoFilePath: pStore.videoFilePath,
    detectedFilePaths,
    telemetryData,
    videoMetadata,
    displayTimezone: pStore.displayTimezone,
  };

  try {
    const { saveProject } = await import('./db');
    await saveProject({
      ...projectData,
      videoHandle: pStore.videoHandle,
      dataDirHandle: pStore.dataDirHandle,
    });
    if (!projectId) pStore.setProjectId(id);
    pStore.setLastSaved(saveTime);
    return true;
  } catch (err) {
    console.error('Project save failed', err);
  }
  return false;
}
