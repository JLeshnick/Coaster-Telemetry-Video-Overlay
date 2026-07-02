import { useRef, useEffect } from 'react';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey, ChartPoint } from '@/lib/types';

interface Props {
  canvasW: number;
}

export function PlotOverlay({ canvasW }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // We keep the plot height fixed at 140px, matching the export
    const PLOT_H = 140;
    // Set internal resolution
    canvas.width = canvasW;
    canvas.height = PLOT_H;

    const loop = () => {
      const { chartData, duration } = useTelemetryStore.getState();
      const video = document.querySelector('video');
      const activeTime = video ? video.currentTime : usePlaybackStore.getState().currentTime;
      const syncOffset = usePlaybackStore.getState().syncOffset;
      const telemetryTime = Math.max(0, activeTime - syncOffset);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (chartData.length > 0) {
        const PADDING = 16;
        const PLOT_W = canvas.width - PADDING * 2;
        const PLOT_X = PADDING;
        const PLOT_Y = 0; // Relative to this canvas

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

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [canvasW]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full"
      style={{ display: 'block' }}
    />
  );
}
