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
import { getAutoMax } from '@/lib/utils';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint } from '@/lib/types';
import { useHUDStore } from '@/stores/useHUDStore';

// ─── Shared helpers ──────────────────────────────────────────────────────────

/** Glass card — matches `.glass` CSS class:
 *  linear-gradient(135deg, rgba(255,255,255,0.05) → t-panel) + border */
function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radius: number,
  color = 'transparent'
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);

  // Glassmorphism gradient: matches `.glass` linear-gradient
  const grad = ctx.createLinearGradient(x, y, x + w, y + h); // 135 deg approx
  grad.addColorStop(0, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1, 'rgba(10,10,20,0.88)');
  ctx.fillStyle = grad;
  ctx.fill();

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
//
// SIZES from CircularGauge.tsx:
//   sm: { r: 34, sw: 5,  outer: 80,  fontSize: '1.1rem', labelSize: '0.6rem' }
//   md: { r: 44, sw: 6,  outer: 104, fontSize: '1.4rem', labelSize: '0.65rem' }
//   lg: { r: 58, sw: 8,  outer: 136, fontSize: '1.8rem', labelSize: '0.75rem' }
//
// ARC_START=135, ARC_SWEEP=270 (degrees, top=0, clockwise).
// polarToXY: angle from top, clockwise → (angleDeg-90)*π/180 in standard math.

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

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
// 1.1rem=17.6, 1.4rem=22.4, 1.8rem=28.8, 0.6rem=9.6, 0.65rem=10.4, 0.75rem=12
const GAUGE_SIZES: Record<string, { r: number; sw: number; outer: number; valPx: number; labelPx: number }> = {
  sm: { r: 34, sw: 5, outer: 80,  valPx: 17, labelPx: 9  },
  md: { r: 44, sw: 6, outer: 104, valPx: 22, labelPx: 10 },
  lg: { r: 58, sw: 8, outer: 136, valPx: 29, labelPx: 12 },
};

function drawCircularGauge(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  max: number, color: string, precision: number
) {
  // Pick size bucket closest to actual rendered width
  const bucket = wW <= 88 ? 'sm' : wW <= 118 ? 'md' : 'lg';
  const { r: baseR, sw: baseSw, outer: baseOuter, valPx: baseVal, labelPx: baseLabel } = GAUGE_SIZES[bucket];

  // Scale internal geometry to the allocated rect
  const scale  = wW / baseOuter;
  const r      = baseR  * scale;
  const sw     = baseSw * scale;
  const valPx  = baseVal   * scale;
  const labPx  = baseLabel * scale;

  const cx = bx + wW / 2;
  const cy = by + wH / 2;

  drawCard(ctx, bx, by, wW, wH, 16 * scale, color);

  ctx.save();
  ctx.lineCap = 'round';

  // Track arc
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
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

  ctx.fillStyle   = '#ffffff';
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.shadowColor = `${color}80`;
  ctx.shadowBlur  = 10 * scale;
  ctx.fillText(displayVal, cx, cy - wH * 0.06);
  ctx.shadowBlur  = 0;

  // Unit
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font      = `${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, cx, cy + wH * 0.14);

  // Label
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font      = `bold ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, cy + wH * 0.28);

  ctx.restore();
}

// ─── NumericReadout — matches NumericReadout.tsx ──────────────────────────────
//
// SIZES from NumericReadout.tsx:
//   sm: { val: '1.2rem', label: '0.6rem' }  → 19.2, 9.6
//   md: { val: '1.6rem', label: '0.7rem' }  → 25.6, 11.2
//   lg: { val: '2.2rem', label: '0.8rem' }  → 35.2, 12.8
//
// Component: glass rounded-xl px-4 py-3, flex col, items-center, gap-1.
// min-w-[5rem] = 80px. No fixed height — content-sized.

const READOUT_SIZES: Record<string, { valPx: number; labPx: number; outer: number }> = {
  sm: { valPx: 19, labPx: 9,  outer: 80  },
  md: { valPx: 26, labPx: 11, outer: 100 },
  lg: { valPx: 35, labPx: 13, outer: 120 },
};

function drawNumericReadout(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  color: string, precision: number
) {
  const bucket = wW <= 88 ? 'sm' : wW <= 108 ? 'md' : 'lg';
  const { valPx: baseVal, labPx: baseLab, outer } = READOUT_SIZES[bucket];
  const scale  = wW / outer;
  const valPx  = baseVal * scale;
  const labPx  = baseLab * scale;

  drawCard(ctx, bx, by, wW, wH, 12 * scale, color);

  const cx      = bx + wW / 2;
  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  // Value — uses color as text color (matches style={{ color }} in TSX)
  ctx.fillStyle   = color;
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.shadowColor = `${color}80`;
  ctx.shadowBlur  = 8 * scale;
  ctx.fillText(displayVal, cx, by + wH * 0.35);
  ctx.shadowBlur  = 0;

  // Unit — text-white/70 uppercase font-semibold
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font      = `600 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit.toUpperCase(), cx, by + wH * 0.60);

  // Label — text-white/40 uppercase tracking-widest
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font      = `500 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, by + wH * 0.80);

  ctx.restore();
}

// ─── SpeedBar — matches SpeedBar.tsx ─────────────────────────────────────────
//
// Component: glass rounded-xl p-3, flex col, gap-2, min-w-[12rem]=192px.
// Row: label (text-[0.65rem] tracking-widest) + value (text-xl=20px bold) + unit (text-xs)
// Bar: h-3 (12px), bg-black/40, rounded-full, overflow-hidden.

function drawSpeedBar(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  value: number | null, label: string, unit: string,
  color: string, max: number, precision: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color);

  // Scale font sizes from component rem values, relative to a 192px base width
  const s       = wW / 192;
  const valPx   = 20 * s;   // text-xl
  const labPx   = 10 * s;   // text-[0.65rem]
  const unitPx  = 12 * s;   // text-xs
  const pad     = 12 * s;
  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.save();

  // label — top-left, text-white/50 uppercase tracking-widest
  ctx.fillStyle    = 'rgba(255,255,255,0.5)';
  ctx.font         = `500 ${labPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), bx + pad, by + wH * 0.28);

  // value — top-right, text-xl bold, color glow
  ctx.textAlign   = 'right';
  ctx.fillStyle   = '#ffffff';
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.shadowColor = `${color}80`;
  ctx.shadowBlur  = 8 * s;
  ctx.fillText(displayVal, bx + wW - pad - unitPx * 2.5, by + wH * 0.30);
  ctx.shadowBlur  = 0;

  // unit
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font      = `600 ${unitPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + wW - pad, by + wH * 0.30);

  // Progress bar — h-3=12px, bg-black/40, rounded-full
  const barX = bx + pad;
  const barY = by + wH * 0.58;
  const barW = wW - pad * 2;
  const barH = Math.max(6, 12 * s);

  ctx.fillStyle   = 'rgba(0,0,0,0.4)';
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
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
//
// SIZES from FrictionCircle.tsx: { sm: 80, md: 120, lg: 160 }
// G-dot is orange (#f97316) not the widget color! (fixed)

function drawFrictionCircle(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number,
  latG: number | null, lonG: number | null,
  maxG: number
) {
  // Sizes match FrictionCircle.tsx: cx=s/2, cy=s/2, r=(s/2)-10
  const s  = wW;
  const cx = bx + s / 2;
  const cy = by + s / 2;
  const r  = s / 2 - (10 * s / 120); // scaled 10px from 120px base

  // glass rounded-full — use a circular clip for the whole widget
  drawCard(ctx, bx, by, s, s, s / 2);

  ctx.save();

  // Inner background circle (matches: fill rgba(0,0,0,0.4) stroke rgba(255,255,255,0.15))
  ctx.fillStyle   = 'rgba(0,0,0,0.4)';
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner ring dashed (matches: r*0.5, strokeDasharray="3 3")
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crosshairs (rgba(255,255,255,0.2))
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(cx,     cy - r); ctx.lineTo(cx,     cy + r);
  ctx.moveTo(cx - r, cy);     ctx.lineTo(cx + r, cy);
  ctx.stroke();

  // ACC / BRK labels (fontSize=8, fill rgba(255,255,255,0.4), textAnchor=middle)
  const labelPx = Math.max(6, 8 * (s / 120));
  ctx.fillStyle    = 'rgba(255,255,255,0.4)';
  ctx.font         = `${labelPx}px sans-serif`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ACC', cx, cy - r - 2);
  ctx.textBaseline = 'top';
  ctx.fillText('BRK', cx, cy + r + 2);

  // G-dot — ORANGE (#f97316) with drop-shadow, r=5 (matches <circle r={5} fill="#f97316">)
  if (latG !== null && lonG !== null) {
    const dotR    = Math.max(3, 5 * (s / 120));
    const clampLat = Math.max(-maxG, Math.min(maxG, latG));
    const clampLon = Math.max(-maxG, Math.min(maxG, lonG));
    const dotX    = cx + (clampLat / maxG) * r;
    const dotY    = cy - (clampLon / maxG) * r;

    ctx.fillStyle   = '#f97316';
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur  = 6 * (s / 120);
    ctx.beginPath();
    ctx.arc(dotX, dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur  = 0;
  }

  ctx.restore();
}

// ─── OrientationIndicator — matches OrientationIndicator.tsx ─────────────────
//
// SIZES from OrientationIndicator.tsx: { sm: 72, md: 100, lg: 128 }
// Uses SVG clipPath in TSX — replicated with canvas clip region.
// Horizon line NOT clipped on the circle border in canvas — approximate by
// clipping before drawing the line.

function drawOrientationIndicator(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number,
  roll: number | null, pitch: number | null
) {
  const s  = wW;
  const cx = bx + s / 2;
  const cy = by + s / 2;
  // r = s/2 - 6 (matches OrientationIndicator.tsx: r = s/2 - 6)
  const r  = s / 2 - (6 * s / 100);

  // glass rounded-2xl
  drawCard(ctx, bx, by, s, s, 16 * (s / 100));

  ctx.save();

  // Clip to inner circle (matches <clipPath id="circle-clip"><circle /></clipPath>)
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Background circle fill (rgba(0,0,0,0.6))
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Horizon line (roll + pitch)
  const rollDeg   = roll ?? 0;
  const pitchOff  = ((pitch ?? 0) / 90) * (r * 0.7);
  const rollRad   = rollDeg * (Math.PI / 180);
  const len       = r * 0.85;
  const hx1 = cx - Math.cos(rollRad) * len;
  const hy1 = cy - Math.sin(rollRad) * len + pitchOff;
  const hx2 = cx + Math.cos(rollRad) * len;
  const hy2 = cy + Math.sin(rollRad) * len + pitchOff;

  // Horizon line: stroke="rgba(255,255,255,0.9)" strokeWidth=2, filter drop-shadow
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth   = 2 * (s / 100);
  ctx.shadowColor = 'rgba(255,255,255,0.6)';
  ctx.shadowBlur  = 4 * (s / 100);
  ctx.beginPath();
  ctx.moveTo(hx1, hy1); ctx.lineTo(hx2, hy2);
  ctx.stroke();
  ctx.shadowBlur  = 0;

  // Center crosshair lines (orange, x1=cx-12 etc, strokeWidth=2.5)
  const arm = 12 * (s / 100);
  const gap = 4  * (s / 100);
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth   = 2.5 * (s / 100);
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur  = 4 * (s / 100);
  ctx.beginPath();
  ctx.moveTo(cx - arm, cy); ctx.lineTo(cx - gap, cy);
  ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + arm, cy);
  ctx.stroke();

  // Center dot (r=3, fill #f97316)
  const dotR = 3 * (s / 100);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur  = 0;

  ctx.restore(); // releases clip

  // Border circle: stroke rgba(255,255,255,0.2), strokeWidth=2
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth   = 2 * (s / 100);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Roll label: fontSize=11, fontWeight=bold, fontFamily=monospace
  // Positioned at <text y={s-10}> → y = by + s - 10 * (s/100)
  const textY   = by + s - (10 * s / 100);
  const fontPx  = Math.max(7, 11 * (s / 100));
  ctx.fillStyle    = 'rgba(255,255,255,0.8)';
  ctx.font         = `bold ${fontPx}px monospace`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roll !== null ? `${Math.round(rollDeg)}°` : '--', cx, textY);

  ctx.restore();
}

// ─── MiniSparkline — matches MiniSparkline.tsx ───────────────────────────────
//
// Component: glass rounded-xl p-3, flex col gap-1.5, min-w-[7rem]=112px.
// Value: text-xl (20px) bold font-mono + unit text-xs.
// Canvas: width=100 height=36 (from <canvas width={100} height={36}>).
// Label: text-[0.65rem] white/50 uppercase.

function drawMiniSparkline(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, wW: number, wH: number,
  sparkData: Array<number | null>,
  color: string, label: string, unit: string,
  currentValue: number | null, precision: number
) {
  drawCard(ctx, bx, by, wW, wH, 12, color);

  const s      = wW / 120;  // scale relative to 120px base (7.5rem)
  const valPx  = 20 * s;
  const labPx  = 10 * s;
  const unitPx = 12 * s;
  const pad    = 12 * s;
  const displayVal = currentValue !== null ? currentValue.toFixed(precision) : '--';

  ctx.save();
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';

  // Value + unit row (top area)
  ctx.fillStyle   = '#ffffff';
  ctx.font        = `bold ${valPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.shadowColor = `${color}80`;
  ctx.shadowBlur  = 10 * s;
  ctx.fillText(displayVal, bx + pad, by + wH * 0.25);
  ctx.shadowBlur  = 0;

  const valW = ctx.measureText(displayVal).width;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font      = `600 ${unitPx}px "JetBrains Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + pad + valW + 4, by + wH * 0.26);

  // Sparkline canvas area (matches <canvas width=100 height=36 style={{width:'100%', height:36}}>)
  // The canvas element has width=100 height=36 but CSS width=100%, so it scales.
  const cX = bx + pad;
  const cY = by + wH * 0.40;
  const cW = wW - pad * 2;
  const cH = wH * 0.42;

  const valid = sparkData.filter((v): v is number => v !== null);
  if (valid.length > 1) {
    const minV  = Math.min(...valid);
    const maxV  = Math.max(...valid);
    const range = maxV - minV || 1;

    // Matches MiniSparkline.tsx: lineWidth=2, shadowBlur=6, same y formula
    ctx.strokeStyle = color;
    ctx.lineWidth   = 2 * s;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 6 * s;
    ctx.beginPath();

    let first = true;
    sparkData.forEach((v, i) => {
      if (v === null) return;
      const x = cX + (i / (sparkData.length - 1)) * cW;
      // Same formula as MiniSparkline.tsx: y = height - ((v-min)/range)*(height*0.8) - height*0.1
      const y = cY + cH - ((v - minV) / range) * (cH * 0.8) - cH * 0.1;
      if (first) { ctx.moveTo(x, y); first = false; }
      else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Label (text-[0.65rem] white/50 uppercase tracking-widest)
  ctx.fillStyle    = 'rgba(255,255,255,0.5)';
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
  metricsToDraw: MetricKey[]
) {
  if (chartData.length === 0) return;

  const tRange = Math.max(0.1, tEnd - tStart);
  drawCard(ctx, PX, PY, PW, PH, 12);

  ctx.save();

  // Grid (4 lines)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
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
  ctx.fillStyle    = 'rgba(255,255,255,0.7)';
  ctx.font         = '10px monospace';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${telemetryTime.toFixed(1)}s`, phX, PY - 2);

  ctx.restore();
}

// ─── TrackMapOverlay ─────────────────────────────────────────────────────────

function drawTrackMapOverlay(
  ctx: CanvasRenderingContext2D,
  trackPoints: TrackPoint[],
  telemetryTime: number,
  MX: number, MY: number, MS: number
) {
  if (trackPoints.length === 0) return;

  drawCard(ctx, MX, MY, MS, MS, 12);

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

  ctx.save();
  ctx.lineWidth   = 3.5;
  ctx.lineCap     = 'round';
  ctx.lineJoin    = 'round';

  for (let i = 0; i < trackPoints.length - 1; i++) {
    const c1 = gXY(trackPoints[i].x, trackPoints[i].y);
    const c2 = gXY(trackPoints[i+1].x, trackPoints[i+1].y);
    ctx.strokeStyle = speedColor(trackPoints[i].speed ?? 0);
    ctx.beginPath(); ctx.moveTo(c1.cx, c1.cy); ctx.lineTo(c2.cx, c2.cy); ctx.stroke();
  }

  let closestIdx = 0, minDiff = Infinity;
  for (let i = 0; i < trackPoints.length; i++) {
    const d = Math.abs(trackPoints[i].t - telemetryTime);
    if (d < minDiff) { minDiff = d; closestIdx = i; }
  }
  const curr = trackPoints[closestIdx];
  if (curr) {
    const cc = gXY(curr.x, curr.y);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(cc.cx, cc.cy, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle    = 'rgba(255,255,255,0.7)';
    ctx.font         = 'bold 9px sans-serif';
    ctx.textAlign    = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('LIVE MAP', MX + MS - 8, MY + 8);
  }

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
) {
  if (!frame) return;

  const PADDING = 16 * widgetScale;
  const ANCHOR_X: Record<string, number> = {
    left:   PADDING,
    center: canvasW / 2,
    right:  canvasW - PADDING,
  };
  const ANCHOR_Y: Record<string, number> = {
    top:    PADDING,
    mid:    canvasH / 2,
    bottom: canvasH - PADDING,
  };

  for (const w of widgets) {
    if (!w.visible) continue;
    const def = METRICS[w.metric];
    if (!def) continue;

    // ── Resolve widget base dimensions (matches HUDLayer.tsx renderWidget) ──
    // In docked mode, CSS pixel sizes from component SIZES tables are used.
    // We apply widgetScale so they fill the same proportion of the export frame.
    // In freeform/grid mode, w.width/w.height are in canvas-space coords
    // (stored by useWidgetInteraction via xPct * canvasWidth), so no extra scale.
    let wW: number;
    let wH: number;

    if (w.width && w.height) {
      // User has explicitly resized this widget.
      // freeform/grid: stored in canvas-coord pixels → use as-is.
      // docked: stored from a CSS-pixel drag (shouldn't happen, but apply scale).
      wW = layoutMode === 'docked' ? w.width * widgetScale : w.width;
      wH = layoutMode === 'docked' ? w.height * widgetScale : w.height;
    } else {
      // Default sizes: CSS pixel values from component SIZES tables.
      // Apply widgetScale for docked mode.
      const sc = layoutMode === 'docked' ? widgetScale : 1;
      if (w.type === 'track-map') {
        wW = (w.size === 'sm' ? 112 : w.size === 'lg' ? 240 : 160) * sc;
        wH = wW;
      } else if (w.type === 'plot') {
        wW = (w.size === 'sm' ? 600 : w.size === 'lg' ? 1400 : 900) * sc;
        wH = (w.size === 'sm' ? 100 : w.size === 'lg' ? 200  : 140) * sc;
      } else if (w.type === 'gauge') {
        // SIZES.outer from CircularGauge.tsx: sm=80, md=104, lg=136
        wW = (w.size === 'sm' ? 80 : w.size === 'lg' ? 136 : 104) * sc;
        wH = wW;
      } else if (w.type === 'readout') {
        wW = (w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100) * sc;
        wH = wW;
      } else if (w.type === 'friction-circle') {
        // SIZES from FrictionCircle.tsx: sm=80, md=120, lg=160
        wW = (w.size === 'sm' ? 80 : w.size === 'lg' ? 160 : 120) * sc;
        wH = wW;
      } else if (w.type === 'orientation') {
        // SIZES from OrientationIndicator.tsx: sm=72, md=100, lg=128
        wW = (w.size === 'sm' ? 72 : w.size === 'lg' ? 128 : 100) * sc;
        wH = wW;
      } else if (w.type === 'speed-bar') {
        wW = (w.size === 'lg' ? 240 : w.size === 'sm' ? 160 : 192) * sc;
        wH = (w.size === 'lg' ? 80  : w.size === 'sm' ? 52  : 64)  * sc;
      } else if (w.type === 'sparkline') {
        wW = (w.size === 'lg' ? 160 : w.size === 'sm' ? 100 : 120) * sc;
        wH = (w.size === 'lg' ? 100 : w.size === 'sm' ? 64  : 80)  * sc;
      } else {
        wW = (w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100) * sc;
        wH = wW;
      }
    }

    // ── Widget position ──────────────────────────────────────────────────────
    let bx = 0, by = 0;
    if (layoutMode === 'docked') {
      const [vPos, hPos] = w.anchor.split('-');
      const baseX = ANCHOR_X[hPos];
      const baseY = ANCHOR_Y[vPos];
      bx = hPos === 'right' ? baseX - wW : hPos === 'center' ? baseX - wW / 2 : baseX;
      by = vPos === 'bottom' ? baseY - wH : vPos === 'mid'    ? baseY - wH / 2 : baseY;
    } else {
      // freeform/grid: w.x/w.y = center of widget in canvas coords
      bx = (w.x ?? 0) - wW / 2;
      by = (w.y ?? 0) - wH / 2;
    }

    const value       = frame[w.metric as keyof TelemetryFrame] as number | null;
    const autoMax     = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : (w.maxValue ?? def.defaultMax);
    const precision   = w.precision ?? 1;

    if (w.type === 'plot') {
      const tStart        = Math.max(0, -syncOffset);
      const tEnd          = Math.min(duration, videoDuration - syncOffset);
      const metricsToDraw = (w.plotMetrics as MetricKey[]) || ['speed', 'gForce', 'altitude'];
      drawPlotOverlay(ctx, chartData, telemetryTime, frame, duration, bx, by, wW, wH, tStart, tEnd, metricsToDraw);
    } else if (w.type === 'track-map') {
      drawTrackMapOverlay(ctx, trackPoints, telemetryTime, bx, by, wW);
    } else if (w.type === 'gauge') {
      drawCircularGauge(ctx, bx, by, wW, wH, value, def.label, def.unit, resolvedMax, w.color, precision);
    } else if (w.type === 'readout') {
      drawNumericReadout(ctx, bx, by, wW, wH, value, def.label, def.unit, w.color, precision);
    } else if (w.type === 'speed-bar') {
      drawSpeedBar(ctx, bx, by, wW, wH, value, def.label, def.unit, w.color, resolvedMax, precision);
    } else if (w.type === 'friction-circle') {
      drawFrictionCircle(ctx, bx, by, wW, frame.lateralG ?? null, frame.longitudinalG ?? null, resolvedMax || 2.0);
    } else if (w.type === 'orientation') {
      drawOrientationIndicator(ctx, bx, by, wW, frame.roll ?? null, frame.pitch ?? null);
    } else if (w.type === 'sparkline') {
      const idx          = Math.floor(frame.t * TIMELINE_HZ);
      const windowFrames = SPARKLINE_WINDOW_S * TIMELINE_HZ;
      const start        = Math.max(0, idx - windowFrames);
      const sparkData    = timeline
        .slice(start, idx + 1)
        .map(f => (f[w.metric as keyof TelemetryFrame] as number | null) ?? null);
      drawMiniSparkline(ctx, bx, by, wW, wH, sparkData, w.color, def.label, def.unit, value, precision);
    }
  }
}
