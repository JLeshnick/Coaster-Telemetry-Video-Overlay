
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
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const abortRef = useRef(false);
  const downloadUrlRef = useRef<string | null>(null);
  const ffmpegRef = useRef<FFmpeg | null>(null);

  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
    };
  }, []);

  const loadFFmpeg = async () => {
    if (ffmpegRef.current) return ffmpegRef.current;
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => console.log('[ffmpeg]', message));

    // Check if SharedArrayBuffer is available (requires COOP/COEP headers)
    const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';

    if (hasSharedArrayBuffer) {
      // Multi-threaded core (faster, requires SharedArrayBuffer / cross-origin isolation)
      await ffmpeg.load({
        coreURL: '/node_modules/@ffmpeg/core-mt/dist/umd/ffmpeg-core.js',
        wasmURL: '/node_modules/@ffmpeg/core-mt/dist/umd/ffmpeg-core.wasm',
        workerURL: '/node_modules/@ffmpeg/core-mt/dist/umd/ffmpeg-core.worker.js',
      });
    } else {
      // Single-threaded fallback
      console.warn('[ffmpeg] SharedArrayBuffer not available, using single-threaded core. Add COOP/COEP headers to vite.config.ts for better performance.');
      await ffmpeg.load({
        coreURL: '/node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js',
        wasmURL: '/node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.wasm',
      });
    }

    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  const startExport = useCallback(async (fps = 30, format: ExportFormat = 'mp4', quality = 12) => {
    const video = videoRef.current;
    if (!video) return;

    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);

    let fileHandle: any = null;
    let writableStream: any = null;
    
    if ('showSaveFilePicker' in window) {
      try {
        fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: `coaster-overlay.${format}`,
          types: [{
            description: 'Video',
            accept: { [`video/${format}`]: [`.${format}`] },
          }],
        });
        writableStream = await fileHandle.createWritable();
      } catch (err) {
        console.warn('Save file picker cancelled or failed', err);
        return;
      }
    }

    setStatus('exporting');
    setProgress(0);
    abortRef.current = false;

    try {
      const { getFrame, chartData, trackPoints, duration, timeline } = useTelemetryStore.getState();
      const widgets = useHUDStore.getState().widgets;
      const layoutMode = useHUDStore.getState().layoutMode;
      const canvasWidth = useHUDStore.getState().canvasWidth;
      const canvasHeight = useHUDStore.getState().canvasHeight;
      const canvasBgColor = useHUDStore.getState().canvasBgColor;

      const width = (layoutMode === 'freeform' || layoutMode === 'grid') ? canvasWidth : (video.videoWidth || 1920);
      const height = (layoutMode === 'freeform' || layoutMode === 'grid') ? canvasHeight : (video.videoHeight || 1080);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;

      const videoDuration = video.duration;
      const { trimStart, trimEnd } = usePlaybackStore.getState();
      const exportStart = trimStart || 0;
      const exportEnd = trimEnd || videoDuration;
      const totalFrames = Math.floor((exportEnd - exportStart) * fps);

      // Deterministic wait for seek
      const seekVideo = (time: number) => {
        return new Promise<void>((resolve) => {
          video.currentTime = time;
          video.onseeked = () => resolve();
        });
      };

      if (format === 'mp4') {
        const ffmpeg = await loadFFmpeg();
        // create a video src file
        await ffmpeg.writeFile('input.mov', await fetchFile(video.src));
        
        // Write raw frames to ffmpeg
        // For OOM prevention, we should pipe images, but ffmpeg.wasm uses a virtual file system.
        // We'll process in chunks of 30 frames to avoid OOM, or just stream to a pipe if possible.
        // Actually ffmpeg image2pipe is better.
        // Wait, standard ffmpeg.wasm doesn't easily support stdin streaming in JS without careful chunking.
        // Let's write frames as %d.jpg
        
        // Track encoding progress (maps 50-100% of the progress bar)
        const encodingProgressHandler = ({ progress: p }: { progress: number }) => {
          setProgress(50 + Math.round(p * 50));
        };
        ffmpeg.on('progress', encodingProgressHandler);

        for (let i = 0; i < totalFrames; i++) {
          if (abortRef.current) break;
          const time = exportStart + i / fps;
          await seekVideo(time);

          if ((layoutMode === 'freeform' || layoutMode === 'grid') && canvasBgColor) {
            ctx.fillStyle = canvasBgColor;
            ctx.fillRect(0, 0, width, height);
          } else {
            ctx.clearRect(0, 0, width, height);
          }
          
          if (layoutMode === 'freeform' || layoutMode === 'grid') {
            const vW = video.videoWidth;
            const vH = video.videoHeight;
            const scale = Math.min(width / vW, height / vH);
            const sW = vW * scale;
            const sH = vH * scale;
            const x = (width - sW) / 2;
            const y = (height - sH) / 2;
            ctx.drawImage(video, x, y, sW, sH);
          } else {
            ctx.drawImage(video, 0, 0, width, height);
          }
          
          const telemetryTime = Math.max(0, time - syncOffset);
          const frame = getFrame(telemetryTime);
          
          drawHUD(
            ctx, frame, widgets, width, height, layoutMode, 
            chartData, trackPoints, telemetryTime, duration, videoDuration, syncOffset, timeline
          );

          const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.9));
          if (blob) {
            const buffer = await blob.arrayBuffer();
            await ffmpeg.writeFile(`frame_${i}.jpg`, new Uint8Array(buffer));
          }
          
          setProgress(Math.round(((i + 1) / totalFrames) * 50)); // 50% for rendering frames
        }

        if (abortRef.current) {
          throw new Error('Export cancelled');
        }

        setProgress(50);

        // Run ffmpeg
        // audio from original video
        await ffmpeg.exec([
          '-framerate', `${fps}`,
          '-i', 'frame_%d.jpg',
          '-ss', `${exportStart}`,
          '-t', `${exportEnd - exportStart}`,
          '-i', 'input.mov',
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', `${quality}`,
          '-c:a', 'aac',
          '-map', '0:v:0',
          '-map', '1:a:0?',
          '-pix_fmt', 'yuv420p',
          '-shortest',
          'output.mp4'
        ]);

        ffmpeg.off('progress', encodingProgressHandler);

        const data = await ffmpeg.readFile('output.mp4');
        const mp4Blob = new Blob([(data as Uint8Array).buffer], { type: 'video/mp4' });
        
        if (writableStream) {
          await writableStream.write(mp4Blob);
        } else {
          const url = URL.createObjectURL(mp4Blob);
          downloadUrlRef.current = url;
          setDownloadUrl(url);
        }
        
        // Cleanup
        ffmpeg.deleteFile('output.mp4');
        ffmpeg.deleteFile('input.mov');
        for (let i = 0; i < totalFrames; i++) {
           try { ffmpeg.deleteFile(`frame_${i}.jpg`); } catch { /* ignore */ }
        }

      } else {
        // Fast path: WebM via MediaRecorder (but deterministic)
        // MediaRecorder doesn't support offline deterministic easily, so we fallback to real-time.
        video.pause();
        await seekVideo(exportStart);
        video.play();
        
        const stream = canvas.captureStream(fps);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: quality * 1000000 });
        
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = async (e) => { 
          if (e.data.size > 0) {
            if (writableStream) {
              await writableStream.write(e.data);
            } else {
              chunks.push(e.data);
            }
          } 
        };
        
        recorder.start();

        await new Promise<void>((resolve, reject) => {
          const renderLoop = () => {
            if (abortRef.current || video.ended || video.currentTime >= exportEnd) {
              video.pause();
              recorder.stop();
              return;
            }

            if ((layoutMode === 'freeform' || layoutMode === 'grid') && canvasBgColor) {
              ctx.fillStyle = canvasBgColor;
              ctx.fillRect(0, 0, width, height);
            } else {
              ctx.clearRect(0, 0, width, height);
            }

            if (layoutMode === 'freeform' || layoutMode === 'grid') {
               const vW = video.videoWidth;
               const vH = video.videoHeight;
               const scale = Math.min(width / vW, height / vH);
               const sW = vW * scale;
               const sH = vH * scale;
               const x = (width - sW) / 2;
               const y = (height - sH) / 2;
               ctx.drawImage(video, x, y, sW, sH);
            } else {
               ctx.drawImage(video, 0, 0, width, height);
            }
            
            const telemetryTime = Math.max(0, video.currentTime - syncOffset);
            const frame = getFrame(telemetryTime);
            
            drawHUD(
              ctx, frame, widgets, width, height, layoutMode, 
              chartData, trackPoints, telemetryTime, duration, videoDuration, syncOffset, timeline
            );

            const currentProg = ((video.currentTime - exportStart) / (exportEnd - exportStart)) * 100;
            setProgress(Math.max(0, Math.min(100, Math.round(currentProg))));
            requestAnimationFrame(renderLoop);
          };

          recorder.onstop = () => resolve();
          requestAnimationFrame(renderLoop);
        });

        if (writableStream) {
          // done
        } else {
          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          downloadUrlRef.current = url;
          setDownloadUrl(url);
        }
      }

      if (writableStream) {
        await writableStream.close();
      }
      setStatus('done');
      setProgress(100);

    } catch (err) {
      console.error('Export failed', err);
      if (writableStream) {
         try { await writableStream.abort(); } catch { /* ignore */ }
      }
      setStatus('error');
    }
  }, [videoRef, syncOffset]);

  const cancelExport = () => { abortRef.current = true; };

  return { status, progress, downloadUrl, startExport, cancelExport };
}
