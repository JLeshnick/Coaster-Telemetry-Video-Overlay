import { useId } from 'react';
import { motion } from 'motion/react';

interface Props {
  roll: number | null;
  pitch: number | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 72, md: 100, lg: 128 };

export function OrientationIndicator({ roll, pitch, size = 'md' }: Props) {
  const clipId = useId();
  const s = SIZES[size];
  const cx = s / 2, cy = s / 2, r = s / 2 - 6;

  const rollDeg = roll ?? 0;
  
  // Normalize pitch to [-180, 180] to prevent wrap-around values (e.g. 358) from translating the gimbal into infinity
  let normalizedPitch = pitch ?? 0;
  normalizedPitch = ((normalizedPitch + 180) % 360 + 360) % 360 - 180;

  // 60 degrees of pitch moves the horizon to the edge of the circle
  const pitchScale = r / 60; 
  // Invert normalizedPitch so that nose-up (which may be reported as negative depending on the IMU axis convention) correctly translates the horizon DOWN
  const pitchOffset = -normalizedPitch * pitchScale;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-2xl flex items-center justify-center select-none shadow-lg border border-white/10 overflow-hidden"
      style={{ width: s, height: s, boxShadow: `0 4px 16px rgba(255,255,255,0.05)` }}
    >
      <svg width={s} height={s}>
        <defs>
          <clipPath id={clipId}>
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
          
          {/* Gradients to give depth to the sky and ground */}
          <linearGradient id={`${clipId}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>

          <linearGradient id={`${clipId}-ground`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#854d0e" />
            <stop offset="100%" stopColor="#422006" />
          </linearGradient>
        </defs>

        {/* Outer Bezel Background */}
        <circle cx={cx} cy={cy} r={r + 1} fill="#111" />

        {/* Gimbal assembly masked to the circle */}
        <g clipPath={`url(#${clipId})`}>
          {/* Standard SVG transform provides perfect rock-solid rigid body rotation and translation. 
              Note: -rollDeg is used because positive roll (right bank) should rotate the horizon counter-clockwise. */}
          <g transform={`translate(${cx}, ${cy}) rotate(${-rollDeg}) translate(0, ${pitchOffset})`}>
            
            {/* Sky */}
            <rect x={-s*2} y={-s*2} width={s*4} height={s*2} fill={`url(#${clipId}-sky)`} opacity={0.95} />
            
            {/* Ground */}
            <rect x={-s*2} y={0} width={s*4} height={s*2} fill={`url(#${clipId}-ground)`} opacity={0.95} />
            
            {/* Horizon Line */}
            <line x1={-s*2} y1={0} x2={s*2} y2={0} stroke="#ffffff" strokeWidth={2} />
            
            {/* Pitch Ladder */}
            {[-60, -45, -30, -15, 15, 30, 45, 60].map(deg => {
              const yPos = -(deg * pitchScale); // negative because +pitch (nose up) moves sky down (-y)
              const isMajor = deg % 30 === 0;
              const tickWidth = isMajor ? r * 0.4 : r * 0.2;
              return (
                <g key={deg} transform={`translate(0, ${yPos})`}>
                  <line x1={-tickWidth} y1={0} x2={tickWidth} y2={0} stroke="rgba(255,255,255,0.8)" strokeWidth={isMajor ? 1.5 : 1} />
                  {isMajor && size !== 'sm' && (
                    <>
                      <text x={-tickWidth - 4} y={3} fill="rgba(255,255,255,0.9)" fontSize={10} fontFamily="sans-serif" textAnchor="end">{Math.abs(deg)}</text>
                      <text x={tickWidth + 4} y={3} fill="rgba(255,255,255,0.9)" fontSize={10} fontFamily="sans-serif" textAnchor="start">{Math.abs(deg)}</text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </g>

        {/* Fixed Aircraft Reticle */}
        <path 
          d={`M ${cx - r*0.5} ${cy} L ${cx - 12} ${cy} L ${cx} ${cy - 8} L ${cx + 12} ${cy} L ${cx + r*0.5} ${cy}`} 
          fill="none" 
          stroke="#f97316" 
          strokeWidth={3} 
          strokeLinecap="round"
          strokeLinejoin="round" 
          style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }} 
        />
        <circle cx={cx} cy={cy} r={2.5} fill="#f97316" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }} />

        {/* Inner shadow/bezel effect overlay */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={1} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={3} />

        {/* Readout labels */}
        {size !== 'sm' && (
          <text x={cx} y={cy - r + 16} textAnchor="middle" fill="rgba(255,255,255,0.95)" fontSize="11" fontWeight="bold" fontFamily="monospace" style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.9))' }}>
            R: {roll !== null ? `${Math.round(rollDeg)}°` : '--'}
          </text>
        )}
        {size !== 'sm' && (
          <text x={cx} y={cy + r - 8} textAnchor="middle" fill="rgba(255,255,255,0.95)" fontSize="11" fontWeight="bold" fontFamily="monospace" style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.9))' }}>
            P: {pitch !== null ? `${Math.round(pitch)}°` : '--'}
          </text>
        )}
      </svg>
    </motion.div>
  );
}
