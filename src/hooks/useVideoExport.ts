import { useRef, useState, useCallback } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { METRICS } from '@/lib/constants';
import { getAutoMax } from '@/lib/utils';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint } from '@/lib/types';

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
  includePlot: boolean,
  layoutMode: 'docked' | 'freeform' = 'docked'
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

    const autoMax = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : w.maxValue;
    const precision = w.precision ?? 1;

    let bx = 0;
    let by = 0;
    const SIZE = w.size === 'lg' ? 80 : w.size === 'sm' ? 52 : 64;

    if (layoutMode === 'docked') {
      const [vPos, hPos] = w.anchor.split('-');
      const baseX = ANCHOR_X[hPos];
      let baseY = ANCHOR_Y[vPos];

      // Shift bottom widgets up if plot view is shown at the bottom
      if (vPos === 'bottom' && includePlot) {
        baseY -= 156;
      }
      
      bx = hPos === 'right' ? baseX - SIZE : hPos === 'center' ? baseX - SIZE / 2 : baseX;
      by = vPos === 'bottom' ? baseY - SIZE : vPos === 'mid' ? baseY - SIZE / 2 : baseY;
    } else {
      // Freeform mode is centered on x,y
      bx = (w.x ?? 0) - SIZE / 2;
      by = (w.y ?? 0) - SIZE / 2;
    }

    const displayVal = value !== null ? value.toFixed(precision) : '--';

    ctx.save();
    // Glass background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    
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

function drawPlotOverlay(
  ctx: CanvasRenderingContext2D,
  chartData: ChartPoint[],
  telemetryTime: number,
  duration: number,
  canvasW: number,
  canvasH: number,
) {
  if (chartData.length === 0) return;

  const PADDING = 16;
  const PLOT_H = 140;
  const PLOT_W = canvasW - PADDING * 2;
  const PLOT_X = PADDING;
  const PLOT_Y = canvasH - PLOT_H - PADDING;

  ctx.save();
  // Translucent background
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(PLOT_X, PLOT_Y, PLOT_W, PLOT_H, 12);
  ctx.fill();
  ctx.stroke();

  // Draw grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  const gridLines = 4;
  for (let i = 1; i < gridLines; i++) {
    const gy = PLOT_Y + (PLOT_H / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(PLOT_X, gy);
    ctx.lineTo(PLOT_X + PLOT_W, gy);
    ctx.stroke();
  }

  // Active metrics to draw: Speed, G-Force, Altitude
  const metricsToDraw: MetricKey[] = ['speed', 'gForce', 'altitude'];
  
  metricsToDraw.forEach((metric) => {
    let minVal = Infinity;
    let maxVal = -Infinity;
    
    for (let i = 0; i < chartData.length; i++) {
      const v = chartData[i][metric] as number | null;
      if (v !== null && !isNaN(v)) {
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
    
    if (minVal === Infinity) return;
    
    const range = maxVal - minVal;
    const padding = range === 0 ? 1 : range * 0.1;
    const scaleMin = minVal - padding;
    const scaleMax = maxVal + padding;
    const scaleRange = scaleMax - scaleMin;

    ctx.strokeStyle = METRICS[metric].defaultColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    
    let first = true;
    for (let i = 0; i < chartData.length; i++) {
      const pt = chartData[i];
      const val = pt[metric] as number | null;
      if (val === null || isNaN(val)) continue;
      
      const x = PLOT_X + (pt.t / (duration || 1)) * PLOT_W;
      const y = PLOT_Y + PLOT_H - ((val - scaleMin) / (scaleRange || 1)) * PLOT_H;
      
      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  });

  // Draw playhead vertical line
  const playheadX = PLOT_X + (Math.min(duration, Math.max(0, telemetryTime)) / (duration || 1)) * PLOT_W;
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(playheadX, PLOT_Y + 4);
  ctx.lineTo(playheadX, PLOT_Y + PLOT_H - 4);
  ctx.stroke();
  ctx.setLineDash([]);

  // Draw current time label
  ctx.fillStyle = '#ef4444';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${telemetryTime.toFixed(1)}s`, playheadX, PLOT_Y - 4);

  ctx.restore();
}

function drawTrackMapOverlay(
  ctx: CanvasRenderingContext2D,
  trackPoints: TrackPoint[],
  telemetryTime: number,
  canvasW: number,
  canvasH: number,
  includePlot: boolean,
) {
  if (trackPoints.length === 0) return;

  const PADDING = 16;
  const MAP_SIZE = 160;
  const MAP_X = canvasW - MAP_SIZE - PADDING;
  const MAP_Y = includePlot 
    ? canvasH - MAP_SIZE - PADDING - 156 
    : canvasH - MAP_SIZE - PADDING;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(MAP_X, MAP_Y, MAP_SIZE, MAP_SIZE, 12);
  ctx.fill();
  ctx.stroke();

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let maxSpeed = 0;

  for (let i = 0; i < trackPoints.length; i++) {
    const p = trackPoints[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.speed && p.speed > maxSpeed) maxSpeed = p.speed;
  }

  const rangeX = maxX - minX;
  const rangeY = maxY - minY;
  const maxRange = Math.max(rangeX, rangeY) || 1;

  const mapPadding = 12;
  const usableSize = MAP_SIZE - mapPadding * 2;
  const scale = usableSize / maxRange;

  const offsetX = MAP_X + mapPadding + (usableSize - rangeX * scale) / 2;
  const offsetY = MAP_Y + mapPadding + (usableSize - rangeY * scale) / 2;

  const getCanvasCoords = (x: number, y: number) => {
    return {
      cx: offsetX + (x - minX) * scale,
      cy: offsetY + usableSize - (y - minY) * scale,
    };
  };

  const getSpeedColor = (speed: number) => {
    const ratio = Math.min(1, Math.max(0, speed / (maxSpeed || 80)));
    if (ratio < 0.5) {
      const r = Math.round(30 + (74 - 30) * (ratio * 2));
      const g = Math.round(58 + (222 - 58) * (ratio * 2));
      const b = Math.round(95 + (128 - 95) * (ratio * 2));
      return `rgb(${r},${g},${b})`;
    } else {
      const t = (ratio - 0.5) * 2;
      const r = Math.round(74 + (249 - 74) * t);
      const g = Math.round(222 + (115 - 222) * t);
      const b = Math.round(128 + (22 - 128) * t);
      return `rgb(${r},${g},${b})`;
    }
  };

  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < trackPoints.length - 1; i++) {
    const p1 = trackPoints[i];
    const p2 = trackPoints[i + 1];
    const c1 = getCanvasCoords(p1.x, p1.y);
    const c2 = getCanvasCoords(p2.x, p2.y);

    ctx.strokeStyle = getSpeedColor(p1.speed ?? 0);
    ctx.beginPath();
    ctx.moveTo(c1.cx, c1.cy);
    ctx.lineTo(c2.cx, c2.cy);
    ctx.stroke();
  }

  let closestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < trackPoints.length; i++) {
    const diff = Math.abs(trackPoints[i].t - telemetryTime);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }

  const currentPt = trackPoints[closestIdx];
  if (currentPt) {
    const cc = getCanvasCoords(currentPt.x, currentPt.y);
    
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cc.cx, cc.cy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('LIVE MAP', MAP_X + MAP_SIZE - 8, MAP_Y + 16);
  }

  ctx.restore();
}

export function useVideoExport({ videoRef, syncOffset }: Options) {
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const abortRef = useRef(false);

  const startExport = useCallback(async (fps = 30, options = { includePlot: false, includeTrackMap: false }) => {
    const video = videoRef.current;
    if (!video) return;

    // Check for File System Access API support
    let fileHandle: any = null;
    let writableStream: any = null;
    
    if ('showSaveFilePicker' in window) {
      try {
        fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: 'coaster-overlay.webm',
          types: [{
            description: 'WebM Video',
            accept: { 'video/webm': ['.webm'] },
          }],
        });
        writableStream = await fileHandle.createWritable();
      } catch (err) {
        // User likely cancelled the save dialog
        console.warn('Save file picker cancelled or failed', err);
        return;
      }
    }

    setStatus('exporting');
    setProgress(0);
    setDownloadUrl(null);
    abortRef.current = false;

    try {
      const { getFrame, chartData, trackPoints, duration } = useTelemetryStore.getState();
      const widgets = useHUDStore.getState().widgets;
      const layoutMode = useHUDStore.getState().layoutMode;
      const canvasWidth = useHUDStore.getState().canvasWidth;
      const canvasHeight = useHUDStore.getState().canvasHeight;
      const canvasBgColor = useHUDStore.getState().canvasBgColor;

      const width = layoutMode === 'freeform' ? canvasWidth : (video.videoWidth || 1920);
      const height = layoutMode === 'freeform' ? canvasHeight : (video.videoHeight || 1080);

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
      
      recorder.ondataavailable = async (e) => { 
        if (e.data.size > 0) {
          if (writableStream) {
            await writableStream.write(e.data);
          } else {
            chunks.push(e.data);
          }
        } 
      };

      const videoDuration = video.duration;
      recorder.start();

      // Seek to start
      video.pause();
      video.currentTime = 0;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });

      video.play();

      const renderLoop = () => {
        if (abortRef.current || video.ended) {
          video.pause();
          recorder.stop();
          return;
        }

        if (layoutMode === 'freeform' && canvasBgColor) {
          ctx.fillStyle = canvasBgColor;
          ctx.fillRect(0, 0, width, height);
        } else {
          ctx.clearRect(0, 0, width, height);
        }

        // Calculate center for docked mode scaling
        if (layoutMode === 'freeform') {
           // Draw video centered in canvas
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
        
        drawHUD(ctx, frame, widgets, width, height, options.includePlot, layoutMode);

        if (options.includePlot) {
          drawPlotOverlay(ctx, chartData, telemetryTime, duration, width, height);
        }
        if (options.includeTrackMap) {
          drawTrackMapOverlay(ctx, trackPoints, telemetryTime, width, height, options.includePlot);
        }

        setProgress(Math.round((video.currentTime / videoDuration) * 100));
        requestAnimationFrame(renderLoop);
      };

      requestAnimationFrame(renderLoop);

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      if (writableStream) {
        await writableStream.close();
        setStatus('done');
        setProgress(100);
      } else {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        setDownloadUrl(url);
        setStatus('done');
        setProgress(100);
      }
    } catch (err) {
      console.error('Export failed', err);
      if (writableStream) {
         try { await writableStream.abort(); } catch(e) {}
      }
      setStatus('error');
    }
  }, [videoRef, syncOffset]);

  const cancelExport = () => { abortRef.current = true; };

  return { status, progress, downloadUrl, startExport, cancelExport };
}
