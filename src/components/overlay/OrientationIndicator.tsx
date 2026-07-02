import { motion } from 'framer-motion';

interface Props {
  roll: number | null;
  pitch: number | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 72, md: 100, lg: 128 };

export function OrientationIndicator({ roll, pitch, size = 'md' }: Props) {
  const s = SIZES[size];
  const cx = s / 2, cy = s / 2, r = s / 2 - 6;

  const rollDeg = roll ?? 0;
  const pitchOffset = ((pitch ?? 0) / 90) * (r * 0.7);
  const rollRad = rollDeg * (Math.PI / 180);

  // Horizon line endpoints (rotated by roll)
  const len = r * 0.85;
  const hx1 = cx - Math.cos(rollRad) * len;
  const hy1 = cy - Math.sin(rollRad) * len + pitchOffset;
  const hx2 = cx + Math.cos(rollRad) * len;
  const hy2 = cy + Math.sin(rollRad) * len + pitchOffset;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-2xl flex items-center justify-center select-none shadow-lg border border-white/10"
      style={{ width: s, height: s, boxShadow: `0 4px 16px rgba(255,255,255,0.05)` }}
    >
      <svg width={s} height={s}>
        <defs>
          <clipPath id="circle-clip">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>

        {/* Background circle */}
        <circle cx={cx} cy={cy} r={r} fill="rgba(0,0,0,0.6)" />

        {/* Horizon line */}
        <motion.line
          animate={{ x1: hx1, y1: hy1, x2: hx2, y2: hy2 }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          stroke="rgba(255,255,255,0.9)" 
          strokeWidth={2}
          style={{ filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.6))' }}
        />

        {/* Center crosshair */}
        <line x1={cx - 12} y1={cy} x2={cx - 4} y2={cy} stroke="#f97316" strokeWidth={2.5} style={{ filter: 'drop-shadow(0 0 4px #f97316)' }} />
        <line x1={cx + 4} y1={cy} x2={cx + 12} y2={cy} stroke="#f97316" strokeWidth={2.5} style={{ filter: 'drop-shadow(0 0 4px #f97316)' }} />
        <circle cx={cx} cy={cy} r={3} fill="#f97316" style={{ filter: 'drop-shadow(0 0 4px #f97316)' }} />

        {/* Border circle */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={2} />

        {/* Roll value */}
        <text x={cx} y={s - 10} textAnchor="middle" fill="rgba(255,255,255,0.8)" fontSize="11" fontWeight="bold" fontFamily="monospace">
          {roll !== null ? `${Math.round(rollDeg)}°` : '--'}
        </text>
      </svg>
    </motion.div>
  );
}
