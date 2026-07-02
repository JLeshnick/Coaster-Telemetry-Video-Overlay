import type { DetectedFile, ProcessedTelemetry, SensorType } from './types';

type ProgressCallback = (progress: number, message: string) => void;

export async function runPipeline(
  detectedFiles: DetectedFile[],
  videoDuration?: number,
  onProgress?: ProgressCallback,
): Promise<ProcessedTelemetry> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' });

    worker.onmessage = (e: MessageEvent) => {
      const { type } = e.data;
      if (type === 'progress') {
        onProgress?.(e.data.progress, e.data.message);
      } else if (type === 'done') {
        onProgress?.(100, 'Done');
        resolve(e.data.result);
        worker.terminate();
      } else if (type === 'error') {
        reject(new Error(e.data.error));
        worker.terminate();
      }
    };

    worker.onerror = (err) => {
      reject(err);
      worker.terminate();
    };

    const files: Record<string, File> = {};
    for (const f of detectedFiles) {
      files[f.sensor] = f.file;
    }

    const sensors: SensorType[] = [
      'accelerometer', 'location', 'locationPhone', 'barometer', 'heartRate',
      'gyroscope', 'orientation', 'gravity', 'microphone', 'magnetometer',
    ];

    worker.postMessage({ files, videoDuration, sensors });
  });
}
