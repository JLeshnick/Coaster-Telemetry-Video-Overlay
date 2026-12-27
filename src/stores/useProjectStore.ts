import { create } from 'zustand';
import type { DetectedFile, SensorType } from '@/lib/types';

export interface VideoMetadata {
  width: number | null;
  height: number | null;
  fps: number | null;
  codec: string | null;
  audioCodec: string | null;
  duration: number | null;
  fileSizeBytes: number | null;
  cameraMake: string | null;
  cameraModel: string | null;
  recordDate: string | null;
  location: string | null;
  software: string | null;
  lensModel?: string | null;
  exposureTime?: string | null;
  fNumber?: string | null;
  isoSpeed?: string | null;
  focalLength?: string | null;
  allTags?: Array<{ key: string; value: string }>;
}

interface ProjectState {
  projectName: string | null;
  projectId: string | null;
  lastSaved: number | null;
  videoFile: File | null;
  videoUrl: string;
  videoHandle?: any;
  videoFilePath?: string | null;
  projectFilePath?: string | null;
  dataDirHandle?: any;
  detectedFiles: DetectedFile[];
  isProcessing: boolean;
  processingProgress: number;
  error: string | null;
  videoMetadata: VideoMetadata | null;
  displayTimezone: string;

  setProjectName: (name: string | null) => void;
  setProjectId: (id: string | null) => void;
  setLastSaved: (time: number | null) => void;
  setVideoFile: (file: File) => void;
  setVideoHandle: (handle: any) => void;
  setVideoFilePath: (path: string) => void;
  setProjectFilePath: (path: string | null) => void;
  setDataDirHandle: (handle: any) => void;
  setDetectedFiles: (files: DetectedFile[]) => void;
  setProcessing: (processing: boolean, progress?: number) => void;
  setError: (error: string | null) => void;
  setVideoMetadata: (meta: VideoMetadata | null) => void;
  setDisplayTimezone: (tz: string) => void;
  reset: () => void;
  getFile: (sensor: SensorType) => File | undefined;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: null,
  projectId: null,
  lastSaved: null,
  videoFile: null,
  videoUrl: '',
  videoHandle: null,
  projectFilePath: null,
  dataDirHandle: null,
  detectedFiles: [],
  isProcessing: false,
  processingProgress: 0,
  error: null,
  videoMetadata: null,
  displayTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',

  setProjectName: (name: string | null) => set({ projectName: name }),
  setProjectId: (id: string | null) => set({ projectId: id }),
  setLastSaved: (lastSaved) => set({ lastSaved }),
  setVideoFile: (file: File) => {
    const pStore = get();
    const prev = pStore.videoUrl;
    if (prev && prev.startsWith('blob:')) {
      try { URL.revokeObjectURL(prev); } catch {
        // Ignored
      }
    }
    const filePath = (file as any).path || pStore.videoFilePath;
    let url = '';
    if (filePath) {
      const cleanPath = filePath.replace(/\\/g, '/');
      url = cleanPath.startsWith('/') ? `file://${cleanPath}` : `file:///${cleanPath}`;
    } else {
      url = URL.createObjectURL(file);
    }
    set({ videoFile: file, videoUrl: url, error: null });
  },

  setVideoHandle: (handle: any) => set({ videoHandle: handle }),
  setVideoFilePath: (path: string) => {
    const prev = get().videoUrl;
    if (prev && prev.startsWith('blob:')) {
      try { URL.revokeObjectURL(prev); } catch {
        // Ignored
      }
    }
    const cleanPath = path.replace(/\\/g, '/');
    const url = cleanPath.startsWith('/') ? `file://${cleanPath}` : `file:///${cleanPath}`;
    set({ videoFilePath: path, videoUrl: url });
  },
  setProjectFilePath: (path: string | null) => set({ projectFilePath: path }),
  setDataDirHandle: (handle: any) => set({ dataDirHandle: handle }),
  setDetectedFiles: (files: DetectedFile[]) => set({ detectedFiles: files }),
  setVideoMetadata: (videoMetadata: VideoMetadata | null) => set({ videoMetadata }),
  setDisplayTimezone: (displayTimezone: string) => set({ displayTimezone }),

  setProcessing: (isProcessing: boolean, processingProgress = 0) =>
    set({ isProcessing, processingProgress }),

  setError: (error: string | null) => set({ error }),

  reset: () => {
    const { videoUrl } = get();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    set({
      projectName: null,
      projectId: null,
      lastSaved: null,
      videoFile: null,
      videoUrl: '',
      videoHandle: null,
      videoFilePath: null,
      projectFilePath: null,
      dataDirHandle: null,
      detectedFiles: [],
      isProcessing: false,
      processingProgress: 0,
      error: null,
      videoMetadata: null,
      displayTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',
    });
  },

  getFile: (sensor: SensorType) =>
    get().detectedFiles.find((d) => d.sensor === sensor)?.file,
}));
