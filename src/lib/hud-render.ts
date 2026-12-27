/**
 * hud-render.ts
 *
 * Canvas-based HUD renderer for video export.
 * Each draw function is written to match the corresponding React component
 * as closely as canvas allows, using the identical SIZES tables and math
 * from each .tsx file. Where components use SVG clip-paths or CSS
 * backdrop-filter, we approximate with canvas equivalents.
 *
 * widgetScale: ratio of export canvas pixels ÷ editor display pixels.
 *   Computed in useVideoExport from video.getBoundingClientRect().
 *   Ensures docked-mode widgets appear the same relative size in the
 *   exported video as they do in the live editor preview.
 */

import { METRICS, TIMELINE_HZ, SPARKLINE_WINDOW_S } from '@/lib/constants';
import { getAutoMax, getWidgetDefaultSizes } from '@/lib/utils';
import { formatTimestamp } from '@/lib/format-timestamp';
import { computeWidgetBox } from '@/lib/hud-geometry';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint } from '@/lib/types';
import { useHUDStore } from '@/stores/useHUDStore';
import { useProjectStore } from '@/stores/useProjectStore';

// ─── Shared helpers ──────────────────────────────────────────────────────────

/** Glass card — matches `.glass` CSS class:
 *  linear-gradient(135deg, rgba(255,255,255,0.05) → t-panel) + border */
function hexToRgba(hex: string | undefined, alpha: number | undefined): string | undefined {
  if (!hex) return undefined;
  if (!hex.startsWith('#')) return hex;
  const a = alpha ?? 0.88;
  let c = hex.substring(1);
  if (c.length === 3) {
    c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  }
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function withAlpha(color: string | undefined, fallback: string, alpha: number): string {
  if (!color) return fallback;
  if (color.startsWith('#')) return hexToRgba(color, alpha) || fallback;
  if (color.startsWith('rgba')) return color;
  if (color.startsWith('rgb')) {
    const body = color.slice(color.indexOf('(') + 1, color.lastIndexOf(')'));
    const nums = body.split(',').map((v) => Number(v.trim()));
    if (nums.length >= 3 && nums.every((n) => Number.isFinite(n))) {
      const [r, g, b] = nums;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return fallback;
}

let glassBlurCanvas: HTMLCanvasElement | null = null;
let glassBaseTransform: DOMMatrix | null = null;
let glassFrameW = 0;
let glassFrameH = 0;

/** Pre-blur the video/canvas background once per HUD frame. */
function prepareGlassBackground(
  ctx: CanvasRenderingContext2D,
  backgroundSource: HTMLVideoElement | HTMLCanvasElement | undefined,
  canvasW: number,
  canvasH: number,
) {
  glassBaseTransform = ctx.getTransform();
  glassFrameW = canvasW;
  glassFrameH = canvasH;
  if (!backgroundSource) {
    glassBlurCanvas = null;
    return;
  }
  const scale = 0.25;
  const w = Math.max(1, Math.round(canvasW * scale));
  const h = Math.max(1, Math.round(canvasH * scale));
  if (!glassBlurCanvas) glassBlurCanvas = document.createElement('canvas');
  if (glassBlurCanvas.width !== w || glassBlurCanvas.height !== h) {
    glassBlurCanvas.width = w;
    glassBlurCanvas.height = h;
  }
  const bctx = glassBlurCanvas.getContext('2d');
  if (!bctx) return;
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, w, h);
  bctx.filter = 'blur(4px) saturate(180%)';
  bctx.drawImage(backgroundSource, 0, 0, w, h);
  bctx.filter = 'none';
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radius: number,
  color = 'transparent',
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  bgColor?: string,
  opacity?: number
) {
  if (opacity === 0) return; // Fully transparent - skip card background and borders

  ctx.save();

  // Glassmorphism: draw the pre-blurred full-frame background in canvas space
  // so widget-local transforms cannot shift the sampled video region.
  if ((glassBlurCanvas || backgroundSource) && (canvasW || glassFrameW) && (canvasH || glassFrameH)) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
    const current = ctx.getTransform();
    if (glassBaseTransform) ctx.setTransform(glassBaseTransform);
    const src = glassBlurCanvas ?? backgroundSource!;
    ctx.drawImage(src, 0, 0, canvasW ?? glassFrameW, canvasH ?? glassFrameH);
    ctx.setTransform(current);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);

  // Glassmorphism gradient: matches `.glass` linear-gradient
  if (bgColor) {
    ctx.fillStyle = hexToRgba(bgColor, opacity) || bgColor;
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h); // 135 deg approx
    grad.addColorStop(0, 'rgba(255,255,255,0.05)');
    grad.addColorStop(1, 'rgba(10,10,20,0.88)');
    ctx.fillStyle = grad;
  }

  // Draw drop shadow matching standard widget styles
  ctx.shadowColor = 'rgba(0, 0, 0, 0.37)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 8;

  ctx.fill();

  // Reset shadow for borders and subsequent canvas operations
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Border: 1px rgba(255,255,255,0.12) matches --t-border default
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth   = 1;
  ctx.stroke();

  // Colored box-shadow hint via inner glow if color given
  if (color !== 'transparent') {
    ctx.strokeStyle = `${color}20`;
    ctx.lineWidth   = 3;
    ctx.stroke();
  }

  ctx.restore();
}

// ─── CircularGauge — matches CircularGauge.tsx exactly ───────────────────────

const ARC_START = 135;
const ARC_SWEEP = 270;

function drawGaugeArc(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  startDeg: number, endDeg: number
) {
  // Convert from "top=0, clockwise" to standard canvas arc angles
  const sRad = (startDeg - 90) * (Math.PI / 180);
  const eRad = (endDeg   - 90) * (Math.PI / 180);
  ctx.beginPath();
  ctx.arc(cx, cy, r, sRad, eRad, false);
}

// Pixel values that match rem sizes assuming 16px base:
const GAUGE_SIZES: Record<string, { r: number; sw: number; outer: number; valPx: number; labelPx: number }> = {
  sm: { r: 34, sw: 5, outer: 80,  valPx: 17, labelPx: 9  },
  md: { r: 44, sw: 6, outer: 104, valPx: 22, labelPx: 10 },
  lg: { r: 58, sw: 8, outer: 136, valPx: 29, labelPx: 12 },
};

function getTrackColor(fontColorHex?: string): string {
  if (!fontColorHex) return 'rgba(255, 255, 255, 0.18)'; // Default dark theme track (slightly brighter outline)
  if (!fontColorHex.startsWith('#')) return 'rgba(255, 255, 255, 0.18)';
  const c = fontColorHex.substring(1);
  let rgb = [255, 255, 255];
  if (c.length === 3) {
    rgb = [parseInt(c[0]+c[0], 16), parseInt(c[1]+c[1], 16), parseInt(c[2]+c[2], 16)];
  } else if (c.length === 6) {
    rgb = [parseInt(c.substring(0, 2), 16), parseInt(c.substring(2, 4), 16), parseInt(c.substring(4, 6), 16)];
  }
  const yiq = ((rgb[0]*299) + (rgb[1]*587) + (rgb[2]*114)) / 1000;
  return yiq < 128 ? 'rgba(15, 23, 42, 0.15)' : 'rgba(255, 255, 255, 0.18)';
}

function drawCircularGauge(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  max: number, color: string, precision: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  const bucket = wW <= 88 ? 'sm' : wW <= 118 ? 'md' : 'lg';
  const { r: baseR, sw: baseSw, outer: baseOuter, valPx: baseVal, labelPx: baseLabel } = GAUGE_SIZES[bucket];

  const scale  = wW / baseOuter;
  const r      = baseR  * scale;
  const sw     = baseSw * scale;
  const valPx  = baseVal   * scale;
  const labPx  = baseLabel * scale;

  const cx = bx + wW / 2;
  const cy = by + wH / 2;

  drawCard(ctx, bx, by, wW, wH, 16 * scale, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  ctx.save();
  ctx.lineCap = 'round';

  // Track arc
  ctx.strokeStyle = getTrackColor(fontColor);
  ctx.lineWidth   = sw;
  drawGaugeArc(ctx, cx, cy, r, ARC_START, ARC_START + ARC_SWEEP);
  ctx.stroke();

  // Fill arc
  if (value !== null && value > 0) {
    const fraction = Math.min(1, Math.max(0, value / max));
    const fillEnd  = ARC_START + fraction * ARC_SWEEP;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 8 * scale;
    drawGaugeArc(ctx, cx, cy, r, ARC_START, fillEnd);
    ctx.stroke();
    ctx.shadowBlur  = 0;
  }

  // Value text
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle   = fontColor ?? '#ffffff';
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  if (!fontColor) {
    ctx.shadowColor = `${color}80`;
    ctx.shadowBlur  = 10 * scale;
  }
  ctx.fillText(displayVal, cx, cy - wH * 0.06);
  ctx.shadowBlur  = 0;

  // Unit
  ctx.fillStyle = fontColor ? `${fontColor}cc` : 'rgba(255,255,255,0.8)';
  ctx.font      = `${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, cx, cy + wH * 0.14);

  // Label
  ctx.fillStyle = fontColor ? `${fontColor}66` : 'rgba(255,255,255,0.4)';
  ctx.font      = `bold ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, cy + wH * 0.28);

  ctx.restore();
}

// ─── NumericReadout — matches NumericReadout.tsx ──────────────────────────────

const READOUT_SIZES: Record<string, { valPx: number; labPx: number; outer: number }> = {
  sm: { valPx: 19, labPx: 9,  outer: 80  },
  md: { valPx: 26, labPx: 11, outer: 100 },
  lg: { valPx: 35, labPx: 13, outer: 120 },
};

function drawNumericReadout(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  color: string, precision: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  const bucket = wW <= 88 ? 'sm' : wW <= 108 ? 'md' : 'lg';
  const { valPx: baseVal, labPx: baseLab, outer } = READOUT_SIZES[bucket];
  const scale  = wW / outer;
  const valPx  = baseVal * scale;
  const labPx  = baseLab * scale;

  drawCard(ctx, bx, by, wW, wH, 12 * scale, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const cx      = bx + wW / 2;
  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  // Value
  ctx.fillStyle   = fontColor ?? color;
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  if (!fontColor) {
    ctx.shadowColor = `${color}80`;
    ctx.shadowBlur  = 8 * scale;
  }
  ctx.fillText(displayVal, cx, by + wH * 0.35);
  ctx.shadowBlur  = 0;

  // Unit
  ctx.fillStyle = fontColor ? `${fontColor}cc` : 'rgba(255,255,255,0.7)';
  ctx.font      = `600 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit.toUpperCase(), cx, by + wH * 0.60);

  // Label
  ctx.fillStyle = fontColor ? `${fontColor}66` : 'rgba(255,255,255,0.4)';
  ctx.font      = `500 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, by + wH * 0.80);

  ctx.restore();
}

// ─── SpeedBar — matches SpeedBar.tsx ─────────────────────────────────────────

function drawSpeedBar(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  color: string, max: number, precision: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const s       = wW / 192;
  const valPx   = 20 * s;   // text-xl
  const labPx   = 10 * s;   // text-[0.65rem]
  const unitPx  = 12 * s;   // text-xs
  const pad     = 12 * s;
  const displayVal = value !== null ? value.toFixed(precision) : '--';

  const labelColor = withAlpha(fontColor, 'rgba(255,255,255,0.5)', 0.5);
  const valueColor = fontColor ?? '#ffffff';
  const unitColor = withAlpha(fontColor, 'rgba(255,255,255,0.6)', 0.7);
  const cardOpacity = opacity ?? 0.88;
  const barBgAlpha = Math.max(0, Math.min(0.65, cardOpacity * 0.6));
  const barOutlineAlpha = Math.max(0, Math.min(0.35, cardOpacity * 0.35));
  const barBorderColor = withAlpha(fontColor, `rgba(255,255,255,${barOutlineAlpha})`, barOutlineAlpha);

  ctx.save();

  // label
  ctx.fillStyle    = labelColor;
  ctx.font         = `500 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), bx + pad, by + wH * 0.28);

  // value
  ctx.textAlign   = 'right';
  ctx.fillStyle   = valueColor;
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  if (!fontColor) {
    ctx.shadowColor = `${color}80`;
    ctx.shadowBlur  = 8 * s;
  }
  ctx.fillText(displayVal, bx + wW - pad - unitPx * 2.5, by + wH * 0.30);
  ctx.shadowBlur  = 0;

  // unit
  ctx.fillStyle = unitColor;
  ctx.font      = `600 ${unitPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + wW - pad, by + wH * 0.30);

  // Progress bar
  const barX = bx + pad;
  const barY = by + wH * 0.58;
  const barW = wW - pad * 2;
  const barH = Math.max(6, 12 * s);

  ctx.fillStyle   = `rgba(0,0,0,${barBgAlpha})`;
  ctx.strokeStyle = barBorderColor;
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, barH / 2);
  ctx.fill();
  ctx.stroke();

  if (value !== null && value > 0) {
    const fraction = Math.min(1, Math.max(0, value / max));
    ctx.fillStyle   = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 10 * s;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * fraction, barH, barH / 2);
    ctx.fill();
    ctx.shadowBlur  = 0;
  }

  ctx.restore();
}

// ─── FrictionCircle — matches FrictionCircle.tsx exactly ─────────────────────

function drawFrictionCircle(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number,
  latG: number | null, lonG: number | null,
  maxG: number,
  color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  const s  = wW;
  const cx = bx + s / 2;
  const cy = by + s / 2;
  const r  = s / 2 - (10 * s / 120);

  drawCard(ctx, bx, by, s, s, s / 2, 'transparent', backgroundSource, canvasW, canvasH, bgColor, opacity);

  const cardOpacity = opacity ?? 0.88;
  const bowlAlpha = Math.max(0, Math.min(0.55, cardOpacity * 0.65));
  const ringAlpha = Math.max(0, Math.min(0.22, cardOpacity * 0.32));
  const dashedAlpha = Math.max(0, Math.min(0.18, cardOpacity * 0.26));
  const crosshairAlpha = Math.max(0, Math.min(0.35, cardOpacity * 0.4));

  ctx.save();

  // Inner background circle
  ctx.fillStyle   = `rgba(0,0,0,${bowlAlpha})`;
  ctx.strokeStyle = withAlpha(fontColor, `rgba(255,255,255,${ringAlpha})`, ringAlpha);
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner ring dashed
  ctx.strokeStyle = withAlpha(fontColor, `rgba(255,255,255,${dashedAlpha})`, dashedAlpha);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crosshairs
  ctx.strokeStyle = withAlpha(fontColor, `rgba(255,255,255,${crosshairAlpha})`, crosshairAlpha);
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(cx,     cy - r); ctx.lineTo(cx,     cy + r);
  ctx.moveTo(cx - r, cy);     ctx.lineTo(cx + r, cy);
  ctx.stroke();

  // ACC / BRK labels
  const labelPx = Math.max(6, 8 * (s / 120));
  ctx.fillStyle    = withAlpha(fontColor, 'rgba(255,255,255,0.4)', 0.45);
  ctx.font         = `${labelPx}px sans-serif`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ACC', cx, cy - r - 2);
  ctx.textBaseline = 'top';
  ctx.fillText('BRK', cx, cy + r + 2);

  // G-dot
  if (latG !== null && lonG !== null) {
    const dotR    = Math.max(3, 5 * (s / 120));
    const clampLat = Math.max(-maxG, Math.min(maxG, latG));
    const clampLon = Math.max(-maxG, Math.min(maxG, lonG));
    const dotX    = cx + (clampLat / maxG) * r;
    const dotY    = cy - (clampLon / maxG) * r;

    ctx.fillStyle   = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 6 * (s / 120);
    ctx.beginPath();
    ctx.arc(dotX, dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur  = 0;
  }

  ctx.restore();
}

// ─── OrientationIndicator — matches OrientationIndicator.tsx ─────────────────

function drawOrientationIndicator(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number,
  roll: number | null, pitch: number | null,
  color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  const s  = wW;
  const cx = bx + s / 2;
  const cy = by + s / 2;
  const r  = s / 2 - (6 * s / 100);

  drawCard(ctx, bx, by, s, s, 16 * (s / 100), 'transparent', backgroundSource, canvasW, canvasH, bgColor, opacity);

  const cardOpacity = opacity ?? 0.88;
  const accentColor = color || '#f97316';
  const bezelAlpha = Math.max(0, Math.min(0.28, cardOpacity * 0.32));
  const bezelColor = withAlpha(fontColor, `rgba(255,255,255,${bezelAlpha})`, bezelAlpha);
  const bowlAlpha = Math.max(0, Math.min(0.65, cardOpacity * 0.75));
  const horizonGlowAlpha = Math.max(0, Math.min(0.55, cardOpacity * 0.6));
  const rollLabelAlpha = Math.max(0, Math.min(0.9, cardOpacity * 0.9));

  ctx.save();

  // Clip to inner circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Background circle fill
  ctx.fillStyle = `rgba(0,0,0,${bowlAlpha})`;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Horizon line
  const rollDeg   = roll ?? 0;
  const pitchOff  = ((pitch ?? 0) / 90) * (r * 0.7);
  const rollRad   = rollDeg * (Math.PI / 180);
  const len       = r * 0.85;
  const hx1 = cx - Math.cos(rollRad) * len;
  const hy1 = cy - Math.sin(rollRad) * len + pitchOff;
  const hx2 = cx + Math.cos(rollRad) * len;
  const hy2 = cy + Math.sin(rollRad) * len + pitchOff;

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth   = 2 * (s / 100);
  ctx.shadowColor = `rgba(255,255,255,${horizonGlowAlpha})`;
  ctx.shadowBlur  = 4 * (s / 100);
  ctx.beginPath();
  ctx.moveTo(hx1, hy1); ctx.lineTo(hx2, hy2);
  ctx.stroke();
  ctx.shadowBlur  = 0;

  // Center crosshair lines
  const arm = 12 * (s / 100);
  const gap = 4  * (s / 100);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth   = 2.5 * (s / 100);
  ctx.shadowColor = accentColor;
  ctx.shadowBlur  = 4 * (s / 100);
  ctx.beginPath();
  ctx.moveTo(cx - arm, cy); ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + arm, cy);
  ctx.stroke();

  // Center dot
  const dotR = 3 * (s / 100);
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur  = 0;

  ctx.restore();

  // Border circle
  ctx.save();
  ctx.strokeStyle = bezelColor;
  ctx.lineWidth   = 2 * (s / 100);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Roll label
  const textY   = by + s - (10 * s / 100);
  const fontPx  = Math.max(7, 11 * (s / 100));
  ctx.fillStyle    = withAlpha(fontColor, `rgba(255,255,255,${rollLabelAlpha})`, rollLabelAlpha);
  ctx.font         = `bold ${fontPx}px monospace`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roll !== null ? `${Math.round(rollDeg)}°` : '--', cx, textY);

  ctx.restore();
}

// ─── MiniSparkline — matches MiniSparkline.tsx ───────────────────────────────

function drawMiniSparkline(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  sparkData: Array<number | null>,
  color: string, label: string, unit: string,
  currentValue: number | null, precision: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const s      = wW / 120;
  const valPx  = 20 * s;
  const labPx  = 10 * s;
  const unitPx = 12 * s;
  const pad    = 12 * s;
  const displayVal = currentValue !== null ? currentValue.toFixed(precision) : '--';

  const valueColor = fontColor ?? '#ffffff';
  const unitColor = withAlpha(fontColor, 'rgba(255,255,255,0.8)', 0.8);
  const labelColor = withAlpha(fontColor, 'rgba(255,255,255,0.5)', 0.5);

  ctx.save();
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';

  // Value + unit row
  ctx.fillStyle   = valueColor;
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  if (!fontColor) {
    ctx.shadowColor = `${color}80`;
    ctx.shadowBlur  = 10 * s;
  }
  ctx.fillText(displayVal, bx + pad, by + wH * 0.25);
  ctx.shadowBlur  = 0;

  const valW = ctx.measureText(displayVal).width;
  ctx.fillStyle = unitColor;
  ctx.font      = `600 ${unitPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + pad + valW + 4, by + wH * 0.26);

  // Sparkline canvas area
  const cX = bx + pad;
  const cY = by + wH * 0.40;
  const cW = wW - pad * 2;
  const cH = wH * 0.42;

  const valid = sparkData.filter((v): v is number => v !== null);
  if (valid.length > 1) {
    const minV  = Math.min(...valid);
    const maxV  = Math.max(...valid);
    const range = maxV - minV || 1;

    ctx.strokeStyle = color;
    ctx.lineWidth   = 2 * s;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 6 * s;
    ctx.beginPath();

    let first = true;
    sparkData.forEach((v, i) => {
      if (v === null) return;
      const x = cX + (i / (sparkData.length - 1)) * cW;
      const y = cY + cH - ((v - minV) / range) * (cH * 0.8) - cH * 0.1;
      if (first) { ctx.moveTo(x, y); first = false; }
      else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Label
  ctx.fillStyle    = labelColor;
  ctx.font         = `500 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label.toUpperCase(), bx + pad, by + wH - pad * 0.5);

  ctx.restore();
}

// ─── PlotOverlay ─────────────────────────────────────────────────────────────

function drawPlotOverlay(
  ctx: CanvasRenderingContext2D,
  chartData: ChartPoint[],
  telemetryTime: number,
  frame: TelemetryFrame | null,
  duration: number,
  PX: number, PY: number, PW: number, PH: number,
  tStart: number, tEnd: number,
  metricsToDraw: MetricKey[],
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  if (chartData.length === 0) return;

  const tRange = Math.max(0.1, tEnd - tStart);
  drawCard(ctx, PX, PY, PW, PH, 12, 'transparent', backgroundSource, canvasW, canvasH, bgColor, opacity);

  const gridColor = withAlpha(fontColor, 'rgba(255,255,255,0.05)', 0.08);
  const legendTextColor = withAlpha(fontColor, 'rgba(255,255,255,0.65)', 0.75);
  const timestampColor = withAlpha(fontColor, 'rgba(255,255,255,0.7)', 0.75);

  ctx.save();

  // Grid
  ctx.strokeStyle = gridColor;
  ctx.lineWidth   = 1;
  for (let i = 1; i < 4; i++) {
    const gy = PY + (PH / 4) * i;
    ctx.beginPath(); ctx.moveTo(PX, gy); ctx.lineTo(PX + PW, gy); ctx.stroke();
  }

  // Legend
  let lx = PX + 10;
  metricsToDraw.forEach(m => {
    const md = METRICS[m]; if (!md) return;
    ctx.fillStyle    = md.defaultColor;
    ctx.font         = '10px sans-serif';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'middle';
    ctx.beginPath(); ctx.arc(lx + 4, PY + 13, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = legendTextColor;
    ctx.fillText(md.label, lx + 12, PY + 13);
    lx += ctx.measureText(md.label).width + 24;
  });

  // Lines
  metricsToDraw.forEach(metric => {
    let minV = Infinity, maxV = -Infinity;
    for (const pt of chartData) {
      if (pt.t < tStart || pt.t > tEnd) continue;
      const v = pt[metric as keyof ChartPoint] as number | null;
      if (v !== null && !isNaN(v)) { if (v < minV) minV = v; if (v > maxV) maxV = v; }
    }
    if (minV === Infinity) return;

    const range    = maxV - minV;
    const pad      = range === 0 ? 1 : range * 0.1;
    const scaleMin = minV - pad, scaleMax = maxV + pad;
    const scaleR   = scaleMax - scaleMin;

    ctx.strokeStyle = METRICS[metric]?.defaultColor ?? '#fff';
    ctx.lineWidth   = 2;
    ctx.beginPath();
    let first = true;
    for (const pt of chartData) {
      if (pt.t < tStart || pt.t > tEnd) continue;
      const val = pt[metric as keyof ChartPoint] as number | null;
      if (val === null || isNaN(val)) continue;
      const x = PX + ((pt.t - tStart) / tRange) * PW;
      const y = PY + PH - ((val - scaleMin) / (scaleR || 1)) * PH;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (frame && telemetryTime >= tStart && telemetryTime <= tEnd) {
      const cVal = frame[metric as keyof TelemetryFrame] as number | null;
      if (cVal !== null && !isNaN(cVal)) {
        const hx = PX + ((telemetryTime - tStart) / tRange) * PW;
        const hy = PY + PH - ((cVal - scaleMin) / (scaleR || 1)) * PH;
        ctx.shadowColor = METRICS[metric]?.defaultColor ?? '#fff';
        ctx.shadowBlur  = 8;
        ctx.fillStyle   = '#ffffff';
        ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur  = 0;
      }
    }
  });

  // Timestamp
  const phX = PX + ((Math.min(tEnd, Math.max(tStart, telemetryTime)) - tStart) / tRange) * PW;
  ctx.fillStyle    = timestampColor;
  ctx.font         = '10px monospace';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${telemetryTime.toFixed(1)}s`, phX, PY - 2);

  ctx.restore();
}

// ─── TrackMapOverlay ─────────────────────────────────────────────────────────

interface TrackMapCache {
  key: string;
  canvas: HTMLCanvasElement;
  gXY: (x: number, y: number) => { cx: number; cy: number };
}

let trackMapCache: TrackMapCache | null = null;

function findClosestTrackIndex(trackPoints: TrackPoint[], telemetryTime: number): number {
  if (!trackPoints.length) return 0;
  let lo = 0;
  let hi = trackPoints.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (trackPoints[mid].t < telemetryTime) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(trackPoints[lo - 1].t - telemetryTime) < Math.abs(trackPoints[lo].t - telemetryTime)) {
    return lo - 1;
  }
  return lo;
}

function getTrackMapCache(trackPoints: TrackPoint[], MX: number, MY: number, MS: number): TrackMapCache {
  const first = trackPoints[0];
  const last = trackPoints[trackPoints.length - 1];
  const key = `${trackPoints.length}:${first?.t}:${last?.t}:${first?.x}:${last?.x}:${MS}:${MX}:${MY}`;
  if (trackMapCache && trackMapCache.key === key) return trackMapCache;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let maxSpeed = 0;
  for (const p of trackPoints) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    if (p.speed && p.speed > maxSpeed) maxSpeed = p.speed;
  }

  const rangeX   = maxX - minX, rangeY = maxY - minY;
  const maxRange = Math.max(rangeX, rangeY) || 1;
  const pad      = 12, usable = MS - pad * 2;
  const scale    = usable / maxRange;
  const offX     = MX + pad + (usable - rangeX * scale) / 2;
  const offY     = MY + pad + (usable - rangeY * scale) / 2;

  const gXY = (x: number, y: number) => ({
    cx: offX + (x - minX) * scale,
    cy: offY + usable - (y - minY) * scale,
  });

  const speedColor = (sp: number) => {
    const ratio = Math.min(1, Math.max(0, sp / (maxSpeed || 80)));
    if (ratio < 0.5) {
      const t = ratio * 2;
      return `rgb(${~~(30+(74-30)*t)},${~~(58+(222-58)*t)},${~~(95+(128-95)*t)})`;
    }
    const t = (ratio - 0.5) * 2;
    return `rgb(${~~(74+(249-74)*t)},${~~(222+(115-222)*t)},${~~(128+(22-128)*t)})`;
  };

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(MS));
  canvas.height = Math.max(1, Math.round(MS));
  const cctx = canvas.getContext('2d')!;
  cctx.lineWidth = 3.5;
  cctx.lineCap = 'round';
  cctx.lineJoin = 'round';
  for (let i = 0; i < trackPoints.length - 1; i++) {
    const c1 = gXY(trackPoints[i].x, trackPoints[i].y);
    const c2 = gXY(trackPoints[i + 1].x, trackPoints[i + 1].y);
    cctx.strokeStyle = speedColor(trackPoints[i].speed ?? 0);
    cctx.beginPath();
    cctx.moveTo(c1.cx - MX, c1.cy - MY);
    cctx.lineTo(c2.cx - MX, c2.cy - MY);
    cctx.stroke();
  }

  trackMapCache = { key, canvas, gXY };
  return trackMapCache;
}

function drawTrackMapOverlay(
  ctx: CanvasRenderingContext2D,
  trackPoints: TrackPoint[],
  telemetryTime: number,
  MX: number, MY: number, MS: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  if (trackPoints.length === 0) return;

  drawCard(ctx, MX, MY, MS, MS, 12, 'transparent', backgroundSource, canvasW, canvasH, bgColor, opacity);

  const captionColor = withAlpha(fontColor, 'rgba(255,255,255,0.7)', 0.8);
  const cache = getTrackMapCache(trackPoints, MX, MY, MS);

  ctx.save();
  ctx.drawImage(cache.canvas, MX, MY, MS, MS);

  const closestIdx = findClosestTrackIndex(trackPoints, telemetryTime);
  const gXY = cache.gXY;
  const curr = trackPoints[closestIdx];
  if (curr) {
    const cc = gXY(curr.x, curr.y);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(cc.cx, cc.cy, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle    = captionColor;
    ctx.font         = 'bold 9px sans-serif';
    ctx.textAlign    = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('LIVE MAP', MX + MS - 8, MY + 8);
  }

  ctx.restore();
}

// ─── LabelCard — matches LabelCard.tsx ────────────────────────────────────────

function drawLabelCard(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  text: string, subtext: string | undefined, color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 14, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const scale  = wW / 240;
  const mainPx = 18 * scale;
  const subPx  = 11 * scale;
  const cx     = bx + wW / 2;

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  // Main text
  ctx.font        = `bold ${mainPx}px "Inter", -apple-system, sans-serif`;
  ctx.fillStyle   = fontColor ?? color;
  if (!fontColor) {
    ctx.shadowColor = `${color}60`;
    ctx.shadowBlur  = 10 * scale;
  }
  const textY = subtext ? by + wH * 0.38 : by + wH * 0.5;
  ctx.fillText(text || 'Label', cx, textY);
  ctx.shadowBlur  = 0;

  // Subtext
  if (subtext) {
    ctx.font      = `600 ${subPx}px "Inter", -apple-system, sans-serif`;
    ctx.fillStyle = fontColor ? `${fontColor}8c` : 'rgba(255,255,255,0.5)';
    ctx.fillText(subtext.toUpperCase(), cx, by + wH * 0.70);
  }
  ctx.restore();
}

// ─── RideTimer — matches RideTimer.tsx ────────────────────────────────────────

function drawRideTimer(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  telemetryTime: number, duration: number,
  direction: 'up' | 'down', color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const scale = wW / 170;
  const timePx  = 25 * scale;
  const labPx   = 10 * scale;
  const cx = bx + wW / 2;

  const t = direction === 'up' ? telemetryTime : Math.max(0, duration - telemetryTime);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const tenths = Math.floor((t % 1) * 10);
  const formatted = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${tenths}`;

  const valueColor = fontColor ?? color;
  const labelColor = withAlpha(fontColor, 'rgba(255,255,255,0.45)', 0.55);

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  // Time value
  ctx.font        = `bold ${timePx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillStyle   = valueColor;
  if (!fontColor) {
    ctx.shadowColor = `${color}60`;
    ctx.shadowBlur  = 8 * scale;
  }
  ctx.fillText(formatted, cx, by + wH * 0.40);
  ctx.shadowBlur  = 0;

  // Direction label
  ctx.font      = `600 ${labPx}px sans-serif`;
  ctx.fillStyle = labelColor;
  ctx.fillText(direction === 'up' ? 'ELAPSED' : 'REMAINING', cx, by + wH * 0.72);

  ctx.restore();
}

// ─── CompassRose ─────────────────────────────────────────────────────────────

function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, s: number,
  heading: number | null,
  color: string,
  precision: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  const r = s / 2 - 8;
  drawCard(ctx, bx, by, s, s, r, 'transparent', backgroundSource, canvasW, canvasH, bgColor, opacity);

  const cx = bx + s / 2;
  const cy = by + s / 2;
  const pointerColor = color || '#f87171';
  const baseTextColor = fontColor ?? '#ffffff';
  const tickTextColor = withAlpha(fontColor, 'rgba(255,255,255,0.4)', 0.45);
  const gridColor = withAlpha(fontColor, 'rgba(255,255,255,0.15)', 0.18);

  ctx.save();

  // Background circle
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const currentHeading = heading ?? 0;

  // Rotating Group
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-currentHeading) * Math.PI / 180);
  ctx.translate(-cx, -cy);

  // Dial grid
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.stroke();

  // Ticks
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = i * 30;
    const isCardinal = angle % 90 === 0;
    let label = '';
    if (angle === 0) label = 'N';
    else if (angle === 90) label = 'E';
    else if (angle === 180) label = 'S';
    else if (angle === 270) label = 'W';
    return { angle, isCardinal, label };
  });

  ticks.forEach(({ angle, isCardinal, label }) => {
    const rad = (angle - 90) * (Math.PI / 180);
    const x1 = cx + (r - 10) * Math.cos(rad);
    const y1 = cy + (r - 10) * Math.sin(rad);
    const x2 = cx + (r - 4) * Math.cos(rad);
    const y2 = cy + (r - 4) * Math.sin(rad);

    ctx.strokeStyle = isCardinal ? pointerColor : tickTextColor;
    ctx.lineWidth = isCardinal ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (label) {
      const tx = cx + (r - 18) * Math.cos(rad);
      const ty = cy + (r - 18) * Math.sin(rad);
      ctx.fillStyle = label === 'N' ? pointerColor : baseTextColor;
      ctx.font = `bold ${Math.max(7, 10 * (s / 120))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx, ty);
    }
  });

  ctx.restore();

  // Draw static header needle
  ctx.fillStyle = pointerColor;
  ctx.shadowColor = pointerColor;
  ctx.shadowBlur = 3 * (s / 120);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 3);
  ctx.lineTo(cx - 4 * (s / 120), cy - r + 11);
  ctx.lineTo(cx + 4 * (s / 120), cy - r + 11);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Outer bezel
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Digital readout text
  const displayVal = heading !== null ? `${currentHeading.toFixed(precision)}°` : '--';
  ctx.fillStyle = baseTextColor;
  ctx.font = `bold ${Math.max(10, 13 * (s / 120))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayVal, cx, cy - 2 * (s / 120));

  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirIndex = Math.round(currentHeading / 45) % 8;
  const directionStr = heading !== null ? directions[dirIndex] : '--';

  ctx.fillStyle = pointerColor;
  ctx.font = `bold ${Math.max(7, 9 * (s / 120))}px sans-serif`;
  ctx.shadowColor = pointerColor;
  ctx.shadowBlur = 3 * (s / 120);
  ctx.fillText(directionStr, cx, cy + 10 * (s / 120));
  ctx.shadowBlur = 0;

  ctx.restore();
}

// ─── GMeterCluster ───────────────────────────────────────────────────────────

function drawGMeterCluster(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  latG: number | null, lonG: number | null, vertG: number | null,
  maxG: number, color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const scale = wW / 170;
  const padding = 10 * scale;
  const rowH = (wH - padding * 2) / 3;
  const barH = 6 * scale;
  const textFontSize = Math.max(7, 9 * scale);

  const labelColor = withAlpha(fontColor, 'rgba(255,255,255,0.5)', 0.55);
  const valueColor = fontColor ?? '#ffffff';
  const dividerColor = withAlpha(fontColor, 'rgba(255,255,255,0.3)', 0.3);
  const barBg = withAlpha(fontColor, 'rgba(255,255,255,0.1)', 0.12);
  const barBorder = withAlpha(fontColor, 'rgba(255,255,255,0.05)', 0.08);

  const drawRow = (idx: number, label: string, val: number | null, rowColor: string) => {
    const rowY = by + padding + idx * rowH;
    const formatG = (v: number | null) => {
      if (v === null || isNaN(v)) return '--';
      const prefix = v >= 0 ? '+' : '';
      return `${prefix}${v.toFixed(2)}G`;
    };

    ctx.save();
    
    // Draw label
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = labelColor;
    ctx.font = `bold ${textFontSize}px sans-serif`;
    ctx.fillText(label.toUpperCase(), bx + padding, rowY + rowH * 0.25);

    // Draw value
    ctx.textAlign = 'right';
    ctx.fillStyle = valueColor;
    ctx.font = `bold ${textFontSize}px "JetBrains Mono", monospace`;
    ctx.fillText(formatG(val), bx + wW - padding, rowY + rowH * 0.25);

    // Bar background
    const barY = rowY + rowH * 0.55;
    const barW = wW - padding * 2;
    ctx.fillStyle = barBg;
    ctx.strokeStyle = barBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx + padding, barY, barW, barH, barH / 2);
    ctx.fill();
    ctx.stroke();

    // Center divider
    ctx.fillStyle = dividerColor;
    ctx.fillRect(bx + padding + barW / 2, barY, 1, barH);

    // G fill
    const gVal = val ?? 0;
    const pct = Math.max(-50, Math.min(50, (gVal / maxG) * 50));
    
    ctx.fillStyle = rowColor;
    ctx.shadowColor = rowColor;
    ctx.shadowBlur = 6 * scale;

    ctx.beginPath();
    if (pct >= 0) {
      const fillW = (pct / 100) * barW;
      ctx.roundRect(bx + padding + barW / 2, barY, fillW, barH, barH / 2);
    } else {
      const fillW = (Math.abs(pct) / 100) * barW;
      ctx.roundRect(bx + padding + barW / 2 - fillW, barY, fillW, barH, barH / 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  };

  drawRow(0, 'Lateral', latG, '#fb923c');
  drawRow(1, 'Longitud.', lonG, '#facc15');
  drawRow(2, 'Vertical', vertG, '#c084fc');
}

// ─── RideStatsCard ───────────────────────────────────────────────────────────

let cachedStats: { maxSpeed: number, maxG: number, elevationDrop: number } | null = null;
let cachedTimelineLen = 0;

function getCachedStats(timeline: any[]) {
  if (!timeline || !timeline.length) return { maxSpeed: 0, maxG: 0, elevationDrop: 0 };
  if (cachedStats && cachedTimelineLen === timeline.length) {
    return cachedStats;
  }
  
  let maxSpeed = 0;
  let maxG = 0;
  let maxAlt = -Infinity;
  let minAlt = Infinity;

  for (let i = 0; i < timeline.length; i++) {
    const f = timeline[i];
    if (f.speed !== null && f.speed > maxSpeed) maxSpeed = f.speed;
    if (f.gForce !== null && f.gForce > maxG) maxG = f.gForce;
    if (f.altitude !== null) {
      if (f.altitude > maxAlt) maxAlt = f.altitude;
      if (f.altitude < minAlt) minAlt = f.altitude;
    }
  }

  const elevationDrop = (maxAlt !== -Infinity && minAlt !== Infinity) ? (maxAlt - minAlt) : 0;
  cachedStats = { maxSpeed, maxG, elevationDrop };
  cachedTimelineLen = timeline.length;
  return cachedStats;
}

function drawRideStatsCard(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  timeline: any[],
  color: string,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
  canvasW?: number,
  canvasH?: number,
  fontColor?: string,
  bgColor?: string,
  opacity?: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color, backgroundSource, canvasW, canvasH, bgColor, opacity);

  const scale = wW / 250;
  const headerColor = withAlpha(fontColor, 'rgba(255,255,255,0.4)', 0.5);
  const dividerColor = withAlpha(fontColor, 'rgba(255,255,255,0.1)', 0.14);
  const labelColor = withAlpha(fontColor, 'rgba(255,255,255,0.5)', 0.6);
  const valueColor = fontColor ?? '#ffffff';
  const padding = 12 * scale;
  
  const stats = getCachedStats(timeline);
  
  ctx.save();

  // Header Title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = headerColor;
  ctx.font = `extrabold ${Math.max(8, 10 * scale)}px sans-serif`;
  ctx.fillText('RIDE SUMMARY', bx + padding, by + padding);

  // Status Dot
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6 * scale;
  ctx.beginPath();
  ctx.arc(bx + wW - padding, by + padding, 3 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Horizontal separator line
  ctx.strokeStyle = dividerColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + padding, by + padding * 2);
  ctx.lineTo(bx + wW - padding, by + padding * 2);
  ctx.stroke();

  // Column drawing helper
  const drawCol = (colIdx: number, title: string, value: string) => {
    const cx = bx + padding + (colIdx * (wW - padding * 2) / 3) + ((wW - padding * 2) / 6);
    
    // Label text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = labelColor;
    ctx.font = `500 ${Math.max(7, 9 * scale)}px sans-serif`;
    ctx.fillText(title, cx, by + wH * 0.5);

    // Value text
    ctx.fillStyle = valueColor;
    ctx.font = `bold ${Math.max(11, 14 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText(value, cx, by + wH * 0.76);
  };

  const speedStr = stats ? `${stats.maxSpeed.toFixed(1)} MPH` : '-- MPH';
  const gStr = stats ? `${stats.maxG.toFixed(2)} G` : '-- G';
  const dropStr = stats ? `${stats.elevationDrop.toFixed(0)} FT` : '-- FT';

  drawCol(0, 'MAX SPEED', speedStr);
  drawCol(1, 'PEAK Gs', gStr);
  drawCol(2, 'MAX DROP', dropStr);

  ctx.restore();
}

// ─── Sync-mode alignment overlay ───────────────────────────────────────────────

/**
 * Minimal telemetry overlay shown DURING the sync step (not the full designed HUD).
 * A compact glass readout of live speed + G at the current telemetryTime, so the
 * user can align the data to the footage by watching values move on the frame.
 */
export function drawSyncOverlay(
  ctx: CanvasRenderingContext2D,
  frame: TelemetryFrame | null,
  canvasW: number,
  canvasH: number,
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
) {
  if (!frame) return;

  const scale = Math.max(0.75, Math.min(1.6, canvasW / 900));
  const pad = 12 * scale;
  const cardW = 150 * scale;
  const cardH = 76 * scale;
  const bx = pad;
  const by = pad;

  drawCard(ctx, bx, by, cardW, cardH, 12 * scale, '#22d3ee', backgroundSource, canvasW, canvasH);

  const speed = frame.speed ?? null;
  const g = frame.gForce ?? null;
  const cx = bx + cardW / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // "SYNC PREVIEW" caption
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = `bold ${8 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText('SYNC PREVIEW', cx, by + 12 * scale);

  // Speed
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${20 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText(speed !== null ? `${speed.toFixed(1)}` : '--', bx + cardW * 0.32, by + cardH * 0.55);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `${8 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText('MPH', bx + cardW * 0.32, by + cardH * 0.82);

  // G
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${20 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText(g !== null ? `${g.toFixed(2)}` : '--', bx + cardW * 0.72, by + cardH * 0.55);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `${8 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText('G', bx + cardW * 0.72, by + cardH * 0.82);

  ctx.restore();
}

// ─── Main drawHUD export ──────────────────────────────────────────────────────

export function drawHUD(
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
  timeline: TelemetryFrame[],
  widgetScale = 1.0,           // export scale: canvasDisplayPx / editorDisplayPx
  backgroundSource?: HTMLVideoElement | HTMLCanvasElement,
) {
  if (!frame) return;

  prepareGlassBackground(ctx, backgroundSource, canvasW, canvasH);

  const editorCanvasW = useHUDStore.getState().canvasWidth || 1920;
  const editorCanvasH = useHUDStore.getState().canvasHeight || 1080;

  for (const w of widgets) {
    if (!w.visible) continue;
    const def = METRICS[w.metric];
    if (!def) continue;

    const { bx, by, wW, wH } = computeWidgetBox(
      w, layoutMode, canvasW, canvasH, editorCanvasW, editorCanvasH, widgetScale,
    );

    const value       = frame[w.metric as keyof TelemetryFrame] as number | null;
    const autoMax     = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : (w.maxValue ?? def.defaultMax);
    const precision   = w.precision ?? 1;

    if (w.type === 'plot') {
      const tStart        = Math.max(0, -syncOffset);
      const tEnd          = Math.min(duration, videoDuration - syncOffset);
      const metricsToDraw = (w.plotMetrics as MetricKey[]) || ['speed', 'gForce', 'altitude'];
      drawPlotOverlay(ctx, chartData, telemetryTime, frame, duration, bx, by, wW, wH, tStart, tEnd, metricsToDraw, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
    } else if (w.type === 'track-map') {
      drawTrackMapOverlay(ctx, trackPoints, telemetryTime, bx, by, wW, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
    } else {
      const defaultDims = getWidgetDefaultSizes(w.type, w.size);
      const dimsW = defaultDims.width * widgetScale;
      const dimsH = defaultDims.height * widgetScale;

      ctx.save();
      // Translate to center of widget
      ctx.translate(bx + wW / 2, by + wH / 2);
      // Scale context
      ctx.scale(wW / dimsW, wH / dimsH);

      const obx = -dimsW / 2;
      const oby = -dimsH / 2;

      if (w.type === 'gauge') {
        drawCircularGauge(ctx, obx, oby, dimsW, dimsH, value, def.label, def.unit, resolvedMax, w.color, precision, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'readout') {
        drawNumericReadout(ctx, obx, oby, dimsW, dimsH, value, def.label, def.unit, w.color, precision, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'speed-bar') {
        drawSpeedBar(ctx, obx, oby, dimsW, dimsH, value, def.label, def.unit, w.color, resolvedMax, precision, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'friction-circle') {
        drawFrictionCircle(ctx, obx, oby, dimsW, frame.lateralG ?? null, frame.longitudinalG ?? null, resolvedMax || 2.0, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'orientation') {
        drawOrientationIndicator(ctx, obx, oby, dimsW, frame.roll ?? null, frame.pitch ?? null, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'sparkline') {
        const idx          = Math.floor(frame.t * TIMELINE_HZ);
        const windowFrames = (w.sparklineWindowS ?? SPARKLINE_WINDOW_S) * TIMELINE_HZ;
        const start        = Math.max(0, idx - windowFrames);
        const sparkData    = timeline
          .slice(start, idx + 1)
          .map(f => (f[w.metric as keyof TelemetryFrame] as number | null) ?? null);
        drawMiniSparkline(ctx, obx, oby, dimsW, dimsH, sparkData, w.color, def.label, def.unit, value, precision, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'label-card') {
        drawLabelCard(ctx, obx, oby, dimsW, dimsH, w.labelText ?? def.label, w.labelSubtext, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'timestamp-card') {
        const projectStore = useProjectStore.getState();
        const baseDate = projectStore.videoMetadata?.recordDate || null;
        const activeTime = telemetryTime + syncOffset;
        const formattedDate = formatTimestamp(
          baseDate,
          activeTime,
          w.timestampFormat ?? 'MM/DD/YYYY HH:MM:SS',
          w.timestampType ?? 'dynamic',
          w.timestampTimezone ?? 'local'
        );
        drawLabelCard(ctx, obx, oby, dimsW, dimsH, formattedDate, w.labelSubtext, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'timer') {
        drawRideTimer(ctx, obx, oby, dimsW, dimsH, telemetryTime, duration, w.timerDirection ?? 'up', w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'compass-rose') {
        const headingVal = frame.heading ?? value;
        drawCompassRose(ctx, obx, oby, dimsW, headingVal, w.color, precision, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'g-meter-cluster') {
        drawGMeterCluster(ctx, obx, oby, dimsW, dimsH, frame.lateralG ?? null, frame.longitudinalG ?? null, frame.verticalG ?? null, resolvedMax, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      } else if (w.type === 'ride-stats-card') {
        drawRideStatsCard(ctx, obx, oby, dimsW, dimsH, timeline, w.color, backgroundSource, canvasW, canvasH, w.fontColor, w.bgColor, w.opacity);
      }

      ctx.restore();
    }
  }
}
