import { motion } from 'motion/react';
import { getWidgetDefaultSizes } from '@/lib/utils';

interface Props {
  value: number | null;
  label: string;
  unit: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  valueAnimation?: 'smooth' | 'bouncy';
  precision?: number;
  fontColor?: string;
  bgColor?: string;
  opacity?: number;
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
  sm: { val: '1.2rem', label: '0.6rem' },
  md: { val: '1.6rem', label: '0.7rem' },
  lg: { val: '2.2rem', label: '0.8rem' },
};

export function NumericReadout({ value, label, unit, color, size = 'md', valueAnimation = 'smooth', precision = 1, fontColor, bgColor, opacity }: Props) {
  const { val: valSize, label: labelSize } = SIZES[size];
  const dims = getWidgetDefaultSizes('readout', size);
  const displayVal = value !== null ? value.toFixed(precision) : '--';
  const isBouncy = valueAnimation === 'bouncy';

  const isTransparent = opacity === 0;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${isTransparent ? '' : 'glass'} rounded-xl px-2 py-2 flex flex-col items-center justify-center gap-1 shadow-lg border border-white/10 overflow-hidden`}
      style={{ 
        width: dims.width,
        height: dims.height,
        boxShadow: isTransparent ? 'none' : `0 4px 16px ${color}20`, 
        background: isTransparent ? 'transparent' : hexToRgba(bgColor, opacity),
        border: isTransparent ? 'none' : undefined,
        backdropFilter: isTransparent ? 'none' : undefined,
        WebkitBackdropFilter: isTransparent ? 'none' : undefined
      }}
    >
      <div className="unskew flex flex-col items-center gap-1 max-w-full min-w-0">
      {isBouncy ? (
        <motion.span 
          key={displayVal}
          initial={{ scale: 0.9, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="font-bold font-mono text-white leading-none tracking-tight max-w-full truncate" 
          style={{ fontSize: valSize, color: fontColor ?? color, textShadow: fontColor ? undefined : `0 0 8px ${color}80` }}
        >
          {displayVal}
        </motion.span>
      ) : (
        <span 
          className="font-bold font-mono text-white leading-none tracking-tight max-w-full truncate" 
          style={{ fontSize: valSize, color: fontColor ?? color, textShadow: fontColor ? undefined : `0 0 8px ${color}80` }}
        >
          {displayVal}
        </span>
      )}
      <span className="text-white/70 font-mono uppercase font-semibold max-w-full truncate" style={{ fontSize: labelSize, color: fontColor ? `${fontColor}cc` : undefined }}>{unit}</span>
      <span className="text-white/40 uppercase tracking-widest font-medium max-w-full truncate" style={{ fontSize: labelSize, color: fontColor ? `${fontColor}66` : undefined }}>{label}</span>
      </div>
    </motion.div>
  );
}
