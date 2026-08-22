import { motion } from 'motion/react';

interface Props {
  value: number | null;
  label: string;
  unit: string;
  max: number;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  valueAnimation?: 'smooth' | 'bouncy';
  precision?: number;
  fontColor?: string;
  bgColor?: string;
  opacity?: number;
}

function getTrackColor(fontColorHex: string | undefined): string {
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

const SIZES = {
  sm: { r: 34, sw: 5, outer: 80, fontSize: '1.1rem', labelSize: '0.6rem' },
  md: { r: 44, sw: 6, outer: 104, fontSize: '1.4rem', labelSize: '0.65rem' },
  lg: { r: 58, sw: 8, outer: 136, fontSize: '1.8rem', labelSize: '0.75rem' },
};

const ARC_START = 135; // degrees (bottom-left)
const ARC_SWEEP = 270; // total sweep

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToXY(cx, cy, r, startDeg);
  const end = polarToXY(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export function CircularGauge({ value, label, unit, max, color, size = 'md', valueAnimation = 'smooth', precision = 1, fontColor, bgColor, opacity }: Props) {
  const { r, sw, outer, fontSize, labelSize } = SIZES[size];
  const cx = outer / 2, cy = outer / 2;

  const fraction = value !== null ? Math.min(1, Math.max(0, value / max)) : 0;
  const valueDeg = ARC_START + fraction * ARC_SWEEP;

  const trackPath = describeArc(cx, cy, r, ARC_START, ARC_START + ARC_SWEEP);
  const fillPath = fraction > 0 ? describeArc(cx, cy, r, ARC_START, valueDeg) : '';

  const displayVal = value !== null ? value.toFixed(precision) : '--';
  const isBouncy = valueAnimation === 'bouncy';

  const isTransparent = opacity === 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className={`${isTransparent ? '' : 'glass'} rounded-2xl flex flex-col items-center justify-center select-none overflow-hidden`}
      style={{ 
        width: outer, 
        height: outer, 
        background: isTransparent ? 'transparent' : hexToRgba(bgColor, opacity),
        border: isTransparent ? 'none' : undefined,
        backdropFilter: isTransparent ? 'none' : undefined,
        WebkitBackdropFilter: isTransparent ? 'none' : undefined,
        boxShadow: isTransparent ? 'none' : undefined
      }}
    >
      <svg width={outer} height={outer} style={{ position: 'absolute' }}>
        {/* Track */}
        <path d={trackPath} fill="none" stroke={getTrackColor(fontColor)} strokeWidth={sw} strokeLinecap="round" />
        {/* Fill */}
        {fillPath && (
          <path
            d={fillPath}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          />
        )}
      </svg>
      <div className="relative flex flex-col items-center gap-0.5 unskew max-w-full min-w-0 px-1">
        {isBouncy ? (
          <motion.span 
            key={displayVal}
            initial={{ opacity: 0.5, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="font-bold font-mono leading-none text-white drop-shadow-md max-w-full truncate"
            style={{ fontSize, color: fontColor, textShadow: fontColor ? undefined : `0 0 10px ${color}80` }}
          >
            {displayVal}
          </motion.span>
        ) : (
          <span 
            className="font-bold font-mono leading-none text-white drop-shadow-md max-w-full truncate"
            style={{ fontSize, color: fontColor, textShadow: fontColor ? undefined : `0 0 10px ${color}80` }}
          >
            {displayVal}
          </span>
        )}
        <span className="text-white/80 font-mono max-w-full truncate" style={{ fontSize: labelSize, color: fontColor ? `${fontColor}cc` : undefined }}>
          {unit}
        </span>
        <span className="text-white/40 uppercase tracking-wider font-semibold max-w-full truncate" style={{ fontSize: labelSize, color: fontColor ? `${fontColor}66` : undefined }}>
          {label}
        </span>
      </div>
    </motion.div>
  );
}
