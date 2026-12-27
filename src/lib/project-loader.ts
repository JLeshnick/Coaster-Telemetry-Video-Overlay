import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { detectFiles } from '@/lib/file-detection';
import { runPipeline } from '@/lib/data-pipeline';
import { resetProjectSession, isSessionActive } from '@/lib/session';
import { validateProjectDTO, type ProjectDTO, CURRENT_PIPELINE_VERSION } from '@/lib/project-schema';
import type { WorkflowStep, DetectedFile, ProcessedTelemetry } from '@/lib/types';

export interface RehydrateResult {
  ok: boolean;
  /** Step the wizard should land on after loading. */
  landingStep: WorkflowStep;
  error?: string;
  warnings?: string[];
}

interface RehydrateOptions {
  /**
   * When true, `payload` is already the fully-parsed project JSON (Header's
   * loadProjectFile path).
   */
  alreadyResolved?: boolean;
  /** Explicit on-disk path of the project file, if known (for setProjectFilePath). */
  filePath?: string;
}

function landingStepFor(playbackStateJSON: string | undefined): WorkflowStep {
  try {
    if (playbackStateJSON) {
      const parsed = JSON.parse(playbackStateJSON);
      const state = parsed?.state ?? parsed;
      if (state?.syncConfirmed || state?.syncPoint) return 'design';
    }
  } catch {
    // fall through
  }
  return 'sync';
}

function safeStorageJSON(raw: string | undefined, label: string, warnings: string[]): string {
  if (!raw) return '{}';
  try {
    JSON.parse(raw);
    return raw;
  } catch {
    warnings.push(`Saved ${label} was not valid JSON and was reset.`);
    return '{}';
  }
}

function cachedTelemetry(projectDTO: ProjectDTO): ProcessedTelemetry | null {
  if (!projectDTO.telemetryData) return null;
  return {
    timeline: projectDTO.telemetryData.timeline,
    smoothedTimeline: projectDTO.telemetryData.smoothedTimeline,
    chartData: projectDTO.telemetryData.chartData,
    // Pipeline output is already Catmull-Rom densified. Re-splining on every load
    // would multiply point counts and eventually exhaust memory.
    trackPoints: projectDTO.telemetryData.trackPoints,
    duration: projectDTO.telemetryData.duration,
    sensorCoverage: projectDTO.telemetryData.sensorCoverage || {},
    fusionStats: projectDTO.telemetryData.fusionStats,
  };
}

export async function rehydrateProject(
  payload: any,
  opts: RehydrateOptions = {},
): Promise<RehydrateResult> {
  const { filePath } = opts;

  const loadSessionId = resetProjectSession();

  try {
    const rawData = payload;
    const resolvedFilePath = filePath ?? payload?.filePath ?? null;

    const validation = validateProjectDTO(rawData);
    if (!validation.valid || !validation.data) {
      throw new Error(validation.error || 'Invalid project file schema.');
    }
    const projectDTO: ProjectDTO = validation.data;
    const warnings = [...(validation.warnings || [])];

    if (!isSessionActive(loadSessionId)) {
      return { ok: false, landingStep: 'upload', error: 'Project loading was superseded by a newer action.' };
    }

    let stagedVideoFile: File | null = null;
    const stagedVideoHandle: any = projectDTO.videoHandle ?? null;
    let stagedVideoDuration = projectDTO.videoMetadata?.duration || 300;

    if (projectDTO.videoHandle) {
      if ((await projectDTO.videoHandle.queryPermission({ mode: 'read' })) !== 'granted') {
        await projectDTO.videoHandle.requestPermission({ mode: 'read' });
      }
      const file = await projectDTO.videoHandle.getFile();
      stagedVideoFile = file;

      const videoUrl = URL.createObjectURL(file);
      stagedVideoDuration = await new Promise<number>((resolve) => {
        const v = document.createElement('video');
        v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
        v.onerror = () => { resolve(projectDTO.videoMetadata?.duration || 300); URL.revokeObjectURL(videoUrl); };
        v.src = videoUrl;
      });
    }

    if (!isSessionActive(loadSessionId)) {
      return { ok: false, landingStep: 'upload', error: 'Project loading was superseded.' };
    }

    const needsPipelineUpgrade = projectDTO.pipelineVersion !== CURRENT_PIPELINE_VERSION;
    let stagedTelemetry: ProcessedTelemetry | null = (!needsPipelineUpgrade) ? cachedTelemetry(projectDTO) : null;
    let stagedDetectedFiles: DetectedFile[] = [];

    if (projectDTO.dataDirHandle) {
      if ((await projectDTO.dataDirHandle.queryPermission({ mode: 'read' })) !== 'granted') {
        await projectDTO.dataDirHandle.requestPermission({ mode: 'read' });
      }
      const files: File[] = [];
      for await (const entry of projectDTO.dataDirHandle.values()) {
        if (entry.kind === 'file') files.push(await entry.getFile());
      }
      if (files.length > 0) {
        stagedDetectedFiles = detectFiles(files);
        if (stagedDetectedFiles.length > 0 && (!stagedTelemetry || needsPipelineUpgrade)) {
          stagedTelemetry = await runPipeline(stagedDetectedFiles, stagedVideoDuration, () => {});
        }
      }
    }

    if (!stagedTelemetry && projectDTO.telemetryData) {
      stagedTelemetry = cachedTelemetry(projectDTO);
      if (projectDTO.detectedFilePaths && !stagedDetectedFiles.length) {
        stagedDetectedFiles = projectDTO.detectedFilePaths.map((df) => {
          const file = new File([], df.name, { type: 'text/csv' });
          return { sensor: df.sensor as DetectedFile['sensor'], file, rowCount: df.rowCount || 0 };
        });
      }
    }

    if (!isSessionActive(loadSessionId)) {
      return { ok: false, landingStep: 'upload', error: 'Project loading was superseded.' };
    }

    const pStore = useProjectStore.getState();
    pStore.setProjectId(projectDTO.id);
    pStore.setProjectName(projectDTO.name);
    if (resolvedFilePath) pStore.setProjectFilePath(resolvedFilePath);
    pStore.setLastSaved(projectDTO.updatedAt);
    if (projectDTO.videoMetadata) pStore.setVideoMetadata(projectDTO.videoMetadata);
    if (projectDTO.displayTimezone) pStore.setDisplayTimezone(projectDTO.displayTimezone);
    if (stagedVideoHandle) pStore.setVideoHandle(stagedVideoHandle);
    if (projectDTO.dataDirHandle) pStore.setDataDirHandle(projectDTO.dataDirHandle);
    if (stagedDetectedFiles.length > 0) pStore.setDetectedFiles(stagedDetectedFiles);

    if (stagedVideoFile) {
      pStore.setVideoFile(stagedVideoFile);
    }

    if (stagedTelemetry) {
      useTelemetryStore.getState().setData(stagedTelemetry);
    }

    localStorage.setItem('hud-storage', safeStorageJSON(projectDTO.hudState, 'HUD state', warnings));
    localStorage.setItem('playback-storage', safeStorageJSON(projectDTO.playbackState, 'playback state', warnings));
    useHUDStore.persist.rehydrate();
    usePlaybackStore.persist.rehydrate();
    usePlaybackStore.getState().setDuration(stagedVideoDuration);

    const pbStore = usePlaybackStore.getState();
    if (pbStore.currentTime < pbStore.trimStart) {
      pbStore.setCurrentTime(pbStore.trimStart);
    }

    return {
      ok: true,
      landingStep: landingStepFor(projectDTO.playbackState),
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  } catch (e) {
    console.error('Project rehydrate failed:', e);
    resetProjectSession();
    return {
      ok: false,
      landingStep: 'upload',
      error: `Failed to load project: ${(e as Error).message || 'Corrupt or missing files'}`,
    };
  }
}
