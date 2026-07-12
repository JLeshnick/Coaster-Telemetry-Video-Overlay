import { useRef, useEffect } from 'react';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey, ChartPoint, TelemetryFrame } from '@/lib/types';

interface Props {
  canvasW: number;
  canvasH: number;
  metricsToDraw?: MetricKey[];
}

export function PlotOverlay({ canvasW, canvasH, metricsToDraw = ['speed', 'gForce', 'altitude'] }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const metricsKey = JSON.stringify(metricsToDraw);

  useEffect(() => {
    const metrics = JSON.parse(metricsKey) as MetricKey[];
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    // Set internal resolution for high DPI
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;
    ctx.scale(dpr, dpr);

    const loop = () => {
      const { chartData, duration, getInterpolatedFrame } = useTelemetryStore.getState();
      const video = document.querySelector('video');
      const activeTime = video ? video.currentTime : usePlaybackStore.getState().currentTime;
      const syncOffset = usePlaybackStore.getState().syncOffset;
      const telemetryTime = Math.max(0, activeTime - syncOffset);
      
      const videoDuration = video?.duration && !isNaN(video.duration) ? video.duration : duration;
      const { trimStart, trimEnd } = usePlaybackStore.getState();
      const limitEnd = trimEnd || videoDuration;
      
      const tStart = Math.max(0, trimStart - syncOffset);
      const tEnd = Math.min(duration, limitEnd - syncOffset);
      const tRange = Math.max(0.1, tEnd - tStart);

      ctx.clearRect(0, 0, canvasW, canvasH);

      if (chartData.length > 0) {
        const PADDING = 16;
        const PLOT_W = canvasW - PADDING * 2;
        const PLOT_X = PADDING;
        const PLOT_Y = 0;
        const PLOT_H = canvasH;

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
        
        // Draw Legend
        let legendX = PLOT_X + 10;
        metrics.forEach(metric => {
          const mDef = METRICS[metric];
          if (!mDef) return;
          ctx.fillStyle = mDef.defaultColor;
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(mDef.label, legendX + 12, PLOT_Y + 16);
          
          ctx.beginPath();
          ctx.arc(legendX + 4, PLOT_Y + 13, 4, 0, Math.PI * 2);
          ctx.fill();
          
          legendX += ctx.measureText(mDef.label).width + 24;
        });
        
        const frame = getInterpolatedFrame(telemetryTime);

        metrics.forEach((metric) => {
          const mDef = METRICS[metric];
          if (!mDef) return;
          let minVal = Infinity;
          let maxVal = -Infinity;
          
          for (let i = 0; i < chartData.length; i++) {
            const pt = chartData[i];
            if (pt.t < tStart || pt.t > tEnd) continue;
            
            const v = pt[metric as keyof ChartPoint] as number | null;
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

          ctx.strokeStyle = mDef.defaultColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          
          let first = true;
          for (let i = 0; i < chartData.length; i++) {
            const pt = chartData[i];
            if (pt.t < tStart || pt.t > tEnd) continue;
            
            const val = pt[metric as keyof ChartPoint] as number | null;
            if (val === null || isNaN(val)) continue;
            
            const x = PLOT_X + ((pt.t - tStart) / tRange) * PLOT_W;
            const y = PLOT_Y + PLOT_H - ((val - scaleMin) / (scaleRange || 1)) * PLOT_H;
            
            if (first) {
              ctx.moveTo(x, y);
              first = false;
            } else {
              ctx.lineTo(x, y);
            }
          }
          ctx.stroke();

          // Glowing dot for playhead on this line
          if (frame && telemetryTime >= tStart && telemetryTime <= tEnd) {
             const currentVal = frame[metric as keyof TelemetryFrame] as number | null;
             if (currentVal !== null && !isNaN(currentVal)) {
                const headX = PLOT_X + ((telemetryTime - tStart) / tRange) * PLOT_W;
                const headY = PLOT_Y + PLOT_H - ((currentVal - scaleMin) / (scaleRange || 1)) * PLOT_H;
                
                // Glow
                ctx.shadowColor = mDef.defaultColor;
                ctx.shadowBlur = 8;
                
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(headX, headY, 4, 0, Math.PI * 2);
                ctx.fill();
                
                // Reset shadow
                ctx.shadowBlur = 0;
             }
          }
        });

        // Draw current time label
        const playheadX = PLOT_X + ((Math.min(tEnd, Math.max(tStart, telemetryTime)) - tStart) / tRange) * PLOT_W;
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${telemetryTime.toFixed(1)}s`, playheadX, PLOT_Y - 4);

        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [canvasW, canvasH, metricsKey]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full"
      style={{ display: 'block', width: canvasW, height: canvasH }}
    />
  );
}
