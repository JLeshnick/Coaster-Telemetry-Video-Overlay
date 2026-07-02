import { useRef, useState, useCallback, useEffect } from 'react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { METRICS, TIMELINE_HZ, SPARKLINE_WINDOW_S } from '@/lib/constants';
import { getAutoMax } from '@/lib/utils';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint } from '@/lib/types';

export type ExportStatus = 'idle' | 'exporting' | 'done' | 'error';

interface Options {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  syncOffset: number;
}

function drawCircularGauge(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wWidth: number,
  wHeight: number,
  value: number | null,
  label: string,
  unit: string,
  max: number,
  color: string,
  precision: number
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wWidth, wHeight, 16);
  ctx.fill();
  ctx.stroke();

  const cx = bx + wWidth / 2;
  const cy = by + wHeight / 2;
  const r = wWidth * 0.4;
  const sw = wWidth * 0.055;

  const startAngle = 135 * (Math.PI / 180);
  const endAngle = 405 * (Math.PI / 180);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = sw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.stroke();

  if (value !== null && value > 0) {
    const fraction = Math.min(1, Math.max(0, value / max));
    const fillEndAngle = startAngle + fraction * (270 * (Math.PI / 180));
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, fillEndAngle);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  const displayVal = value !== null ? value.toFixed(precision) : '--';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${wWidth * 0.18}px sans-serif`;
  ctx.fillText(displayVal, cx, cy - wHeight * 0.06);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = `${wWidth * 0.09}px sans-serif`;
  ctx.fillText(unit, cx, cy + wHeight * 0.14);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.font = `bold ${wWidth * 0.08}px sans-serif`;
  ctx.fillText(label.toUpperCase(), cx, cy + wHeight * 0.28);

  ctx.restore();
}

function drawNumericReadout(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wWidth: number,
  wHeight: number,
  value: number | null,
  label: string,
  unit: string,
  color: string,
  precision: number
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wWidth, wHeight, 12);
  ctx.fill();
  ctx.stroke();

  const cx = bx + wWidth / 2;
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = color;
  ctx.font = `bold ${wWidth * 0.22}px sans-serif`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.fillText(displayVal, cx, by + wHeight * 0.35);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = `bold ${wWidth * 0.10}px sans-serif`;
  ctx.fillText(unit.toUpperCase(), cx, by + wHeight * 0.62);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.font = `${wWidth * 0.08}px sans-serif`;
  ctx.fillText(label.toUpperCase(), cx, by + wHeight * 0.8);

  ctx.restore();
}

function drawSpeedBar(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wWidth: number,
  wHeight: number,
  value: number | null,
  label: string,
  unit: string,
  color: string,
  max: number,
  precision: number
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wWidth, wHeight, 12);
  ctx.fill();
  ctx.stroke();

  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = `bold ${wHeight * 0.22}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), bx + 12, by + wHeight * 0.3);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${wHeight * 0.34}px sans-serif`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillText(displayVal, bx + wWidth - 40, by + wHeight * 0.3);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.font = `${wHeight * 0.2}px sans-serif`;
  ctx.fillText(unit, bx + wWidth - 12, by + wHeight * 0.3);

  const barX = bx + 12;
  const barY = by + wHeight * 0.62;
  const barW = wWidth - 24;
  const barH = wHeight * 0.18;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, barH / 2);
  ctx.fill();
  ctx.stroke();

  if (value !== null && value > 0) {
    const fraction = Math.min(1, Math.max(0, value / max));
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * fraction, barH, barH / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

function drawFrictionCircle(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wSize: number,
  latG: number | null,
  lonG: number | null,
  maxG: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wSize, wSize, 24);
  ctx.fill();
  ctx.stroke();

  const cx = bx + wSize / 2;
  const cy = by + wSize / 2;
  const r = (wSize / 2) - 10;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.font = '8px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ACC', cx, cy - r - 2);
  ctx.fillText('BRK', cx, cy + r + 8);

  if (latG !== null && lonG !== null) {
    const clampedLat = Math.max(-maxG, Math.min(maxG, latG));
    const clampedLon = Math.max(-maxG, Math.min(maxG, lonG));

    const dotX = cx + (clampedLat / maxG) * r;
    const dotY = cy - (clampedLon / maxG) * r;

    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

function drawOrientationIndicator(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wSize: number,
  roll: number | null,
  pitch: number | null
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wSize, wSize, 20);
  ctx.fill();
  ctx.stroke();

  const cx = bx + wSize / 2;
  const cy = by + wSize / 2;
  const r = wSize / 2 - 6;

  const rollDeg = roll ?? 0;
  const pitchOffset = ((pitch ?? 0) / 90) * (r * 0.7);
  const rollRad = rollDeg * (Math.PI / 180);

  const len = r * 0.85;
  const hx1 = cx - Math.cos(rollRad) * len;
  const hy1 = cy - Math.sin(rollRad) * len + pitchOffset;
  const hx2 = cx + Math.cos(rollRad) * len;
  const hy2 = cy + Math.sin(rollRad) * len + pitchOffset;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(255, 255, 255, 0.6)';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(hx1, hy1);
  ctx.lineTo(hx2, hy2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy);
  ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4, cy);
  ctx.lineTo(cx + 12, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#f97316';
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roll !== null ? `${Math.round(rollDeg)}°` : '--', cx, by + wSize - 12);

  ctx.restore();
}

function drawMiniSparkline(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  wWidth: number,
  wHeight: number,
  sparkData: Array<number | null>,
  color: string,
  label: string,
  unit: string,
  currentValue: number | null,
  precision: number
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 15, 0.8)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, wWidth, wHeight, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = `bold ${wHeight * 0.12}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(label.toUpperCase(), bx + 10, by + wHeight - 10);

  const displayVal = currentValue !== null ? currentValue.toFixed(precision) : '--';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${wHeight * 0.24}px sans-serif`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.fillText(displayVal, bx + 10, by + wHeight * 0.28);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.font = `${wHeight * 0.15}px sans-serif`;
  ctx.fillText(unit, bx + 12 + ctx.measureText(displayVal).width * 1.5, by + wHeight * 0.28);

  const canvasX = bx + 10;
  const canvasY = by + wHeight * 0.36;
  const canvasW = wWidth - 20;
  const canvasH = wHeight * 0.44;

  const valid = sparkData.filter((v): v is number => v !== null);
  if (valid.length > 0) {
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const range = max - min || 1;

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
    ctx.beginPath();

    sparkData.forEach((v, i) => {
      if (v === null) return;
      const x = canvasX + (i / (sparkData.length - 1)) * canvasW;
      const y = canvasY + canvasH - ((v - min) / range) * (canvasH * 0.8) - canvasH * 0.1;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

function drawHUD(
  ctx: CanvasRenderingContext2D,
  frame: TelemetryFrame | null,
  widgets: ReturnType<typeof useHUDStore.getState>['widgets'],
  canvasW: number,
  canvasH: number,
  layoutMode: 'docked' | 'freeform' | 'grid' = 'docked',
  chartData: ChartPoint[],
  trackPoints: TrackPoint[],
  telemetryTime: number,
  duration: number,
  videoDuration: number,
  syncOffset: number,
  timeline: TelemetryFrame[]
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
    if (!def) continue;

    let wWidth = w.width;
    let wHeight = w.height;
    if (!wWidth || !wHeight) {
      if (w.type === 'track-map') {
        wWidth = w.size === 'sm' ? 112 : w.size === 'lg' ? 240 : 160;
        wHeight = wWidth;
      } else if (w.type === 'plot') {
        wWidth = w.size === 'sm' ? 600 : w.size === 'lg' ? 1400 : 900;
        wHeight = w.size === 'sm' ? 100 : w.size === 'lg' ? 200 : 140;
      } else if (w.type === 'gauge') {
        wWidth = w.size === 'sm' ? 80 : w.size === 'lg' ? 136 : 104;
        wHeight = wWidth;
      } else if (w.type === 'readout') {
        wWidth = w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100;
        wHeight = wWidth;
      } else if (w.type === 'friction-circle') {
        wWidth = w.size === 'sm' ? 80 : w.size === 'lg' ? 160 : 120;
        wHeight = wWidth;
      } else if (w.type === 'orientation') {
        wWidth = w.size === 'sm' ? 72 : w.size === 'lg' ? 128 : 100;
        wHeight = wWidth;
      } else if (w.type === 'speed-bar') {
        wWidth = w.size === 'lg' ? 240 : w.size === 'sm' ? 160 : 192;
        wHeight = w.size === 'lg' ? 80 : w.size === 'sm' ? 52 : 64;
      } else if (w.type === 'sparkline') {
        wWidth = w.size === 'lg' ? 160 : w.size === 'sm' ? 100 : 120;
        wHeight = w.size === 'lg' ? 100 : w.size === 'sm' ? 64 : 80;
      } else {
        wWidth = w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100;
        wHeight = wWidth;
      }
    }

    let bx = 0;
    let by = 0;

    if (layoutMode === 'docked') {
      const [vPos, hPos] = w.anchor.split('-');
      const baseX = ANCHOR_X[hPos];
      const baseY = ANCHOR_Y[vPos];

      bx = hPos === 'right' ? baseX - wWidth : hPos === 'center' ? baseX - wWidth / 2 : baseX;
      by = vPos === 'bottom' ? baseY - wHeight : vPos === 'mid' ? baseY - wHeight / 2 : baseY;
    } else {
      bx = (w.x ?? 0) - wWidth / 2;
      by = (w.y ?? 0) - wHeight / 2;
    }
    
    if (w.type === 'plot') {
      const tStart = Math.max(0, -syncOffset);
      const tEnd = Math.min(duration, videoDuration - syncOffset);
      drawPlotOverlay(ctx, chartData, telemetryTime, frame, duration, bx, by, wWidth, wHeight, tStart, tEnd);
      continue;
    } else if (w.type === 'track-map') {
      drawTrackMapOverlay(ctx, trackPoints, telemetryTime, bx, by, wWidth);
      continue;
    }

    const value = frame[w.metric as keyof TelemetryFrame] as number | null;
    const autoMax = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : w.maxValue;
    const precision = w.precision ?? 1;

    if (w.type === 'gauge') {
      drawCircularGauge(ctx, bx, by, wWidth, wHeight, value, def.label, def.unit, resolvedMax, w.color, precision);
    } else if (w.type === 'readout') {
      drawNumericReadout(ctx, bx, by, wWidth, wHeight, value, def.label, def.unit, w.color, precision);
    } else if (w.type === 'speed-bar') {
      drawSpeedBar(ctx, bx, by, wWidth, wHeight, value, def.label, def.unit, w.color, resolvedMax, precision);
    } else if (w.type === 'friction-circle') {
      drawFrictionCircle(ctx, bx, by, wWidth, frame.lateralG ?? null, frame.longitudinalG ?? null, resolvedMax || 2.0, w.color);
    } else if (w.type === 'orientation') {
      drawOrientationIndicator(ctx, bx, by, wWidth, frame.roll ?? null, frame.pitch ?? null);
    } else if (w.type === 'sparkline') {
      const idx = Math.floor(frame.t * TIMELINE_HZ);
      const windowFrames = SPARKLINE_WINDOW_S * TIMELINE_HZ;
      const start = Math.max(0, idx - windowFrames);
      const sparkData = timeline
        .slice(start, idx + 1)
        .map((f) => (f[w.metric as keyof TelemetryFrame] as number | null) ?? null);

      drawMiniSparkline(ctx, bx, by, wWidth, wHeight, sparkData, w.color, def.label, def.unit, value, precision);
    }
  }
}

function drawPlotOverlay(
  ctx: CanvasRenderingContext2D,
  chartData: ChartPoint[],
  telemetryTime: number,
  frame: TelemetryFrame | null,
  duration: number,
  PLOT_X: number,
  PLOT_Y: number,
  PLOT_W: number,
  PLOT_H: number,
  tStart: number,
  tEnd: number
) {
  if (chartData.length === 0) return;

  const tRange = Math.max(0.1, tEnd - tStart);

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

  const metricsToDraw: MetricKey[] = ['speed', 'gForce', 'altitude'];
  
  // Draw Legend
  let legendX = PLOT_X + 10;
  metricsToDraw.forEach(metric => {
    const mDef = METRICS[metric];
    ctx.fillStyle = mDef.defaultColor;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(mDef.label, legendX + 12, PLOT_Y + 16);
    
    ctx.beginPath();
    ctx.arc(legendX + 4, PLOT_Y + 13, 4, 0, Math.PI * 2);
    ctx.fill();
    
    legendX += ctx.measureText(mDef.label).width + 24;
  });

  metricsToDraw.forEach((metric) => {
    let minVal = Infinity;
    let maxVal = -Infinity;
    
    for (let i = 0; i < chartData.length; i++) {
      const pt = chartData[i];
      if (pt.t < tStart || pt.t > tEnd) continue;
      
      const v = pt[metric] as number | null;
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
      if (pt.t < tStart || pt.t > tEnd) continue;
      
      const val = pt[metric] as number | null;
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

    if (frame && telemetryTime >= tStart && telemetryTime <= tEnd) {
       const currentVal = frame[metric] as number | null;
       if (currentVal !== null && !isNaN(currentVal)) {
          const headX = PLOT_X + ((telemetryTime - tStart) / tRange) * PLOT_W;
          const headY = PLOT_Y + PLOT_H - ((currentVal - scaleMin) / (scaleRange || 1)) * PLOT_H;
          
          ctx.shadowColor = METRICS[metric].defaultColor;
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(headX, headY, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
       }
    }
  });

  const playheadX = PLOT_X + ((Math.min(tEnd, Math.max(tStart, telemetryTime)) - tStart) / tRange) * PLOT_W;
  ctx.fillStyle = '#ffffff';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${telemetryTime.toFixed(1)}s`, playheadX, PLOT_Y - 4);

  ctx.restore();
}

function drawTrackMapOverlay(
  ctx: CanvasRenderingContext2D,
  trackPoints: TrackPoint[],
  telemetryTime: number,
  MAP_X: number,
  MAP_Y: number,
  MAP_SIZE: number
) {
  if (trackPoints.length === 0) return;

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
  const downloadUrlRef = useRef<string | null>(null);

  // Revoke the object URL from a previous export on unmount to avoid leaks.
  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
    };
  }, []);

  const startExport = useCallback(async (fps = 30) => {
    const video = videoRef.current;
    if (!video) return;

    // Release any object URL from a prior export before starting a new one.
    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);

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

      const { trimStart, trimEnd } = usePlaybackStore.getState();
      const exportStart = trimStart || 0;
      const exportEnd = trimEnd || videoDuration;

      // Seek to start
      video.pause();
      video.currentTime = exportStart;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });

      video.play();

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

        // Calculate center for docked mode scaling
        if (layoutMode === 'freeform' || layoutMode === 'grid') {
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
        
        drawHUD(
          ctx, frame, widgets, width, height, layoutMode, 
          chartData, trackPoints, telemetryTime, duration, videoDuration, syncOffset, timeline
        );

        const currentProg = ((video.currentTime - exportStart) / (exportEnd - exportStart)) * 100;
        setProgress(Math.max(0, Math.min(100, Math.round(currentProg))));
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
        downloadUrlRef.current = url;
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
