import { motion } from 'motion/react';

interface Props {
  latG: number | null;
  lonG: number | null;
  size?: 'sm' | 'md' | 'lg';
  maxG?: number;
  valueAnimation?: 'smooth' | 'bouncy';
}

const SIZES = { sm: 80, md: 120, lg: 160 };

export function FrictionCircle({ latG, lonG, size = 'md', maxG = 2.0, valueAnimation = 'smooth' }: Props) {
  const s = SIZES[size];
  const cx = s / 2;
  const cy = s / 2;
  const r = (s / 2) - 10;

  // Clamp values to maxG
  const clampedLat = Math.max(-maxG, Math.min(maxG, latG ?? 0));
  const clampedLon = Math.max(-maxG, Math.min(maxG, lonG ?? 0));

  // Map to pixels (latG is X, lonG is Y)
  // Positive latG usually means turning right (positive X)
  // Positive lonG usually means accelerating (negative Y in SVG, so moving up)
  const dotX = cx + (clampedLat / maxG) * r;
  const dotY = cy - (clampedLon / maxG) * r;
  const isBouncy = valueAnimation === 'bouncy';

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-full flex items-center justify-center select-none shadow-lg border border-white/10"
      style={{ width: s, height: s, boxShadow: '0 4px 16px rgba(255,255,255,0.05)' }}
    >
      <svg width={s} height={s}>
        {/* Background grids */}
        <circle cx={cx} cy={cy} r={r} fill="rgba(0,0,0,0.4)" stroke="rgba(255,255,255,0.15)" strokeWidth={1} />
        <circle cx={cx} cy={cy} r={r * 0.5} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={1} strokeDasharray="3 3" />
        
        {/* Crosshairs */}
        <line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke="rgba(255,255,255,0.2)" strokeWidth={1} />
        <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="rgba(255,255,255,0.2)" strokeWidth={1} />

        {/* Labels (optional, can be very small) */}
        <text x={cx} y={cy - r - 2} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="8">ACC</text>
        <text x={cx} y={cy + r + 8} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="8">BRK</text>
        
        {/* The dot */}
        {latG !== null && lonG !== null && (
          <motion.circle
            cx={dotX}
            cy={dotY}
            animate={{ cx: dotX, cy: dotY }}
            transition={isBouncy ? { type: 'spring', stiffness: 300, damping: 20 } : { type: 'tween', duration: 0.1, ease: 'linear' }}
            r={5}
            fill="#f97316"
            style={{ filter: 'drop-shadow(0 0 6px #f97316)' }}
          />
        )}
      </svg>
    </motion.div>
  );
}
