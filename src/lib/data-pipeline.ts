import type { DetectedFile, ProcessedTelemetry, SensorType } from './types';
import { getCurrentSessionId, isSessionActive } from './session';

type ProgressCallback = (progress: number, message: string) => void;

export interface PipelineOptions {
  signal?: AbortSignal;
}

export async function runPipeline(
  detectedFiles: DetectedFile[],
  videoDuration?: number,
  onProgress?: ProgressCallback,
  options?: PipelineOptions,
): Promise<ProcessedTelemetry> {
  const sessionId = getCurrentSessionId();

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' });

    const cleanup = () => {
      worker.terminate();
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      cleanup();
      reject(new Error('Telemetry processing was aborted.'));
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        worker.terminate();
        reject(new Error('Telemetry processing was aborted.'));
        return;
      }
      options.signal.addEventListener('abort', onAbort);
    }

    worker.onmessage = (e: MessageEvent) => {
      // Guard against stale results if session changed
      if (!isSessionActive(sessionId)) {
        cleanup();
        reject(new Error('Pipeline execution was superseded by a newer session.'));
        return;
      }

      const { type } = e.data;
      if (type === 'progress') {
        onProgress?.(e.data.progress, e.data.message);
      } else if (type === 'done') {
        onProgress?.(100, 'Done');
        resolve(e.data.result);
        cleanup();
      } else if (type === 'error') {
        reject(new Error(e.data.error));
        cleanup();
      }
    };

    worker.onerror = (err) => {
      cleanup();
      reject(err);
    };

    const files: Record<string, File> = {};
    for (const f of detectedFiles) {
      files[f.sensor] = f.file;
    }

    const sensors: SensorType[] = [
      'accelerometer', 'location', 'locationPhone', 'barometer', 'heartRate',
      'gyroscope', 'orientation', 'gravity', 'microphone', 'magnetometer',
    ];

    worker.postMessage({ files, videoDuration, sensors, sessionId });
  });
}
