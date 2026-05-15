import { useRef, useState, useCallback } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS, TIMELINE_HZ } from '@/lib/constants';
import type { TelemetryFrame, MetricKey } from '@/lib/types';

export type ExportStatus = 'idle' | 'exporting' | 'done' | 'error';

interface Options {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  syncOffset: number;
}

function drawHUD(
  ctx: CanvasRenderingContext2D,
  frame: TelemetryFrame | null,
  widgets: ReturnType<typeof useHUDStore.getState>['widgets'],
  canvasW: number,
  canvasH: number,
) {
  if (!frame) return;

  const PADDING = 16;
  const ANCHOR_X: Record<string, number> = {
    left: PADDING, center: canvasW / 2, right: canvasW - PADDING,
  };
  const ANCHOR_Y: Record<string, number> = {
    top: PADDING, mid: canvasH / 2, bottom: canvasH - PADDING,
  };

  for (const w of widgets) {
    if (!w.visible) continue;
    const def = METRICS[w.metric];
    const value = frame[w.metric as keyof TelemetryFrame] as number | null;
    if (value === null) continue;

    const [vPos, hPos] = w.anchor.split('-');
    const baseX = ANCHOR_X[hPos];
    const baseY = ANCHOR_Y[vPos];

    const displayVal = Math.abs(value) >= 10 ? Math.round(value) : value.toFixed(1);
    const SIZE = w.size === 'lg' ? 80 : w.size === 'sm' ? 52 : 64;

    ctx.save();
    // Glass background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    const bx = hPos === 'right' ? baseX - SIZE : hPos === 'center' ? baseX - SIZE / 2 : baseX;
    const by = vPos === 'bottom' ? baseY - SIZE : vPos === 'mid' ? baseY - SIZE / 2 : baseY;
    ctx.beginPath();
    ctx.roundRect(bx, by, SIZE, SIZE, 10);
    ctx.fill();
    ctx.stroke();

    // Value text
    ctx.fillStyle = w.color;
    ctx.font = `bold ${SIZE * 0.28}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(displayVal), bx + SIZE / 2, by + SIZE * 0.42);

    // Unit
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `${SIZE * 0.16}px monospace`;
    ctx.fillText(def.unit, bx + SIZE / 2, by + SIZE * 0.62);

    // Label
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = `${SIZE * 0.14}px sans-serif`;
    ctx.fillText(def.label.toUpperCase(), bx + SIZE / 2, by + SIZE * 0.78);

    ctx.restore();
  }
}

export function useVideoExport({ videoRef, syncOffset }: Options) {
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const abortRef = useRef(false);

  const startExport = useCallback(async (fps = 30) => {
    const video = videoRef.current;
    if (!video) return;

    setStatus('exporting');
    setProgress(0);
    abortRef.current = false;

    try {
      const { timeline, getFrame } = useTelemetryStore.getState();
      const widgets = useHUDStore.getState().widgets;

      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;

      // Capture stream from canvas
      const stream = canvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      const duration = video.duration;
      const frameInterval = 1 / fps;

      recorder.start();

      // Seek to start and render frame by frame
      video.pause();
      video.currentTime = 0;

      for (let t = 0; t <= duration; t += frameInterval) {
        if (abortRef.current) break;

        // Seek video to frame
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
          video.currentTime = t;
        });

        // Draw video frame
        ctx.drawImage(video, 0, 0, width, height);

        // Draw HUD
        const telemetryTime = Math.max(0, t - syncOffset);
        const frame = getFrame(telemetryTime);
        drawHUD(ctx, frame, widgets, width, height);

        setProgress(Math.round((t / duration) * 100));

        // Give the browser a moment between frames
        await new Promise((r) => setTimeout(r, 0));
      }

      recorder.stop();

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setStatus('done');
      setProgress(100);
    } catch (err) {
      console.error('Export failed', err);
      setStatus('error');
    }
  }, [videoRef, syncOffset]);

  const cancelExport = () => { abortRef.current = true; };

  return { status, progress, downloadUrl, startExport, cancelExport };
}
