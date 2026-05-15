import { cn } from '@/lib/utils';

interface Props {
  value: number | null;
  label: string;
  unit: string;
  max: number;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { r: 34, sw: 5, outer: 80, fontSize: '1rem', labelSize: '0.55rem' },
  md: { r: 44, sw: 6, outer: 104, fontSize: '1.3rem', labelSize: '0.6rem' },
  lg: { r: 58, sw: 8, outer: 136, fontSize: '1.7rem', labelSize: '0.7rem' },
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

export function CircularGauge({ value, label, unit, max, color, size = 'md' }: Props) {
  const { r, sw, outer, fontSize, labelSize } = SIZES[size];
  const cx = outer / 2, cy = outer / 2;

  const fraction = value !== null ? Math.min(1, Math.max(0, value / max)) : 0;
  const valueDeg = ARC_START + fraction * ARC_SWEEP;

  const trackPath = describeArc(cx, cy, r, ARC_START, ARC_START + ARC_SWEEP);
  const fillPath = fraction > 0 ? describeArc(cx, cy, r, ARC_START, valueDeg) : '';

  const displayVal = value !== null ? (value >= 10 ? Math.round(value) : value.toFixed(1)) : '--';

  return (
    <div
      className="glass rounded-xl flex flex-col items-center justify-center select-none"
      style={{ width: outer, height: outer }}
    >
      <svg width={outer} height={outer} style={{ position: 'absolute' }}>
        {/* Track */}
        <path d={trackPath} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={sw} strokeLinecap="round" />
        {/* Fill */}
        {fillPath && (
          <path
            d={fillPath}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${color}80)` }}
          />
        )}
      </svg>
      <div className="relative flex flex-col items-center gap-0.5">
        <span className="font-bold font-mono leading-none text-white" style={{ fontSize }}>
          {displayVal}
        </span>
        <span className="text-white/60 font-mono" style={{ fontSize: labelSize }}>
          {unit}
        </span>
        <span className="text-white/40 uppercase tracking-wider" style={{ fontSize: labelSize }}>
          {label}
        </span>
      </div>
    </div>
  );
}
