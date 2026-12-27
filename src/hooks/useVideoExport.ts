import { useRef, useState, useEffect, useCallback } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { drawHUD } from '@/lib/hud-render';
import { resolveFFmpegBaseURL } from '@/lib/ffmpeg-url';

export type ExportStatus = 'idle' | 'exporting' | 'done' | 'error';
export type ExportFormat = 'webm' | 'mp4';

let globalFFmpegPromise: Promise<FFmpeg> | null = null;

export async function preloadFFmpeg(): Promise<FFmpeg> {
  if (globalFFmpegPromise) return globalFFmpegPromise;

  globalFFmpegPromise = (async () => {
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => console.log('[ffmpeg]', message));

    const baseURL = resolveFFmpegBaseURL();

    const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
    if (hasSharedArrayBuffer) {
      await ffmpeg.load({
        coreURL:   await toBlobURL(`${baseURL}/ffmpeg-core-mt.js`, 'text/javascript'),
        wasmURL:   await toBlobURL(`${baseURL}/ffmpeg-core-mt.wasm`, 'application/wasm'),
        workerURL: await toBlobURL(`${baseURL}/ffmpeg-core-mt.worker.js`, 'text/javascript'),
      });
    } else {
      console.warn('[ffmpeg] SharedArrayBuffer not available — using single-threaded core.');
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
    }
    return ffmpeg;
  })().catch((err) => {
    globalFFmpegPromise = null;
    throw err;
  });

  return globalFFmpegPromise;
}

interface Options {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  syncOffset: number;
}

export function exportEndTime(trimEnd: number, videoDuration: number): number {
  return trimEnd > 0 ? trimEnd : videoDuration;
}

export function useVideoExport({ videoRef, syncOffset }: Options) {
  const [status, setStatus]           = useState<ExportStatus>('idle');
  const [progress, setProgress]       = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef       = useRef(false);
  const downloadUrlRef = useRef<string | null>(null);
  const ffmpegRef      = useRef<FFmpeg | null>(null);
  const bgCanvasRef    = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (status === 'exporting') {
      document.body.classList.add('is-exporting');
    } else {
      document.body.classList.remove('is-exporting');
    }
    return () => {
      document.body.classList.remove('is-exporting');
    };
  }, [status]);

  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
    };
  }, []);

  const loadFFmpeg = async () => {
    const ffmpeg = await preloadFFmpeg();
    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  const seekVideo = (video: HTMLVideoElement, time: number, timeoutMs = 4000) =>
    new Promise<void>((resolve, reject) => {
      if (Math.abs(video.currentTime - time) < 0.001) { resolve(); return; }
      let settled = false;
      const cleanup = () => {
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('error', onError);
        clearTimeout(timer);
      };
      const onSeeked = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Video seek failed'));
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`Video seek timed out at ${time.toFixed(3)}s`));
      }, timeoutMs);
      video.addEventListener('seeked', onSeeked);
      video.addEventListener('error', onError);
      video.currentTime = time;
    });

  const renderFrame = (
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    width: number,
    height: number,
    layoutMode: string,
    canvasBgColor: string,
    time: number,
    widgetScale: number,
    getFrame: ReturnType<typeof useTelemetryStore.getState>['getFrame'],
    widgets: ReturnType<typeof useHUDStore.getState>['widgets'],
    chartData: ReturnType<typeof useTelemetryStore.getState>['chartData'],
    trackPoints: ReturnType<typeof useTelemetryStore.getState>['trackPoints'],
    duration: number,
    videoDuration: number,
    _syncOffset: number,
    timeline: ReturnType<typeof useTelemetryStore.getState>['timeline'],
  ) => {
    const marginFillMode = useHUDStore.getState().marginFillMode;
    const splitScreen = useHUDStore.getState().splitScreen || 'none';
    const forceCanvas = (layoutMode === 'freeform' || layoutMode === 'grid') || splitScreen !== 'none';

    if (forceCanvas && canvasBgColor && canvasBgColor !== 'transparent') {
      ctx.fillStyle = canvasBgColor;
      ctx.fillRect(0, 0, width, height);
    } else if (forceCanvas) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    if (splitScreen === 'right') {
      const targetW = width / 2;
      const targetH = height;
      const vW = video.videoWidth, vH = video.videoHeight;
      if (vW && vH) {
        if (marginFillMode === 'blur') {
          ctx.save();
          ctx.filter = 'blur(40px) saturate(150%) opacity(0.4)';
          ctx.drawImage(video, 0, 0, targetW, targetH);
          ctx.restore();
        }
        const scale = Math.min(targetW / vW, targetH / vH);
        ctx.drawImage(video, (targetW - vW * scale) / 2, (targetH - vH * scale) / 2, vW * scale, vH * scale);
      }
    } else if (splitScreen === 'bottom') {
      const targetW = width;
      const targetH = height / 2;
      const vW = video.videoWidth, vH = video.videoHeight;
      if (vW && vH) {
        if (marginFillMode === 'blur') {
          ctx.save();
          ctx.filter = 'blur(40px) saturate(150%) opacity(0.4)';
          ctx.drawImage(video, 0, 0, targetW, targetH);
          ctx.restore();
        }
        const scale = Math.min(targetW / vW, targetH / vH);
        ctx.drawImage(video, (targetW - vW * scale) / 2, (targetH - vH * scale) / 2, vW * scale, vH * scale);
      }
    } else if (layoutMode === 'freeform' || layoutMode === 'grid') {
      const vW = video.videoWidth, vH = video.videoHeight;
      if (vW && vH) {
        if (marginFillMode === 'blur') {
          ctx.save();
          ctx.filter = 'blur(40px) saturate(150%) opacity(0.4)';
          ctx.drawImage(video, 0, 0, width, height);
          ctx.restore();
        }
        const scale = Math.min(width / vW, height / vH);
        ctx.drawImage(video, (width - vW * scale) / 2, (height - vH * scale) / 2, vW * scale, vH * scale);
      }
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    if (!bgCanvasRef.current) {
      bgCanvasRef.current = document.createElement('canvas');
    }
    const bgCanvas = bgCanvasRef.current;
    if (bgCanvas.width !== width || bgCanvas.height !== height) {
      bgCanvas.width = width;
      bgCanvas.height = height;
    }
    const bgCtx = bgCanvas.getContext('2d')!;
    bgCtx.drawImage(ctx.canvas, 0, 0);

    const telemetryTime = Math.max(0, time - _syncOffset);
    const frame = getFrame(telemetryTime);
    drawHUD(ctx, frame, widgets, width, height, layoutMode as 'docked' | 'freeform' | 'grid',
      chartData, trackPoints, telemetryTime, duration, videoDuration,
      _syncOffset, timeline, widgetScale, bgCanvas);
  };

  const startExport = useCallback(async (fps = 30, format: ExportFormat = 'mp4', quality = 12) => {
    const video = videoRef.current;
    if (!video) return;

    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);
    setErrorMessage(null);

    let writableStream: FileSystemWritableFileStream | null = null;
    if ('showSaveFilePicker' in window) {
      try {
        const fh = await (window as unknown as { showSaveFilePicker: (opts: unknown) => Promise<FileSystemFileHandle> }).showSaveFilePicker({
          suggestedName: `coaster-overlay.${format}`,
          types: [{ description: 'Video', accept: { [`video/${format}`]: [`.${format}`] } }],
        });
        writableStream = await fh.createWritable();
      } catch {
        return;
      }
    }

    setStatus('exporting');
    setProgress(0);
    abortRef.current = false;

    const wasPlaying = !video.paused;
    video.pause();

    let ffmpeg: FFmpeg | null = null;
    let encodingProgress: ((ev: { progress: number }) => void) | null = null;
    let totalFrames = 0;
    const writtenFrames: number[] = [];

    const cleanupVfs = async () => {
      if (!ffmpeg) return;
      if (encodingProgress) {
        try { ffmpeg.off('progress', encodingProgress); } catch { /* ignore */ }
        encodingProgress = null;
      }
      const deletions: Promise<unknown>[] = [
        ffmpeg.deleteFile('input.video').catch(() => undefined),
        ffmpeg.deleteFile('output.mp4').catch(() => undefined),
        ffmpeg.deleteFile('output.webm').catch(() => undefined),
      ];
      for (const i of writtenFrames) {
        deletions.push(ffmpeg.deleteFile(`frame_${String(i).padStart(6, '0')}.jpg`).catch(() => undefined));
      }
      await Promise.allSettled(deletions);
    };

    try {
      const { getFrame, chartData, trackPoints, duration, timeline } = useTelemetryStore.getState();
      const { widgets, layoutMode, canvasWidth, canvasHeight, canvasBgColor, allowOutsideBounds, splitScreen } = useHUDStore.getState();

      const forceCanvas = allowOutsideBounds || splitScreen !== 'none';
      const exportW = forceCanvas ? canvasWidth  : (video.videoWidth  || 1920);
      const exportH = forceCanvas ? canvasHeight : (video.videoHeight || 1080);

      const widgetScale = exportW / canvasWidth;

      const offscreen = document.createElement('canvas');
      offscreen.width  = exportW;
      offscreen.height = exportH;
      const ctx = offscreen.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const videoDuration = video.duration;
      const { trimStart, trimEnd } = usePlaybackStore.getState();
      const exportStart  = trimStart ?? 0;
      const exportEnd    = exportEndTime(trimEnd, videoDuration);
      const clipDuration = exportEnd - exportStart;
      const frames = Math.max(1, Math.floor(clipDuration * fps));
      totalFrames = frames;

      ffmpeg = await loadFFmpeg();
      if (abortRef.current) throw new Error('cancelled');

      console.log('[export] Loading source video for audio…');
      setProgress(2);
      await ffmpeg.writeFile('input.video', await fetchFile(video.src));
      if (abortRef.current) throw new Error('cancelled');
      setProgress(5);

      for (let i = 0; i < totalFrames; i++) {
        if (abortRef.current) break;

        const time = exportStart + i / fps;
        await seekVideo(video, time);
        if (abortRef.current) break;

        renderFrame(ctx, video, exportW, exportH, layoutMode, canvasBgColor,
          time, widgetScale, getFrame, widgets, chartData, trackPoints,
          duration, videoDuration, syncOffset, timeline);

        const blob = await new Promise<Blob | null>(r => offscreen.toBlob(r, 'image/jpeg', 0.93));
        if (blob) {
          await ffmpeg.writeFile(`frame_${String(i).padStart(6, '0')}.jpg`, new Uint8Array(await blob.arrayBuffer()));
          writtenFrames.push(i);
        }

        setProgress(5 + Math.round(((i + 1) / totalFrames) * 55));
      }

      if (abortRef.current) throw new Error('cancelled');
      setProgress(60);

      encodingProgress = ({ progress: p }: { progress: number }) => setProgress(60 + Math.round(p * 40));
      ffmpeg.on('progress', encodingProgress);

      if (format === 'mp4') {
        await ffmpeg.exec([
          '-framerate', `${fps}`,
          '-i', 'frame_%06d.jpg',
          '-ss', `${exportStart}`,
          '-i', 'input.video',
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', `${quality}`,
          '-c:a', 'aac',
          '-map', '0:v:0',
          '-map', '1:a:0?',
          '-pix_fmt', 'yuv420p',
          '-t', `${clipDuration}`,
          '-movflags', '+faststart',
          '-shortest',
          'output.mp4',
        ]);
      } else {
        const vp9Crf = quality >= 24 ? 24 : quality >= 12 ? 33 : 40;
        await ffmpeg.exec([
          '-framerate', `${fps}`,
          '-i', 'frame_%06d.jpg',
          '-ss', `${exportStart}`,
          '-i', 'input.video',
          '-c:v', 'libvpx-vp9',
          '-b:v', '0',
          '-crf', `${vp9Crf}`,
          '-c:a', 'libopus',
          '-map', '0:v:0',
          '-map', '1:a:0?',
          '-pix_fmt', 'yuv420p',
          '-t', `${clipDuration}`,
          '-shortest',
          'output.webm',
        ]);
      }

      const outFile = format === 'mp4' ? 'output.mp4' : 'output.webm';
      const mimeType = format === 'mp4' ? 'video/mp4' : 'video/webm';
      const data = await ffmpeg.readFile(outFile);
      const outputBlob = new Blob([data as unknown as BlobPart], { type: mimeType });

      if (writableStream) {
        await writableStream.write(outputBlob);
      } else {
        const url = URL.createObjectURL(outputBlob);
        downloadUrlRef.current = url;
        setDownloadUrl(url);
      }

      if (writableStream) await writableStream.close();
      setStatus('done');
      setProgress(100);

    } catch (err) {
      console.error('[export] Failed:', err);
      if (writableStream) { try { await writableStream.abort(); } catch { /* */ } }
      if (err instanceof Error && err.message === 'cancelled') {
        setStatus('idle');
        setProgress(0);
      } else {
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    } finally {
      await cleanupVfs();
      if (wasPlaying) video.play().catch(() => {});
    }
  }, [videoRef, syncOffset]);

  const cancelExport = useCallback(() => { abortRef.current = true; }, []);

  const resetExport = useCallback(() => {
    setStatus('idle');
    setProgress(0);
    setErrorMessage(null);
  }, []);

  return { status, progress, downloadUrl, startExport, cancelExport, errorMessage, exportedFilePath: null as string | null, resetExport };
}
