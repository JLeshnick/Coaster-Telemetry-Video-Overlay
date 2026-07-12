import { motion } from 'motion/react';

interface Props {
  value: number | null;
  max: number;
  label: string;
  unit: string;
  color: string;
  valueAnimation?: 'smooth' | 'bouncy';
  precision?: number;
}

export function SpeedBar({ value, max, label, unit, color, valueAnimation = 'smooth', precision = 1 }: Props) {
  const fraction = value !== null ? Math.min(1, Math.max(0, value / max)) : 0;
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  const isBouncy = valueAnimation === 'bouncy';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl p-3 flex flex-col gap-2 min-w-[12rem] shadow-lg border border-white/10"
      style={{ boxShadow: `0 4px 16px ${color}20` }}
    >
      <div className="flex justify-between items-end unskew">
        <span className="text-white/50 text-[0.65rem] uppercase tracking-widest font-medium">{label}</span>
        <div className="flex items-baseline gap-1">
          {isBouncy ? (
            <motion.span 
              key={displayVal}
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              className="text-xl font-bold font-mono text-white leading-none"
              style={{ textShadow: `0 0 8px ${color}80` }}
            >
              {displayVal}
            </motion.span>
          ) : (
            <span 
              className="text-xl font-bold font-mono text-white leading-none"
              style={{ textShadow: `0 0 8px ${color}80` }}
            >
              {displayVal}
            </span>
          )}
          <span className="text-white/60 text-xs font-semibold">{unit}</span>
        </div>
      </div>
      
      {/* Bar container */}
      <div className="h-3 w-full bg-black/40 rounded-full overflow-hidden relative border border-white/5">
        <motion.div
          className="absolute top-0 left-0 h-full rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${fraction * 100}%` }}
          transition={isBouncy ? { type: 'spring', stiffness: 200, damping: 25 } : { type: 'tween', duration: 0.1, ease: 'linear' }}
          style={{ 
            backgroundColor: color,
            boxShadow: `0 0 10px ${color}`
          }}
        />
      </div>
    </motion.div>
  );
}
