import { motion } from 'framer-motion';

interface Props {
  value: number | null;
  label: string;
  unit: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  valueAnimation?: 'smooth' | 'bouncy';
}

const SIZES = {
  sm: { val: '1.2rem', label: '0.6rem' },
  md: { val: '1.6rem', label: '0.7rem' },
  lg: { val: '2.2rem', label: '0.8rem' },
};

export function NumericReadout({ value, label, unit, color, size = 'md', valueAnimation = 'smooth' }: Props) {
  const { val: valSize, label: labelSize } = SIZES[size];
  const displayVal = value !== null ? (Math.abs(value) >= 10 ? Math.round(value) : value.toFixed(1)) : '--';
  const isBouncy = valueAnimation === 'bouncy';

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl px-4 py-3 flex flex-col items-center gap-1 min-w-[5rem] shadow-lg border border-white/10"
      style={{ boxShadow: `0 4px 16px ${color}20` }}
    >
      {isBouncy ? (
        <motion.span 
          key={displayVal}
          initial={{ scale: 0.9, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="font-bold font-mono text-white leading-none tracking-tight" 
          style={{ fontSize: valSize, color, textShadow: `0 0 8px ${color}80` }}
        >
          {displayVal}
        </motion.span>
      ) : (
        <span 
          className="font-bold font-mono text-white leading-none tracking-tight" 
          style={{ fontSize: valSize, color, textShadow: `0 0 8px ${color}80` }}
        >
          {displayVal}
        </span>
      )}
      <span className="text-white/70 font-mono uppercase font-semibold" style={{ fontSize: labelSize }}>{unit}</span>
      <span className="text-white/40 uppercase tracking-widest font-medium" style={{ fontSize: labelSize }}>{label}</span>
    </motion.div>
  );
}
