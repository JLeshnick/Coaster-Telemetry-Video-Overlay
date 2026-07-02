
import { useRef, useState, useCallback, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { drawHUD } from '@/lib/hud-render';

export type ExportStatus = 'idle' | 'exporting' | 'done' | 'error';
export type ExportFormat = 'webm' | 'mp4';

interface Options {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  syncOffset: number;
}

export function useVideoExport({ videoRef, syncOffset }: Options) {
  const [status, setStatus]       = useState<ExportStatus>('idle');
  const [progress, setProgress]   = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const abortRef        = useRef(false);
  const downloadUrlRef  = useRef<string | null>(null);
  const ffmpegRef       = useRef<FFmpeg | null>(null);

  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
    };
  }, []);

  // ── FFmpeg loader (from /public/ffmpeg/ so Vite serves them correctly) ──────
  const loadFFmpeg = async () => {
    if (ffmpegRef.current) return ffmpegRef.current;
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => console.log('[ffmpeg]', message));

    // SharedArrayBuffer is only available in cross-origin isolated contexts
    // (requires COOP/COEP headers — set in vite.config.ts).
    const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';

    if (hasSharedArrayBuffer) {
      // Multi-threaded core — files are served from /public/ffmpeg/ (Vite serves public/ at root)
      await ffmpeg.load({
        coreURL: '/ffmpeg/ffmpeg-core-mt.js',
        wasmURL: '/ffmpeg/ffmpeg-core-mt.wasm',
        workerURL: '/ffmpeg/ffmpeg-core-mt.worker.js',
      });
    } else {
      // Single-threaded fallback
      console.warn('[ffmpeg] SharedArrayBuffer not available — falling back to single-threaded core.');
      await ffmpeg.load({
        coreURL: '/ffmpeg/ffmpeg-core.js',
        wasmURL: '/ffmpeg/ffmpeg-core.wasm',
      });
    }

    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  // ── Reliable seek: resolves only after the video has decoded the new frame ──
  const seekVideo = (video: HTMLVideoElement, time: number) => {
    return new Promise<void>((resolve) => {
      if (Math.abs(video.currentTime - time) < 0.001) { resolve(); return; }
      const onSeeked = () => { video.removeEventListener('seeked', onSeeked); resolve(); };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = time;
    });
  };

  // ── Shared per-frame canvas compositor ──────────────────────────────────────
  const renderFrame = (
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    width: number, height: number,
    layoutMode: string,
    canvasBgColor: string,
    time: number,
    getFrame: ReturnType<typeof useTelemetryStore.getState>['getFrame'],
    widgets: ReturnType<typeof useHUDStore.getState>['widgets'],
    chartData: ReturnType<typeof useTelemetryStore.getState>['chartData'],
    trackPoints: ReturnType<typeof useTelemetryStore.getState>['trackPoints'],
    duration: number,
    videoDuration: number,
    _syncOffset: number,
    timeline: ReturnType<typeof useTelemetryStore.getState>['timeline'],
  ) => {
    // Background
    if ((layoutMode === 'freeform' || layoutMode === 'grid') && canvasBgColor && canvasBgColor !== 'transparent') {
      ctx.fillStyle = canvasBgColor;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    // Video frame
    if (layoutMode === 'freeform' || layoutMode === 'grid') {
      const vW = video.videoWidth;
      const vH = video.videoHeight;
      if (vW && vH) {
        const scale = Math.min(width / vW, height / vH);
        const sW = vW * scale, sH = vH * scale;
        const x = (width - sW) / 2, y = (height - sH) / 2;
        ctx.drawImage(video, x, y, sW, sH);
      }
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    // HUD overlay
    const telemetryTime = Math.max(0, time - _syncOffset);
    const frame = getFrame(telemetryTime);
    drawHUD(ctx, frame, widgets, width, height, layoutMode as any,
      chartData, trackPoints, telemetryTime, duration, videoDuration, _syncOffset, timeline);
  };

  // ── startExport ──────────────────────────────────────────────────────────────
  const startExport = useCallback(async (fps = 30, format: ExportFormat = 'mp4', quality = 12) => {
    const video = videoRef.current;
    if (!video) return;

    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);

    // ── File System Access API save picker (optional, Chrome only) ──────────
    let writableStream: any = null;
    if ('showSaveFilePicker' in window) {
      try {
        const fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: `coaster-overlay.${format}`,
          types: [{ description: 'Video', accept: { [`video/${format}`]: [`.${format}`] } }],
        });
        writableStream = await fileHandle.createWritable();
      } catch (err) {
        console.warn('Save file picker cancelled or failed', err);
        return; // User cancelled the dialog
      }
    }

    setStatus('exporting');
    setProgress(0);
    abortRef.current = false;

    // Pause video during export so seeks are reliable
    const wasPlaying = !video.paused;
    video.pause();

    try {
      const { getFrame, chartData, trackPoints, duration, timeline } = useTelemetryStore.getState();
      const { widgets, layoutMode, canvasWidth, canvasHeight, canvasBgColor } = useHUDStore.getState();

      // Canvas dimensions: freeform/grid use custom size, otherwise match video
      const width  = (layoutMode === 'freeform' || layoutMode === 'grid') ? canvasWidth  : (video.videoWidth  || 1920);
      const height = (layoutMode === 'freeform' || layoutMode === 'grid') ? canvasHeight : (video.videoHeight || 1080);

      const offscreen = document.createElement('canvas');
      offscreen.width  = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d')!;

      const videoDuration = video.duration;
      const { trimStart, trimEnd } = usePlaybackStore.getState();
      const exportStart  = trimStart ?? 0;
      const exportEnd    = trimEnd   ?? videoDuration;
      const clipDuration = exportEnd - exportStart;
      const totalFrames  = Math.max(1, Math.floor(clipDuration * fps));

      // ────────────────────────────────────────────────────────────────────────
      // MP4 path: seek-per-frame → JPEG → ffmpeg libx264
      // ────────────────────────────────────────────────────────────────────────
      if (format === 'mp4') {
        const ffmpeg = await loadFFmpeg();

        if (abortRef.current) throw new Error('Export cancelled');

        // Write the source video into ffmpeg FS for audio extraction
        console.log('[export] Loading source video into ffmpeg FS…');
        setProgress(2);
        await ffmpeg.writeFile('input.video', await fetchFile(video.src));
        if (abortRef.current) throw new Error('Export cancelled');
        setProgress(5);

        // Track encoding progress (maps 60–100%)
        const encodingProgressHandler = ({ progress: p }: { progress: number }) => {
          setProgress(60 + Math.round(p * 40));
        };
        ffmpeg.on('progress', encodingProgressHandler);

        // Render frames 0–59%
        for (let i = 0; i < totalFrames; i++) {
          if (abortRef.current) break;

          const time = exportStart + i / fps;
          await seekVideo(video, time);
          if (abortRef.current) break;

          renderFrame(ctx, video, width, height, layoutMode, canvasBgColor,
            time, getFrame, widgets, chartData, trackPoints,
            duration, videoDuration, syncOffset, timeline);

          const blob = await new Promise<Blob | null>(r => offscreen.toBlob(r, 'image/jpeg', 0.92));
          if (blob) {
            const buf = await blob.arrayBuffer();
            await ffmpeg.writeFile(`frame_${String(i).padStart(6, '0')}.jpg`, new Uint8Array(buf));
          }

          setProgress(5 + Math.round(((i + 1) / totalFrames) * 55));
        }

        if (abortRef.current) throw new Error('Export cancelled');

        setProgress(60);
        console.log('[export] Encoding with ffmpeg…');

        await ffmpeg.exec([
          '-framerate', `${fps}`,
          '-i', 'frame_%06d.jpg',
          '-itsoffset', `${exportStart}`,   // sync audio to trimmed section
          '-i', 'input.video',
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', `${quality}`,
          '-c:a', 'aac',
          '-map', '0:v:0',
          '-map', '1:a:0?',
          '-pix_fmt', 'yuv420p',
          '-t', `${clipDuration}`,           // trim to export length
          '-movflags', '+faststart',
          'output.mp4',
        ]);

        ffmpeg.off('progress', encodingProgressHandler);

        const data    = await ffmpeg.readFile('output.mp4');
        const mp4Blob = new Blob([(data as Uint8Array).buffer], { type: 'video/mp4' });

        if (writableStream) {
          await writableStream.write(mp4Blob);
        } else {
          const url = URL.createObjectURL(mp4Blob);
          downloadUrlRef.current = url;
          setDownloadUrl(url);
        }

        // Cleanup ffmpeg FS
        try { ffmpeg.deleteFile('output.mp4'); }      catch { /* ignore */ }
        try { ffmpeg.deleteFile('input.video'); }     catch { /* ignore */ }
        for (let i = 0; i < totalFrames; i++) {
          try { ffmpeg.deleteFile(`frame_${String(i).padStart(6, '0')}.jpg`); } catch { /* ignore */ }
        }

      // ────────────────────────────────────────────────────────────────────────
      // WebM path: seek-per-frame (frame-accurate) → VideoEncoder → WebM muxer
      // Falls back to MediaRecorder real-time if VideoEncoder unavailable.
      // ────────────────────────────────────────────────────────────────────────
      } else {

        // ── Try VideoEncoder (frame-accurate, async, no audio) ───────────────
        //    VideoEncoder + WebM muxer would be ideal but requires a muxer lib.
        //    For now: seek-per-frame + canvas.captureStream(0) + MediaRecorder
        //    trick: we feed frames manually by seeking and calling
        //    stream.getVideoTracks()[0].requestFrame() (Chrome 94+).
        //    This is frame-accurate unlike the old real-time play approach.
        const stream      = offscreen.captureStream(0); // 0 = manual frame push
        const mimeType    = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const bitrate     = quality * 1_000_000;
        const recorder    = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
        const chunks: BlobPart[] = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            if (writableStream) writableStream.write(e.data);
            else chunks.push(e.data);
          }
        };

        const videoTrack = stream.getVideoTracks()[0];
        const canPushFrames = typeof (videoTrack as any).requestFrame === 'function';

        recorder.start();

        for (let i = 0; i < totalFrames; i++) {
          if (abortRef.current) break;

          const time = exportStart + i / fps;
          await seekVideo(video, time);
          if (abortRef.current) break;

          renderFrame(ctx, video, width, height, layoutMode, canvasBgColor,
            time, getFrame, widgets, chartData, trackPoints,
            duration, videoDuration, syncOffset, timeline);

          // Push the painted canvas frame into the MediaRecorder stream
          if (canPushFrames) {
            (videoTrack as any).requestFrame();
          }

          // Give MediaRecorder time to consume the frame
          await new Promise<void>(r => setTimeout(r, 0));

          setProgress(Math.round(((i + 1) / totalFrames) * 100));
        }

        await new Promise<void>(resolve => {
          recorder.onstop = () => resolve();
          recorder.stop();
        });

        if (!writableStream) {
          const blob = new Blob(chunks, { type: mimeType });
          const url  = URL.createObjectURL(blob);
          downloadUrlRef.current = url;
          setDownloadUrl(url);
        }
      }

      if (writableStream) await writableStream.close();

      setStatus('done');
      setProgress(100);

    } catch (err) {
      console.error('[export] Export failed:', err);
      if (writableStream) { try { await writableStream.abort(); } catch { /* ignore */ } }
      if (!(err instanceof Error && err.message === 'Export cancelled')) {
        setStatus('error');
      } else {
        setStatus('idle');
        setProgress(0);
      }
    } finally {
      // Restore video state
      if (wasPlaying) video.play().catch(() => {});
    }
  }, [videoRef, syncOffset]);

  const cancelExport = useCallback(() => { abortRef.current = true; }, []);

  return { status, progress, downloadUrl, startExport, cancelExport };
}
