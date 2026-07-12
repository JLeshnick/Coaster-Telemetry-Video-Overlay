import { motion } from 'motion/react';
import { getWidgetDefaultSizes } from '@/lib/utils';

interface Props {
  value: number | null;
  max: number;
  label: string;
  unit: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  valueAnimation?: 'smooth' | 'bouncy';
  precision?: number;
}

const SIZES = {
  sm: { valSize: '1rem', labelSize: '0.55rem', unitSize: '0.65rem', barH: 10, pad: '0.6rem' },
  md: { valSize: '1.25rem', labelSize: '0.65rem', unitSize: '0.75rem', barH: 12, pad: '0.75rem' },
  lg: { valSize: '1.6rem', labelSize: '0.75rem', unitSize: '0.85rem', barH: 14, pad: '1rem' },
};

export function SpeedBar({ value, max, label, unit, color, size = 'md', valueAnimation = 'smooth', precision = 1 }: Props) {
  const fraction = value !== null ? Math.min(1, Math.max(0, value / max)) : 0;
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  const isBouncy = valueAnimation === 'bouncy';
  const sz = SIZES[size];
  const dims = getWidgetDefaultSizes('speed-bar', size);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl flex flex-col justify-center gap-2 shadow-lg border border-white/10 overflow-hidden"
      style={{ width: dims.width, height: dims.height, padding: sz.pad, boxShadow: `0 4px 16px ${color}20` }}
    >
      <div className="flex justify-between items-end unskew min-w-0">
        <span className="text-white/50 uppercase tracking-widest font-medium max-w-[45%] truncate" style={{ fontSize: sz.labelSize }}>{label}</span>
        <div className="flex items-baseline gap-1 max-w-[55%] min-w-0">
          {isBouncy ? (
            <motion.span 
              key={displayVal}
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              className="font-bold font-mono text-white leading-none truncate"
              style={{ textShadow: `0 0 8px ${color}80`, fontSize: sz.valSize }}
            >
              {displayVal}
            </motion.span>
          ) : (
            <span 
              className="font-bold font-mono text-white leading-none truncate"
              style={{ textShadow: `0 0 8px ${color}80`, fontSize: sz.valSize }}
            >
              {displayVal}
            </span>
          )}
          <span className="text-white/60 font-semibold shrink-0" style={{ fontSize: sz.unitSize }}>{unit}</span>
        </div>
      </div>
      
      {/* Bar container */}
      <div className="w-full bg-black/40 rounded-full overflow-hidden relative border border-white/5 shrink-0" style={{ height: sz.barH }}>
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
