import { useRef, useState, useEffect, useCallback } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { drawHUD } from '@/lib/hud-render';

export type ExportStatus = 'idle' | 'exporting' | 'done' | 'error';
export type ExportFormat = 'webm' | 'mp4';

let globalFFmpegPromise: Promise<FFmpeg> | null = null;

export async function preloadFFmpeg(): Promise<FFmpeg> {
  if (globalFFmpegPromise) return globalFFmpegPromise;

  globalFFmpegPromise = (async () => {
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => console.log('[ffmpeg]', message));

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
    const baseURL = `${origin}${base}/ffmpeg`;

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

export function useVideoExport({ videoRef, syncOffset }: Options) {
  const [status, setStatus]           = useState<ExportStatus>('idle');
  const [progress, setProgress]       = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportedFilePath, setExportedFilePath] = useState<string | null>(null);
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

  // ── FFmpeg loader (WASM Fallback) ─────────────────────────────────────────────
  const loadFFmpeg = async () => {
    const ffmpeg = await preloadFFmpeg();
    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  // ── Reliable seek: waits for seeked event (WASM Fallback) ─────────────────────
  const seekVideo = (video: HTMLVideoElement, time: number) =>
    new Promise<void>((resolve) => {
      if (Math.abs(video.currentTime - time) < 0.001) { resolve(); return; }
      const done = () => { video.removeEventListener('seeked', done); resolve(); };
      video.addEventListener('seeked', done);
      video.currentTime = time;
    });

  // ── Shared per-frame compositor (WASM Fallback) ───────────────────────────────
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

    // Background
    if (forceCanvas && canvasBgColor && canvasBgColor !== 'transparent') {
      ctx.fillStyle = canvasBgColor;
      ctx.fillRect(0, 0, width, height);
    } else if (forceCanvas) {
      // Fallback to solid black to prevent background video bleed-through
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    // Video frame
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
          // Draw stretched blurred background video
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

    // Capture background for glassmorphism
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

    // HUD overlay
    const telemetryTime = Math.max(0, time - _syncOffset);
    const frame = getFrame(telemetryTime);
    drawHUD(ctx, frame, widgets, width, height, layoutMode as any,
      chartData, trackPoints, telemetryTime, duration, videoDuration,
      _syncOffset, timeline, widgetScale, bgCanvas);
  };

  // ── Main export ──────────────────────────────────────────────────────────────
  const startExport = useCallback(async (fps = 30, format: ExportFormat = 'mp4', quality = 12) => {
    const video = videoRef.current;
    if (!video) return;

    setExportedFilePath(null);

    const electronAPI = (window as any).electronAPI;

    // =========================================================================
    // 1. ELECTRON NATIVE EXPORT PIPELINE
    // =========================================================================
    if (electronAPI) {
      const videoFile = useProjectStore.getState().videoFile;
      const videoFilePath = useProjectStore.getState().videoFilePath;
      
      // Resolve the actual filesystem path for the video file
      // We store the path separately to avoid IndexedDB serialization issues
      let inputVideoPath = videoFilePath || '';
      
      // Fallback to File object path (for traditional file inputs)
      if (!inputVideoPath && videoFile) {
        inputVideoPath = (videoFile as any)?.path || '';
        console.log('[export] Using fallback video path:', inputVideoPath);
      }
      
      console.log('[export] Final inputVideoPath:', inputVideoPath);
      
      if (!inputVideoPath) {
        setStatus('error');
        setErrorMessage('Cannot resolve video file path. Please re-select your video file using the file picker (click the video upload area).');
        console.error('[export] Cannot resolve absolute video file path for native export.');
        return;
      }
      
      // Verify the file exists (macOS specific check)
      console.log('[export] Checking if file exists at path:', inputVideoPath);
      
      // Check if file exists using Electron's IPC
      const fileExists = await electronAPI.checkFileExists?.(inputVideoPath);
      console.log('[export] File exists:', fileExists);
      
      if (fileExists === false) {
        setStatus('error');
        setErrorMessage(`Video file not found at: ${inputVideoPath}. Please re-select your video file.`);
        console.error('[export] Video file not found at path:', inputVideoPath);
        return;
      }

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
      const exportEnd    = trimEnd ?? videoDuration;
      const clipDuration = exportEnd - exportStart;
      const totalFrames  = Math.max(1, Math.floor(clipDuration * fps));

      const exportId = Math.random().toString(36).substring(7);
      abortRef.current = false;

      // Quality values are CRF for libx264 (lower is better, e.g. 18).
      // Quality input from select defaults to strings: "18", "23", "28".
      const numQuality = Number(quality);

      const startResult = await electronAPI.startExport({
        exportId,
        inputVideoPath,
        exportW,
        exportH,
        trimStart: exportStart,
        trimEnd: exportEnd,
        fps,
        format,
        quality: numQuality,
        projectName: useProjectStore.getState().projectName
      });

      if (startResult.status === 'cancelled') {
        setStatus('idle');
        return;
      }

      setStatus('exporting');
      setProgress(0);

      let cleanUpProgress: any = null;
      let cleanUpDone: any = null;
      let cleanUpError: any = null;
      let framesFinished = false;

      const exportPromise = new Promise<void>((resolve, reject) => {
        cleanUpProgress = electronAPI.onExportProgress((data: any) => {
          if (data.exportId === exportId && framesFinished) {
            // Native encoding represents 90%-100% of final export progress
            setProgress(90 + Math.round(data.progress * 0.1));
          }
        });

        cleanUpDone = electronAPI.onExportDone((data: any) => {
          if (data.exportId === exportId) {
            setExportedFilePath(data.outputVideoPath);
            resolve();
          }
        });

        cleanUpError = electronAPI.onExportError((data: any) => {
          if (data.exportId === exportId) {
            const errorMsg = data.error || `FFmpeg failed with code ${data.code}`;
            console.error('[export] FFmpeg error:', errorMsg);
            setErrorMessage(errorMsg);
            reject(new Error(errorMsg));
          }
        });
      });

      const wasPlaying = !video.paused;
      video.pause();

      try {
        for (let i = 0; i < totalFrames; i++) {
          if (abortRef.current) {
            electronAPI.cancelExport(exportId);
            throw new Error('cancelled');
          }

          const time = exportStart + i / fps;
          
          // Seek video frame
          await seekVideo(video, time);
          
          // Render frame (handles background, video compositing, and HUD drawing)
          renderFrame(ctx, video, exportW, exportH, layoutMode, canvasBgColor,
            time, widgetScale, getFrame, widgets, chartData, trackPoints,
            duration, videoDuration, syncOffset, timeline);

          const imgData = ctx.getImageData(0, 0, exportW, exportH).data;
          
          // Await the frame write — sendFrameChunk now uses ipcRenderer.invoke,
          // which waits for the main-process to confirm the frame was written to
          // FFmpeg stdin (with backpressure). This prevents finishExport from
          // being sent before all frames have been flushed.
          await electronAPI.sendFrameChunk(exportId, new Uint8Array(imgData.buffer).buffer);

          // Update rendering progress (representing 0% to 90% of total timeline)
          setProgress(Math.round((i / totalFrames) * 90));
        }

        if (abortRef.current) {
          electronAPI.cancelExport(exportId);
          throw new Error('cancelled');
        }

        // Mark frames as finished to allow FFmpeg progress events to take over 90%-100%
        framesFinished = true;

        // Signal EOF to FFmpeg stdin to start final encode pass
        electronAPI.finishExport(exportId);

        // Wait for native completion
        await exportPromise;

        setStatus('done');
        setProgress(100);
      } catch (err) {
        console.error('[export] Native export failed:', err);
        if (err instanceof Error && err.message === 'cancelled') {
          setStatus('idle');
          setProgress(0);
        } else {
          setStatus('error');
        }
      } finally {
        if (cleanUpProgress) cleanUpProgress();
        if (cleanUpDone) cleanUpDone();
        if (cleanUpError) cleanUpError();
        if (wasPlaying) video.play().catch(() => {});
      }
      return;
    }

    // =========================================================================
    // 2. BROWSER WASM FALLBACK EXPORT PIPELINE
    // =========================================================================
    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);

    let writableStream: any = null;
    if ('showSaveFilePicker' in window) {
      try {
        const fh = await (window as any).showSaveFilePicker({
          suggestedName: `coaster-overlay.${format}`,
          types: [{ description: 'Video', accept: { [`video/${format}`]: [`.${format}`] } }],
        });
        writableStream = await fh.createWritable();
      } catch {
        return; // User cancelled
      }
    }

    setStatus('exporting');
    setProgress(0);
    abortRef.current = false;

    const wasPlaying = !video.paused;
    video.pause();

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
      const exportEnd    = trimEnd ?? videoDuration;
      const clipDuration = exportEnd - exportStart;
      const totalFrames  = Math.max(1, Math.floor(clipDuration * fps));

      const ffmpeg = await loadFFmpeg();
      if (abortRef.current) throw new Error('cancelled');

      console.log('[export] Loading source video for audio…');
      setProgress(2);
      await ffmpeg.writeFile('input.video', await fetchFile(video.src));
      if (abortRef.current) throw new Error('cancelled');
      setProgress(5);

      // Render frames → JPEG files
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
        }

        setProgress(5 + Math.round(((i + 1) / totalFrames) * 55));
      }

      if (abortRef.current) throw new Error('cancelled');
      setProgress(60);

      const encodingProgress = ({ progress: p }: { progress: number }) => setProgress(60 + Math.round(p * 40));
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
          '-c:v', 'libvpx-vp9',
          '-b:v', '0',
          '-crf', `${vp9Crf}`,
          '-pix_fmt', 'yuv420p',
          '-t', `${clipDuration}`,
          'output.webm',
        ]);
      }

      ffmpeg.off('progress', encodingProgress);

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

      // Cleanup
      try { ffmpeg.deleteFile(outFile); }       catch { /* ignore */ }
      try { ffmpeg.deleteFile('input.video'); }  catch { /* ignore */ }
      for (let i = 0; i < totalFrames; i++) {
        try { ffmpeg.deleteFile(`frame_${String(i).padStart(6, '0')}.jpg`); } catch { /* ignore */ }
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
      }
    } finally {
      if (wasPlaying) video.play().catch(() => {});
    }
  }, [videoRef, syncOffset]);

  const cancelExport = useCallback(() => { abortRef.current = true; }, []);

  const resetExport = useCallback(() => {
    setStatus('idle');
    setProgress(0);
    setErrorMessage(null);
    setExportedFilePath(null);
  }, []);

  return { status, progress, downloadUrl, startExport, cancelExport, errorMessage, exportedFilePath, resetExport };
}
