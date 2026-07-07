import { motion } from 'motion/react';

interface Props {
  heading: number | null;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  precision?: number;
}

const SIZES = { sm: 80, md: 120, lg: 160 };

export function CompassRose({ heading, size = 'md', color = '#60a5fa', precision = 0 }: Props) {
  const s = SIZES[size];
  const cx = s / 2, cy = s / 2, r = s / 2 - 8;

  const currentHeading = heading ?? 0;
  
  // Calculate cardinal direction
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirIndex = Math.round(currentHeading / 45) % 8;
  const directionStr = heading !== null ? directions[dirIndex] : '--';

  // Tick marks: every 30 degrees (12 marks total)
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

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-full flex items-center justify-center select-none shadow-lg border border-white/10"
      style={{ width: s, height: s, boxShadow: `0 4px 16px rgba(255,255,255,0.05)` }}
    >
      <svg width={s} height={s} className="relative">
        <defs>
          <clipPath id="compass-clip">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>

        {/* Background circle */}
        <circle cx={cx} cy={cy} r={r} fill="rgba(0,0,0,0.6)" />

        {/* Rotating Compass Ring */}
        <motion.g
          animate={{ transform: `rotate(${-currentHeading}deg)` }}
          transition={{ type: 'tween', duration: 0.1, ease: 'linear' }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        >
          {/* Compass grid ring */}
          <circle cx={cx} cy={cy} r={r - 4} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={1} />

          {/* Tick Marks and Labels */}
          {ticks.map(({ angle, isCardinal, label }) => {
            const rad = (angle - 90) * (Math.PI / 180);
            const x1 = cx + (r - 10) * Math.cos(rad);
            const y1 = cy + (r - 10) * Math.sin(rad);
            const x2 = cx + (r - 4) * Math.cos(rad);
            const y2 = cy + (r - 4) * Math.sin(rad);
            
            // Text label position slightly inner
            const tx = cx + (r - 18) * Math.cos(rad);
            const ty = cy + (r - 18) * Math.sin(rad);

            return (
              <g key={angle}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isCardinal ? color : 'rgba(255,255,255,0.4)'}
                  strokeWidth={isCardinal ? 1.5 : 1}
                />
                {label && (
                  <text
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={label === 'N' ? '#f87171' : '#ffffff'}
                    fontSize={size === 'sm' ? 8 : 10}
                    fontWeight="bold"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </motion.g>

        {/* Static Header Needle (Fixed at top) */}
        <path
          d={`M ${cx} ${cy - r + 3} L ${cx - 4} ${cy - r + 11} L ${cx + 4} ${cy - r + 11} Z`}
          fill="#f87171"
          style={{ filter: 'drop-shadow(0 0 3px #f87171)' }}
        />

        {/* Outer bezel */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={1.5} />

        {/* Center Readout */}
        <g>
          <text
            x={cx}
            y={cy - 2}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#ffffff"
            fontSize={size === 'sm' ? 10 : 13}
            fontWeight="extrabold"
          >
            {heading !== null ? `${currentHeading.toFixed(precision)}°` : '--'}
          </text>
          <text
            x={cx}
            y={cy + (size === 'sm' ? 8 : 10)}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={color}
            fontSize={size === 'sm' ? 8 : 9}
            fontWeight="bold"
            style={{ filter: `drop-shadow(0 0 3px ${color}40)` }}
          >
            {directionStr}
          </text>
        </g>
      </svg>
    </motion.div>
  );
}
