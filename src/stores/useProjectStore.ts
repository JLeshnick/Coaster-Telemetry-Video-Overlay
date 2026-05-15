import { create } from 'zustand';
import type { DetectedFile, SensorType } from '@/lib/types';

interface ProjectState {
  videoFile: File | null;
  videoUrl: string;
  detectedFiles: DetectedFile[];
  isProcessing: boolean;
  processingProgress: number;
  error: string | null;

  setVideoFile: (file: File) => void;
  setDetectedFiles: (files: DetectedFile[]) => void;
  setProcessing: (processing: boolean, progress?: number) => void;
  setError: (error: string | null) => void;
  reset: () => void;
  getFile: (sensor: SensorType) => File | undefined;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  videoFile: null,
  videoUrl: '',
  detectedFiles: [],
  isProcessing: false,
  processingProgress: 0,
  error: null,

  setVideoFile: (file) => {
    const prev = get().videoUrl;
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(file);
    set({ videoFile: file, videoUrl: url, error: null });
  },

  setDetectedFiles: (files) => set({ detectedFiles: files }),

  setProcessing: (isProcessing, processingProgress = 0) =>
    set({ isProcessing, processingProgress }),

  setError: (error) => set({ error }),

  reset: () => {
    const { videoUrl } = get();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    set({
      videoFile: null,
      videoUrl: '',
      detectedFiles: [],
      isProcessing: false,
      processingProgress: 0,
      error: null,
    });
  },

  getFile: (sensor) =>
    get().detectedFiles.find((d) => d.sensor === sensor)?.file,
}));
