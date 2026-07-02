import { create } from 'zustand';
import type { DetectedFile, SensorType } from '@/lib/types';

interface ProjectState {
  projectName: string | null;
  videoFile: File | null;
  videoUrl: string;
  videoHandle?: any;
  dataDirHandle?: any;
  detectedFiles: DetectedFile[];
  isProcessing: boolean;
  processingProgress: number;
  error: string | null;

  setProjectName: (name: string | null) => void;
  setVideoFile: (file: File) => void;
  setVideoHandle: (handle: any) => void;
  setDataDirHandle: (handle: any) => void;
  setDetectedFiles: (files: DetectedFile[]) => void;
  setProcessing: (processing: boolean, progress?: number) => void;
  setError: (error: string | null) => void;
  reset: () => void;
  getFile: (sensor: SensorType) => File | undefined;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: null,
  videoFile: null,
  videoUrl: '',
  videoHandle: null,
  dataDirHandle: null,
  detectedFiles: [],
  isProcessing: false,
  processingProgress: 0,
  error: null,

  setProjectName: (name: string | null) => set({ projectName: name }),
  setVideoFile: (file: File) => {
    const prev = get().videoUrl;
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(file);
    set({ videoFile: file, videoUrl: url, error: null });
  },

  setVideoHandle: (handle: any) => set({ videoHandle: handle }),
  setDataDirHandle: (handle: any) => set({ dataDirHandle: handle }),
  setDetectedFiles: (files: DetectedFile[]) => set({ detectedFiles: files }),

  setProcessing: (isProcessing: boolean, processingProgress = 0) =>
    set({ isProcessing, processingProgress }),

  setError: (error: string | null) => set({ error }),

  reset: () => {
    const { videoUrl } = get();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    set({
      videoFile: null,
      videoUrl: '',
      videoHandle: null,
      dataDirHandle: null,
      detectedFiles: [],
      isProcessing: false,
      processingProgress: 0,
      error: null,
    });
  },

  getFile: (sensor: SensorType) =>
    get().detectedFiles.find((d) => d.sensor === sensor)?.file,
}));
