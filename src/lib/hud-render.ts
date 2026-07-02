import { METRICS, TIMELINE_HZ, SPARKLINE_WINDOW_S } from '@/lib/constants';
import { getAutoMax } from '@/lib/utils';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint } from '@/lib/types';
import { useHUDStore } from '@/stores/useHUDStore';

// ─── Shared helpers (mirrors CircularGauge.tsx arc math exactly) ─────────────

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

// Draw the SVG-style arc on a canvas context.
// matches describeArc() in CircularGauge.tsx
function canvasArc(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  startDeg: number, endDeg: number
) {
  const start = polarToXY(cx, cy, r, startDeg);
  const end   = polarToXY(cx, cy, r, endDeg);
  const sweep = endDeg - startDeg;
  const large = sweep > 180 ? 1 : 0;
  // Construct path manually as bezier isn't needed — canvas arc in degrees works if
  // we convert. Use the same start angle → end angle sweep direction.
  const startRad = (startDeg - 90) * (Math.PI / 180);
  const endRad   = (endDeg   - 90) * (Math.PI / 180);
  ctx.beginPath();
  ctx.arc(cx, cy, r, startRad, endRad, false);
}

// Glass card background — matches `.glass` class and `rgba(10,10,15,0.8)` fills
function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, radius = 16
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle   = 'rgba(10, 10, 20, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth   = 1;
  ctx.stroke();
  ctx.restore();
}

// ─── CircularGauge — mirrors CircularGauge.tsx SIZES table ───────────────────

const GAUGE_SIZES: Record<string, { r: number; sw: number; outer: number; numPx: number; labelPx: number }> = {
  sm: { r: 34, sw: 5, outer: 80,  numPx: 14, labelPx: 10 },
  md: { r: 44, sw: 6, outer: 104, numPx: 18, labelPx: 11 },
  lg: { r: 58, sw: 8, outer: 136, numPx: 24, labelPx: 12 },
};

function drawCircularGauge(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wWidth: number, wHeight: number,
  value: number | null,
  label: string, unit: string,
  max: number, color: string, precision: number
) {
  const size = wWidth < 90 ? 'sm' : wWidth < 120 ? 'md' : 'lg';
  const { r, sw, outer, numPx, labelPx } = GAUGE_SIZES[size];
  // centre the gauge in the allocated rect
  const cx = bx + wWidth  / 2;
  const cy = by + wHeight / 2;

  drawCard(ctx, bx, by, wWidth, wHeight, 16);

  const ARC_START = 135;
  const ARC_SWEEP = 270;

  // Track arc
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth   = sw;
  ctx.lineCap     = 'round';
  canvasArc(ctx, cx, cy, r, ARC_START, ARC_START + ARC_SWEEP);
  ctx.stroke();

  // Fill arc
  if (value !== null && value > 0) {
    const fraction  = Math.min(1, Math.max(0, value / max));
    const fillEnd   = ARC_START + fraction * ARC_SWEEP;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 8;
    canvasArc(ctx, cx, cy, r, ARC_START, fillEnd);
    ctx.stroke();
    ctx.shadowBlur  = 0;
  }
  ctx.restore();

  // Value text
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle  = '#ffffff';
  ctx.font       = `bold ${numPx}px "Geist Mono", "Courier New", monospace`;
  ctx.shadowColor = color;
  ctx.shadowBlur  = 10;
  ctx.fillText(displayVal, cx, cy - wHeight * 0.06);
  ctx.shadowBlur  = 0;

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font      = `${labelPx}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(unit, cx, cy + wHeight * 0.14);

  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font      = `bold ${labelPx - 1}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, cy + wHeight * 0.28);
  ctx.restore();
}

// ─── NumericReadout ───────────────────────────────────────────────────────────

const READOUT_SIZES: Record<string, { outer: number; numPx: number; unitPx: number; labelPx: number }> = {
  sm: { outer: 80,  numPx: 18, unitPx: 10, labelPx: 9  },
  md: { outer: 100, numPx: 22, unitPx: 11, labelPx: 9  },
  lg: { outer: 120, numPx: 28, unitPx: 12, labelPx: 10 },
};

function drawNumericReadout(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wWidth: number, wHeight: number,
  value: number | null,
  label: string, unit: string,
  color: string, precision: number
) {
  drawCard(ctx, bx, by, wWidth, wHeight, 12);

  const size = wWidth < 90 ? 'sm' : wWidth < 110 ? 'md' : 'lg';
  const { numPx, unitPx, labelPx } = READOUT_SIZES[size];
  const cx = bx + wWidth / 2;
  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle  = color;
  ctx.font       = `bold ${numPx}px "Geist Mono", "Courier New", monospace`;
  ctx.shadowColor = color;
  ctx.shadowBlur  = 8;
  ctx.fillText(displayVal, cx, by + wHeight * 0.35);
  ctx.shadowBlur  = 0;

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font      = `bold ${unitPx}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(unit.toUpperCase(), cx, by + wHeight * 0.62);

  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font      = `${labelPx}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(label.toUpperCase(), cx, by + wHeight * 0.80);
  ctx.restore();
}

// ─── SpeedBar ────────────────────────────────────────────────────────────────

function drawSpeedBar(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wWidth: number, wHeight: number,
  value: number | null,
  label: string, unit: string,
  color: string, max: number, precision: number
) {
  drawCard(ctx, bx, by, wWidth, wHeight, 12);

  const displayVal = value !== null ? value.toFixed(precision) : '--';

  ctx.save();

  // Label (top-left)
  ctx.fillStyle    = 'rgba(255,255,255,0.5)';
  ctx.font         = `bold ${wHeight * 0.22}px "Geist Mono", "Courier New", monospace`;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), bx + 12, by + wHeight * 0.30);

  // Value (top-right)
  ctx.textAlign  = 'right';
  ctx.fillStyle  = '#ffffff';
  ctx.font       = `bold ${wHeight * 0.34}px "Geist Mono", "Courier New", monospace`;
  ctx.shadowColor = color;
  ctx.shadowBlur  = 8;
  ctx.fillText(displayVal, bx + wWidth - 42, by + wHeight * 0.30);
  ctx.shadowBlur  = 0;

  // Unit
  ctx.fillStyle  = 'rgba(255,255,255,0.6)';
  ctx.font       = `${wHeight * 0.20}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + wWidth - 12, by + wHeight * 0.30);

  // Progress bar track
  const barX = bx + 12;
  const barY = by + wHeight * 0.62;
  const barW = wWidth - 24;
  const barH = wHeight * 0.18;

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
    ctx.shadowBlur  = 10;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * fraction, barH, barH / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

// ─── FrictionCircle ──────────────────────────────────────────────────────────

function drawFrictionCircle(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wSize: number,
  latG: number | null, lonG: number | null,
  maxG: number, color: string
) {
  drawCard(ctx, bx, by, wSize, wSize, 24);

  const cx = bx + wSize / 2;
  const cy = by + wSize / 2;
  const r  = wSize / 2 - 10;

  ctx.save();

  // Background circle
  ctx.fillStyle   = 'rgba(0,0,0,0.4)';
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner ring (dashed)
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crosshairs
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.stroke();

  // Labels
  ctx.fillStyle    = 'rgba(255,255,255,0.4)';
  ctx.font         = '8px sans-serif';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ACC', cx, cy - r - 2);
  ctx.textBaseline = 'top';
  ctx.fillText('BRK', cx, cy + r + 2);

  // G-dot
  if (latG !== null && lonG !== null) {
    const clampLat = Math.max(-maxG, Math.min(maxG, latG));
    const clampLon = Math.max(-maxG, Math.min(maxG, lonG));
    const dotX = cx + (clampLat / maxG) * r;
    const dotY = cy - (clampLon / maxG) * r;

    ctx.fillStyle   = color;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 10;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur  = 0;
  }

  ctx.restore();
}

// ─── OrientationIndicator ────────────────────────────────────────────────────

function drawOrientationIndicator(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wSize: number,
  roll: number | null, pitch: number | null
) {
  drawCard(ctx, bx, by, wSize, wSize, 20);

  const cx = bx + wSize / 2;
  const cy = by + wSize / 2;
  const r  = wSize / 2 - 6;

  ctx.save();

  // Clip to circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Background
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Horizon line (roll + pitch)
  const rollDeg    = roll  ?? 0;
  const pitchOff   = ((pitch ?? 0) / 90) * (r * 0.7);
  const rollRad    = rollDeg * (Math.PI / 180);
  const len        = r * 0.85;
  const hx1 = cx - Math.cos(rollRad) * len;
  const hy1 = cy - Math.sin(rollRad) * len + pitchOff;
  const hx2 = cx + Math.cos(rollRad) * len;
  const hy2 = cy + Math.sin(rollRad) * len + pitchOff;

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth   = 2;
  ctx.shadowColor = 'rgba(255,255,255,0.6)';
  ctx.shadowBlur  = 4;
  ctx.beginPath();
  ctx.moveTo(hx1, hy1); ctx.lineTo(hx2, hy2);
  ctx.stroke();
  ctx.shadowBlur  = 0;

  // Fuselage mark (orange)
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth   = 2.5;
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur  = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy); ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4,  cy); ctx.lineTo(cx + 12, cy);
  ctx.stroke();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur  = 0;

  ctx.restore();

  // Outer ring + roll label
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth   = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle    = 'rgba(255,255,255,0.8)';
  ctx.font         = `bold ${Math.max(9, wSize * 0.10)}px monospace`;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roll !== null ? `${Math.round(rollDeg)}°` : '--', cx, by + wSize - 12);
  ctx.restore();
}

// ─── MiniSparkline ───────────────────────────────────────────────────────────

function drawMiniSparkline(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number,
  wWidth: number, wHeight: number,
  sparkData: Array<number | null>,
  color: string, label: string, unit: string,
  currentValue: number | null, precision: number
) {
  drawCard(ctx, bx, by, wWidth, wHeight, 12);

  const displayVal = currentValue !== null ? currentValue.toFixed(precision) : '--';
  const numPx      = wHeight * 0.24;
  const labelPx    = wHeight * 0.12;

  ctx.save();

  // Value
  ctx.fillStyle    = '#ffffff';
  ctx.font         = `bold ${numPx}px "Geist Mono", "Courier New", monospace`;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'top';
  ctx.shadowColor  = color;
  ctx.shadowBlur   = 6;
  ctx.fillText(displayVal, bx + 10, by + wHeight * 0.08);
  ctx.shadowBlur   = 0;

  // Unit
  const valW = ctx.measureText(displayVal).width;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font      = `${wHeight * 0.15}px "Geist Mono", "Courier New", monospace`;
  ctx.fillText(unit, bx + 12 + valW, by + wHeight * 0.10);

  // Label (bottom-left)
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font      = `bold ${labelPx}px "Geist Mono", "Courier New", monospace`;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label.toUpperCase(), bx + 10, by + wHeight - 8);

  // Sparkline
  const cX = bx + 10;
  const cY = by + wHeight * 0.40;
  const cW = wWidth - 20;
  const cH = wHeight * 0.44;

  const valid = sparkData.filter((v): v is number => v !== null);
  if (valid.length > 1) {
    const minV  = Math.min(...valid);
    const maxV  = Math.max(...valid);
    const range = maxV - minV || 1;

    ctx.strokeStyle = color;
    ctx.lineWidth   = 1.8;
    ctx.shadowColor = color;
    ctx.shadowBlur  = 4;
    ctx.beginPath();

    let first = true;
    sparkData.forEach((v, i) => {
      if (v === null) return;
      const x = cX + (i / (sparkData.length - 1)) * cW;
      const y = cY + cH - ((v - minV) / range) * (cH * 0.8) - cH * 0.1;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

// ─── PlotOverlay ─────────────────────────────────────────────────────────────

function drawPlotOverlay(
  ctx: CanvasRenderingContext2D,
  chartData: ChartPoint[],
  telemetryTime: number,
  frame: TelemetryFrame | null,
  duration: number,
  PLOT_X: number, PLOT_Y: number, PLOT_W: number, PLOT_H: number,
  tStart: number, tEnd: number,
  metricsToDraw: MetricKey[]
) {
  if (chartData.length === 0) return;

  const tRange = Math.max(0.1, tEnd - tStart);

  drawCard(ctx, PLOT_X, PLOT_Y, PLOT_W, PLOT_H, 12);

  ctx.save();

  // Grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth   = 1;
  for (let i = 1; i < 4; i++) {
    const gy = PLOT_Y + (PLOT_H / 4) * i;
    ctx.beginPath();
    ctx.moveTo(PLOT_X, gy); ctx.lineTo(PLOT_X + PLOT_W, gy);
    ctx.stroke();
  }

  // Legend
  let legendX = PLOT_X + 10;
  metricsToDraw.forEach(metric => {
    const mDef = METRICS[metric];
    if (!mDef) return;
    ctx.fillStyle = mDef.defaultColor;
    ctx.font      = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.beginPath();
    ctx.arc(legendX + 4, PLOT_Y + 13, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(mDef.label, legendX + 12, PLOT_Y + 13);
    legendX += ctx.measureText(mDef.label).width + 24;
  });

  // Lines per metric
  metricsToDraw.forEach(metric => {
    let minVal = Infinity, maxVal = -Infinity;
    for (const pt of chartData) {
      if (pt.t < tStart || pt.t > tEnd) continue;
      const v = pt[metric as keyof ChartPoint] as number | null;
      if (v !== null && !isNaN(v)) { if (v < minVal) minVal = v; if (v > maxVal) maxVal = v; }
    }
    if (minVal === Infinity) return;

    const range    = maxVal - minVal;
    const padding  = range === 0 ? 1 : range * 0.1;
    const scaleMin = minVal - padding;
    const scaleMax = maxVal + padding;
    const scaleRange = scaleMax - scaleMin;

    ctx.strokeStyle = METRICS[metric]?.defaultColor ?? '#fff';
    ctx.lineWidth   = 2;
    ctx.beginPath();

    let first = true;
    for (const pt of chartData) {
      if (pt.t < tStart || pt.t > tEnd) continue;
      const val = pt[metric as keyof ChartPoint] as number | null;
      if (val === null || isNaN(val)) continue;
      const x = PLOT_X + ((pt.t - tStart) / tRange) * PLOT_W;
      const y = PLOT_Y + PLOT_H - ((val - scaleMin) / (scaleRange || 1)) * PLOT_H;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Playhead dot
    if (frame && telemetryTime >= tStart && telemetryTime <= tEnd) {
      const cVal = frame[metric as keyof TelemetryFrame] as number | null;
      if (cVal !== null && !isNaN(cVal)) {
        const hx = PLOT_X + ((telemetryTime - tStart) / tRange) * PLOT_W;
        const hy = PLOT_Y + PLOT_H - ((cVal - scaleMin) / (scaleRange || 1)) * PLOT_H;
        ctx.shadowColor = METRICS[metric]?.defaultColor ?? '#fff';
        ctx.shadowBlur  = 8;
        ctx.fillStyle   = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur  = 0;
      }
    }
  });

  // Time stamp
  const phX = PLOT_X + ((Math.min(tEnd, Math.max(tStart, telemetryTime)) - tStart) / tRange) * PLOT_W;
  ctx.fillStyle    = 'rgba(255,255,255,0.7)';
  ctx.font         = '10px monospace';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${telemetryTime.toFixed(1)}s`, phX, PLOT_Y - 2);

  ctx.restore();
}

// ─── TrackMapOverlay ─────────────────────────────────────────────────────────

function drawTrackMapOverlay(
  ctx: CanvasRenderingContext2D,
  trackPoints: TrackPoint[],
  telemetryTime: number,
  MAP_X: number, MAP_Y: number, MAP_SIZE: number
) {
  if (trackPoints.length === 0) return;

  drawCard(ctx, MAP_X, MAP_Y, MAP_SIZE, MAP_SIZE, 12);

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let maxSpeed = 0;

  for (const p of trackPoints) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    if (p.speed && p.speed > maxSpeed) maxSpeed = p.speed;
  }

  const rangeX   = maxX - minX;
  const rangeY   = maxY - minY;
  const maxRange = Math.max(rangeX, rangeY) || 1;

  const pad        = 12;
  const usable     = MAP_SIZE - pad * 2;
  const scale      = usable / maxRange;
  const offsetX    = MAP_X + pad + (usable - rangeX * scale) / 2;
  const offsetY    = MAP_Y + pad + (usable - rangeY * scale) / 2;

  const getXY = (x: number, y: number) => ({
    cx: offsetX + (x - minX) * scale,
    cy: offsetY + usable - (y - minY) * scale,
  });

  const speedColor = (speed: number) => {
    const ratio = Math.min(1, Math.max(0, speed / (maxSpeed || 80)));
    if (ratio < 0.5) {
      const t = ratio * 2;
      return `rgb(${Math.round(30 + (74 - 30) * t)},${Math.round(58 + (222 - 58) * t)},${Math.round(95 + (128 - 95) * t)})`;
    } else {
      const t = (ratio - 0.5) * 2;
      return `rgb(${Math.round(74 + (249 - 74) * t)},${Math.round(222 + (115 - 222) * t)},${Math.round(128 + (22 - 128) * t)})`;
    }
  };

  ctx.save();
  ctx.lineWidth   = 3.5;
  ctx.lineCap     = 'round';
  ctx.lineJoin    = 'round';

  for (let i = 0; i < trackPoints.length - 1; i++) {
    const c1 = getXY(trackPoints[i].x, trackPoints[i].y);
    const c2 = getXY(trackPoints[i + 1].x, trackPoints[i + 1].y);
    ctx.strokeStyle = speedColor(trackPoints[i].speed ?? 0);
    ctx.beginPath();
    ctx.moveTo(c1.cx, c1.cy);
    ctx.lineTo(c2.cx, c2.cy);
    ctx.stroke();
  }

  // Current position dot
  let closestIdx = 0, minDiff = Infinity;
  for (let i = 0; i < trackPoints.length; i++) {
    const diff = Math.abs(trackPoints[i].t - telemetryTime);
    if (diff < minDiff) { minDiff = diff; closestIdx = i; }
  }

  const curr = trackPoints[closestIdx];
  if (curr) {
    const cc = getXY(curr.x, curr.y);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cc.cx, cc.cy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle    = 'rgba(255,255,255,0.7)';
    ctx.font         = 'bold 9px sans-serif';
    ctx.textAlign    = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('LIVE MAP', MAP_X + MAP_SIZE - 8, MAP_Y + 8);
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

    // Resolve widget dimensions — matches HUDLayer.tsx renderWidget logic
    let wWidth  = w.width;
    let wHeight = w.height;
    if (!wWidth || !wHeight) {
      if (w.type === 'track-map') {
        wWidth  = w.size === 'sm' ? 112 : w.size === 'lg' ? 240 : 160;
        wHeight = wWidth;
      } else if (w.type === 'plot') {
        wWidth  = w.size === 'sm' ? 600 : w.size === 'lg' ? 1400 : 900;
        wHeight = w.size === 'sm' ? 100 : w.size === 'lg' ? 200  : 140;
      } else if (w.type === 'gauge') {
        wWidth  = w.size === 'sm' ? 80 : w.size === 'lg' ? 136 : 104;
        wHeight = wWidth;
      } else if (w.type === 'readout') {
        wWidth  = w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100;
        wHeight = wWidth;
      } else if (w.type === 'friction-circle') {
        wWidth  = w.size === 'sm' ? 80 : w.size === 'lg' ? 160 : 120;
        wHeight = wWidth;
      } else if (w.type === 'orientation') {
        wWidth  = w.size === 'sm' ? 72 : w.size === 'lg' ? 128 : 100;
        wHeight = wWidth;
      } else if (w.type === 'speed-bar') {
        wWidth  = w.size === 'lg' ? 240 : w.size === 'sm' ? 160 : 192;
        wHeight = w.size === 'lg' ? 80  : w.size === 'sm' ? 52  : 64;
      } else if (w.type === 'sparkline') {
        wWidth  = w.size === 'lg' ? 160 : w.size === 'sm' ? 100 : 120;
        wHeight = w.size === 'lg' ? 100 : w.size === 'sm' ? 64  : 80;
      } else {
        wWidth  = w.size === 'lg' ? 120 : w.size === 'sm' ? 80 : 100;
        wHeight = wWidth;
      }
    }

    // Position — mirrors HUDLayer docked/freeform logic
    let bx = 0, by = 0;
    if (layoutMode === 'docked') {
      const [vPos, hPos] = w.anchor.split('-');
      const baseX = ANCHOR_X[hPos];
      const baseY = ANCHOR_Y[vPos];
      bx = hPos === 'right' ? baseX - wWidth : hPos === 'center' ? baseX - wWidth / 2 : baseX;
      by = vPos === 'bottom' ? baseY - wHeight : vPos === 'mid' ? baseY - wHeight / 2 : baseY;
    } else {
      // freeform/grid: w.x/w.y are the centre of the widget (same as HUDLayer translate(-50%,-50%))
      bx = (w.x ?? 0) - wWidth  / 2;
      by = (w.y ?? 0) - wHeight / 2;
    }

    const value      = frame[w.metric as keyof TelemetryFrame] as number | null;
    const autoMax    = w.autoMax ?? true;
    const resolvedMax = autoMax ? getAutoMax(w.metric, def.defaultMax) : w.maxValue;
    const precision  = w.precision ?? 1;

    if (w.type === 'plot') {
      const tStart = Math.max(0, -syncOffset);
      const tEnd   = Math.min(duration, videoDuration - syncOffset);
      const metricsToDraw = w.plotMetrics || ['speed', 'gForce', 'altitude'];
      drawPlotOverlay(ctx, chartData, telemetryTime, frame, duration, bx, by, wWidth, wHeight, tStart, tEnd, metricsToDraw);
    } else if (w.type === 'track-map') {
      drawTrackMapOverlay(ctx, trackPoints, telemetryTime, bx, by, wWidth);
    } else if (w.type === 'gauge') {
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
      const idx          = Math.floor(frame.t * TIMELINE_HZ);
      const windowFrames = SPARKLINE_WINDOW_S * TIMELINE_HZ;
      const start        = Math.max(0, idx - windowFrames);
      const sparkData    = timeline
        .slice(start, idx + 1)
        .map((f) => (f[w.metric as keyof TelemetryFrame] as number | null) ?? null);
      drawMiniSparkline(ctx, bx, by, wWidth, wHeight, sparkData, w.color, def.label, def.unit, value, precision);
    }
  }
}
