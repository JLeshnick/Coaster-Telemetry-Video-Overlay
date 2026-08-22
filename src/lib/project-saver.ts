import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { generateId } from './utils';
import { CURRENT_SCHEMA_VERSION, CURRENT_PIPELINE_VERSION, type ProjectDTO, type VersionedTelemetryData } from './project-schema';
import { TIMELINE_HZ } from './constants';

export async function saveActiveProject(): Promise<boolean> {
  const pStore = useProjectStore.getState();
  const { projectName, projectId, projectFilePath } = pStore;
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
  } : null;

  const saveTime = Date.now();
  const id = projectId || generateId();

  // Probe video metadata if we have a video path and no metadata yet
  let videoMetadata = pStore.videoMetadata;
  if (!videoMetadata && pStore.videoFilePath) {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.probeVideo) {
      try {
        const probeResult = await electronAPI.probeVideo(pStore.videoFilePath);
        if (probeResult.success) {
          videoMetadata = probeResult.metadata;
          pStore.setVideoMetadata(videoMetadata);
        }
      } catch (e) {
        console.error('Failed to probe video metadata during auto-save', e);
      }
    }
  }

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
    const electronAPI = (window as any).electronAPI;
    if (electronAPI && electronAPI.saveProjectFile) {
      const result = await electronAPI.saveProjectFile(projectName, projectData, projectFilePath);
      if (result.success) {
        if (!projectId) pStore.setProjectId(id);
        pStore.setLastSaved(saveTime);
        if (result.filePath) {
          pStore.setProjectFilePath(result.filePath);
          pStore.setProjectName(result.name);
        }
        return true;
      }
    } else {
      const { saveProject } = await import('./db');
      await saveProject({
        ...projectData,
        videoHandle: pStore.videoHandle,
        dataDirHandle: pStore.dataDirHandle,
      });
      if (!projectId) pStore.setProjectId(id);
      pStore.setLastSaved(saveTime);
      return true;
    }
  } catch (err) {
    console.error('Project save failed', err);
  }
  return false;
}
