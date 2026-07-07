import { motion } from 'motion/react';
import { clamp } from '@/lib/utils';

interface Props {
  latG: number | null;
  lonG: number | null;
  vertG: number | null;
  maxG?: number;
  size?: 'sm' | 'md' | 'lg';
  valueAnimation?: 'smooth' | 'bouncy';
}

const SIZES = {
  sm: { w: 120, h: 70, padding: 'p-1.5', gap: 'gap-0.5', text: 'text-[9px]', value: 'text-[9px]', barH: 'h-1.5' },
  md: { w: 170, h: 96, padding: 'p-2.5', gap: 'gap-1.5', text: 'text-[11px]', value: 'text-[11px]', barH: 'h-2' },
  lg: { w: 220, h: 120, padding: 'p-3.5', gap: 'gap-2', text: 'text-xs', value: 'text-xs font-semibold', barH: 'h-2.5' }
};

export function GMeterCluster({
  latG,
  lonG,
  vertG,
  maxG = 5.0,
  size = 'md',
  valueAnimation = 'smooth'
}: Props) {
  const conf = SIZES[size];
  const isBouncy = valueAnimation === 'bouncy';

  const formatG = (val: number | null) => {
    if (val === null || isNaN(val)) return '--';
    const prefix = val >= 0 ? '+' : '';
    return `${prefix}${val.toFixed(2)}G`;
  };

  const getBarConfig = (val: number | null, color: string) => {
    const value = val ?? 0;
    const pct = clamp((value / maxG) * 50, -50, 50); // percentage from center (0%)
    
    let left = '50%';
    let width = '0%';
    
    if (pct >= 0) {
      left = '50%';
      width = `${pct}%`;
    } else {
      left = `${50 + pct}%`;
      width = `${Math.abs(pct)}%`;
    }

    return {
      left,
      width,
      backgroundColor: color,
      boxShadow: `0 0 6px ${color}80`
    };
  };

  const renderRow = (label: string, value: number | null, color: string) => {
    const barStyle = getBarConfig(value, color);
    
    return (
      <div className="flex flex-col w-full">
        <div className="flex justify-between items-center mb-0.5">
          <span className={`${conf.text} text-white/50 font-bold uppercase tracking-wider`}>{label}</span>
          <span className={`${conf.value} text-white font-mono`}>{formatG(value)}</span>
        </div>
        
        {/* Bar container */}
        <div className={`relative w-full ${conf.barH} bg-white/10 rounded-full overflow-hidden border border-white/5`}>
          {/* Center line indicator */}
          <div className="absolute left-[50%] top-0 bottom-0 w-[1px] bg-white/30 z-10" />
          
          {/* Active G fill */}
          <motion.div
            className="absolute top-0 bottom-0 rounded-full"
            style={barStyle}
            animate={{ left: barStyle.left, width: barStyle.width }}
            transition={isBouncy ? { type: 'spring', stiffness: 300, damping: 20 } : { type: 'tween', duration: 0.1, ease: 'linear' }}
          />
        </div>
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`glass rounded-xl flex flex-col justify-between select-none shadow-lg border border-white/10 ${conf.padding}`}
      style={{ width: conf.w, height: conf.h, boxShadow: '0 4px 16px rgba(255,255,255,0.05)' }}
    >
      <div className={`flex flex-col w-full h-full justify-between ${conf.gap}`}>
        {renderRow('Lateral', latG, '#fb923c')}       {/* Orange */}
        {renderRow('Longitud.', lonG, '#facc15')}     {/* Yellow */}
        {renderRow('Vertical', vertG, '#c084fc')}     {/* Purple */}
      </div>
    </motion.div>
  );
}
