interface Props {
  roll: number | null;
  pitch: number | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 64, md: 88, lg: 112 };

export function OrientationIndicator({ roll, pitch, size = 'md' }: Props) {
  const s = SIZES[size];
  const cx = s / 2, cy = s / 2, r = s / 2 - 4;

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
    <div
      className="glass rounded-xl flex items-center justify-center select-none"
      style={{ width: s, height: s }}
    >
      <svg width={s} height={s}>
        {/* Sky half (above horizon) */}
        <defs>
          <clipPath id="circle-clip">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>

        {/* Background circle */}
        <circle cx={cx} cy={cy} r={r} fill="rgba(0,0,0,0.4)" />

        {/* Horizon line */}
        <line
          x1={hx1} y1={hy1} x2={hx2} y2={hy2}
          stroke="rgba(255,255,255,0.7)" strokeWidth={1.5}
        />

        {/* Center crosshair */}
        <line x1={cx - 8} y1={cy} x2={cx - 3} y2={cy} stroke="#f97316" strokeWidth={2} />
        <line x1={cx + 3} y1={cy} x2={cx + 8} y2={cy} stroke="#f97316" strokeWidth={2} />
        <circle cx={cx} cy={cy} r={2} fill="#f97316" />

        {/* Border circle */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={1} />

        {/* Roll value */}
        <text x={cx} y={s - 6} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="8">
          {roll !== null ? `${Math.round(rollDeg)}°` : '--'}
        </text>
      </svg>
    </div>
  );
}
