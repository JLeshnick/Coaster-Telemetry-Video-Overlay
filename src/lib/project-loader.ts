import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { detectFiles } from '@/lib/file-detection';
import { runPipeline } from '@/lib/data-pipeline';
import { generateId } from '@/lib/utils';
import type { WorkflowStep } from '@/lib/types';

/**
 * Single source of truth for re-hydrating a saved project into the stores.
 *
 * Previously this logic was duplicated in ProjectModal.handleLoad AND inlined
 * in Header.tsx's Load-Project button with subtle differences. Both now call
 * this. The read strategy differs by host (Electron native `readFile` via the
 * injected electronAPI vs. browser File System Access handles stored on the
 * project record), so callers pass their resolved project payload; this module
 * handles everything from there.
 *
 * IMPORTANT: the reconstructed video/CSV `File` objects carry a `path` property
 * (Electron) — native export path resolution in useVideoExport depends on it,
 * so it must be preserved.
 */

export interface RehydrateResult {
  ok: boolean;
  /** Step the wizard should land on after loading. */
  landingStep: WorkflowStep;
  error?: string;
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
      const state = parsed?.state ?? parsed; // zustand persist wraps in { state, version }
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
  const pStore = useProjectStore.getState();

  try {
    // ── Resolve the raw project JSON ───────────────────────────────────────
    let rawData = payload;
    if (!alreadyResolved && electronAPI && payload?.filePath) {
      const res = await electronAPI.readFile(payload.filePath);
      if (!res.success) throw new Error(res.error);
      rawData = JSON.parse(new TextDecoder().decode(res.buffer));
    }
    const resolvedFilePath = filePath ?? payload?.filePath;

    let videoDuration = 300;

    // ── Video ──────────────────────────────────────────────────────────────
    if (electronAPI && rawData.videoFilePath) {
      // Stream via file:// — never read the whole video into memory over IPC.
      const size = rawData.videoMetadata?.fileSizeBytes || 0;
      const file = new File([], rawData.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
      attachPath(file, rawData.videoFilePath, false);
      try {
        Object.defineProperty(file, 'size', { value: size, writable: false });
      } catch {
        (file as any).size = size;
      }
      pStore.setVideoFilePath(rawData.videoFilePath);
      pStore.setVideoFile(file);

      const cleanPath = rawData.videoFilePath.replace(/\\/g, '/');
      const videoUrl = cleanPath.startsWith('/') ? `file://${cleanPath}` : `file:///${cleanPath}`;
      videoDuration = await new Promise<number>((resolve) => {
        const v = document.createElement('video');
        v.onloadedmetadata = () => resolve(v.duration);
        v.onerror = () => resolve(rawData.videoMetadata?.duration || 300);
        v.src = videoUrl;
      });
      usePlaybackStore.getState().setDuration(videoDuration);
    } else if (rawData.videoHandle) {
      if ((await rawData.videoHandle.queryPermission({ mode: 'read' })) !== 'granted') {
        await rawData.videoHandle.requestPermission({ mode: 'read' });
      }
      const file = await rawData.videoHandle.getFile();
      pStore.setVideoFile(file);
      pStore.setVideoHandle(rawData.videoHandle);

      const videoUrl = URL.createObjectURL(file);
      videoDuration = await new Promise<number>((resolve) => {
        const v = document.createElement('video');
        v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
        v.onerror = () => { resolve(rawData.videoMetadata?.duration || 300); URL.revokeObjectURL(videoUrl); };
        v.src = videoUrl;
      });
      usePlaybackStore.getState().setDuration(videoDuration);
    }

    // ── Telemetry (prefer cached; else re-run the pipeline from CSVs) ───────
    if (rawData.telemetryData) {
      useTelemetryStore.getState().setData(rawData.telemetryData as any);
      if (rawData.detectedFilePaths) {
        const files = rawData.detectedFilePaths.map((df: any) => {
          const file = new File([], df.name, { type: 'text/csv' });
          attachPath(file, df.path);
          try { Object.defineProperty(file, 'size', { value: df.size || 0, writable: false }); } catch { /* ignore */ }
          return { sensor: df.sensor as any, file, rowCount: df.rowCount || 0 };
        });
        pStore.setDetectedFiles(files);
      }
    } else if (electronAPI && rawData.detectedFilePaths?.length > 0) {
      const files: File[] = [];
      for (const df of rawData.detectedFilePaths) {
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
      const detected = detectFiles(files);
      pStore.setDetectedFiles(detected);
      if (detected.length > 0) {
        const data = await runPipeline(detected, videoDuration, () => {});
        useTelemetryStore.getState().setData(data);
      }
    } else if (rawData.dataDirHandle) {
      if ((await rawData.dataDirHandle.queryPermission({ mode: 'read' })) !== 'granted') {
        await rawData.dataDirHandle.requestPermission({ mode: 'read' });
      }
      const files: File[] = [];
      for await (const entry of rawData.dataDirHandle.values()) {
        if (entry.kind === 'file') files.push(await entry.getFile());
      }
      const detected = detectFiles(files);
      pStore.setDetectedFiles(detected);
      pStore.setDataDirHandle(rawData.dataDirHandle);
      if (detected.length > 0) {
        const data = await runPipeline(detected, videoDuration, () => {});
        useTelemetryStore.getState().setData(data);
      }
    }

    // ── Metadata + persisted store slices ───────────────────────────────────
    if (rawData.videoMetadata) pStore.setVideoMetadata(rawData.videoMetadata);
    if (rawData.displayTimezone) pStore.setDisplayTimezone(rawData.displayTimezone);

    pStore.setProjectId(rawData.id);
    pStore.setProjectName(rawData.name);
    if (resolvedFilePath) pStore.setProjectFilePath(resolvedFilePath);
    pStore.setLastSaved(rawData.updatedAt);

    localStorage.setItem('hud-storage', rawData.hudState || '{}');
    localStorage.setItem('playback-storage', rawData.playbackState || '{}');
    useHUDStore.persist.rehydrate();
    usePlaybackStore.persist.rehydrate();
    
    // Ensure playhead doesn't load before trim start
    const pbStore = usePlaybackStore.getState();
    if (pbStore.currentTime < pbStore.trimStart) {
      pbStore.setCurrentTime(pbStore.trimStart);
    }

    return { ok: true, landingStep: landingStepFor(rawData.playbackState) };
  } catch (e) {
    console.error('Project rehydrate failed:', e);
    // Still restore HUD/playback config even if files are missing.
    pStore.setProjectId(payload?.id || generateId());
    pStore.setProjectName(payload?.name || 'Untitled');
    pStore.setLastSaved(payload?.updatedAt || Date.now());
    localStorage.setItem('hud-storage', payload?.hudState || '{}');
    localStorage.setItem('playback-storage', payload?.playbackState || '{}');
    useHUDStore.persist.rehydrate();
    usePlaybackStore.persist.rehydrate();
    const pbStore = usePlaybackStore.getState();
    if (pbStore.currentTime < pbStore.trimStart) {
      pbStore.setCurrentTime(pbStore.trimStart);
    }
    return {
      ok: false,
      landingStep: 'upload',
      error: 'Failed to load project files. They may have been moved or deleted. Please re-upload them in the load screen.',
    };
  }
}
