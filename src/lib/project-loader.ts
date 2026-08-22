import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { detectFiles } from '@/lib/file-detection';
import { runPipeline } from '@/lib/data-pipeline';
import { resetProjectSession, isSessionActive } from '@/lib/session';
import { validateProjectDTO, type ProjectDTO, CURRENT_PIPELINE_VERSION } from '@/lib/project-schema';
import { catmullRomSpline3D } from '@/lib/interpolation';
import type { WorkflowStep, DetectedFile, ProcessedTelemetry } from '@/lib/types';

export interface RehydrateResult {
  ok: boolean;
  /** Step the wizard should land on after loading. */
  landingStep: WorkflowStep;
  error?: string;
  warnings?: string[];
}

interface RehydrateOptions {
  /** window.electronAPI, when running under Electron. */
  electronAPI?: any;
  /**
   * When true, `payload` is already the fully-parsed project JSON (Header's
   * loadProjectFile path). When false/omitted, and running under Electron with
   * a `payload.filePath`, the JSON is read from disk first (ProjectModal list).
   */
  alreadyResolved?: boolean;
  /** Explicit on-disk path of the project file, if known (for setProjectFilePath). */
  filePath?: string;
}

function attachPath(file: File, path: string, writable = true) {
  try {
    Object.defineProperty(file, 'path', { value: path, writable, configurable: true });
  } catch {
    (file as any).path = path;
  }
}

/** Decide the furthest sensible step for a freshly-loaded project. */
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

export async function rehydrateProject(
  payload: any,
  opts: RehydrateOptions = {},
): Promise<RehydrateResult> {
  const { electronAPI, alreadyResolved, filePath } = opts;

  // 1. Monotonic session guard for this load operation
  const loadSessionId = resetProjectSession();

  try {
    // 2. Resolve the raw project JSON
    let rawData = payload;
    if (!alreadyResolved && electronAPI && payload?.filePath) {
      const res = await electronAPI.readFile(payload.filePath);
      if (!res.success) throw new Error(res.error || 'Failed to read project file from disk.');
      rawData = JSON.parse(new TextDecoder().decode(res.buffer));
    }
    const resolvedFilePath = filePath ?? payload?.filePath ?? null;

    // 3. Schema validation
    const validation = validateProjectDTO(rawData);
    if (!validation.valid || !validation.data) {
      throw new Error(validation.error || 'Invalid project file schema.');
    }
    const projectDTO: ProjectDTO = validation.data;
    const warnings = validation.warnings || [];

    // Check if session was interrupted while reading
    if (!isSessionActive(loadSessionId)) {
      return { ok: false, landingStep: 'upload', error: 'Project loading was superseded by a newer action.' };
    }

    // 4. Stage video
    let stagedVideoFile: File | null = null;
    const stagedVideoFilePath: string | null = projectDTO.videoFilePath ?? null;
    const stagedVideoHandle: any = projectDTO.videoHandle ?? null;
    let stagedVideoDuration = 300;

    if (electronAPI && projectDTO.videoFilePath) {
      const size = projectDTO.videoMetadata?.fileSizeBytes || 0;
      const file = new File([], projectDTO.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
      attachPath(file, projectDTO.videoFilePath, false);
      try {
        Object.defineProperty(file, 'size', { value: size, writable: false });
      } catch {
        (file as any).size = size;
      }
      stagedVideoFile = file;

      const cleanPath = projectDTO.videoFilePath.replace(/\\/g, '/');
      const videoUrl = cleanPath.startsWith('/') ? `file://${cleanPath}` : `file:///${cleanPath}`;
      stagedVideoDuration = await new Promise<number>((resolve) => {
        const v = document.createElement('video');
        v.onloadedmetadata = () => resolve(v.duration);
        v.onerror = () => resolve(projectDTO.videoMetadata?.duration || 300);
        v.src = videoUrl;
      });
    } else if (projectDTO.videoHandle) {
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

    // 5. Stage telemetry & detected CSVs
    const needsPipelineUpgrade = projectDTO.pipelineVersion !== CURRENT_PIPELINE_VERSION;
    let stagedTelemetry: ProcessedTelemetry | null = (!needsPipelineUpgrade && projectDTO.telemetryData) ? {
      timeline: projectDTO.telemetryData.timeline,
      chartData: projectDTO.telemetryData.chartData,
      trackPoints: catmullRomSpline3D(projectDTO.telemetryData.trackPoints),
      duration: projectDTO.telemetryData.duration,
      sensorCoverage: projectDTO.telemetryData.sensorCoverage || {},
    } : null;

    let stagedDetectedFiles: DetectedFile[] = [];

    // Re-read source CSV files from disk if available to execute latest fusion algorithms
    if (electronAPI && projectDTO.detectedFilePaths && projectDTO.detectedFilePaths.length > 0) {
      const files: File[] = [];
      for (const df of projectDTO.detectedFilePaths) {
        if (!df.path) continue;
        try {
          const result = await electronAPI.readFile(df.path);
          if (result.success) {
            const file = new File([result.buffer], df.name, { type: 'text/csv' });
            attachPath(file, df.path);
            files.push(file);
          } else {
            console.warn(`Failed to read CSV file: ${df.path}`, result.error);
          }
        } catch (err) {
          console.warn(`Failed to load file at path: ${df.path}`, err);
        }
      }
      if (files.length > 0) {
        stagedDetectedFiles = detectFiles(files);
        if (stagedDetectedFiles.length > 0 && (!stagedTelemetry || needsPipelineUpgrade)) {
          stagedTelemetry = await runPipeline(stagedDetectedFiles, stagedVideoDuration, () => {});
        }
      }
    } else if (projectDTO.dataDirHandle) {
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

    // Fallback: If original CSV files were not accessible on disk, use cached telemetry with spline smoothing
    if (!stagedTelemetry && projectDTO.telemetryData) {
      stagedTelemetry = {
        timeline: projectDTO.telemetryData.timeline,
        chartData: projectDTO.telemetryData.chartData,
        trackPoints: catmullRomSpline3D(projectDTO.telemetryData.trackPoints),
        duration: projectDTO.telemetryData.duration,
        sensorCoverage: projectDTO.telemetryData.sensorCoverage || {},
      };
      if (projectDTO.detectedFilePaths && !stagedDetectedFiles.length) {
        stagedDetectedFiles = projectDTO.detectedFilePaths.map((df) => {
          const file = new File([], df.name, { type: 'text/csv' });
          attachPath(file, df.path);
          return { sensor: df.sensor as any, file, rowCount: df.rowCount || 0 };
        });
      }
    }

    // Final session activity check before atomic commit
    if (!isSessionActive(loadSessionId)) {
      return { ok: false, landingStep: 'upload', error: 'Project loading was superseded.' };
    }

    // 6. Atomic commit to live stores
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
      if (stagedVideoFilePath) pStore.setVideoFilePath(stagedVideoFilePath);
      pStore.setVideoFile(stagedVideoFile);
    }
    usePlaybackStore.getState().setDuration(stagedVideoDuration);

    if (stagedTelemetry) {
      useTelemetryStore.getState().setData(stagedTelemetry);
    }

    localStorage.setItem('hud-storage', projectDTO.hudState || '{}');
    localStorage.setItem('playback-storage', projectDTO.playbackState || '{}');
    useHUDStore.persist.rehydrate();
    usePlaybackStore.persist.rehydrate();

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
    // On failure, ensure we don't leave partial, corrupted state
    resetProjectSession();
    return {
      ok: false,
      landingStep: 'upload',
      error: `Failed to load project: ${(e as Error).message || 'Corrupt or missing files'}`,
    };
  }
}
