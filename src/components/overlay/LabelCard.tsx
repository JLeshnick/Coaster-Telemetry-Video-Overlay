import { motion } from 'motion/react';
import { getWidgetDefaultSizes } from '@/lib/utils';

interface Props {
  text: string;
  subtext?: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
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
  sm: { main: '0.8rem',  sub: '0.55rem', px: '0.75rem', py: '0.4rem' },
  md: { main: '1.1rem',  sub: '0.65rem', px: '1rem',    py: '0.6rem' },
  lg: { main: '1.55rem', sub: '0.8rem',  px: '1.25rem', py: '0.75rem' },
};

export function LabelCard({ text, subtext, color, size = 'md', fontColor, bgColor, opacity }: Props) {
  const sz = SIZES[size];
  const dims = getWidgetDefaultSizes('label-card', size);
  const displayText = text || 'Custom Label';

  const isTransparent = opacity === 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${isTransparent ? '' : 'glass'} rounded-xl flex flex-col items-center justify-center shadow-lg border border-white/10 text-center overflow-hidden`}
      style={{
        width: dims.width,
        height: dims.height,
        padding: `${sz.py} ${sz.px}`,
        boxShadow: isTransparent ? 'none' : `0 4px 20px ${color}25`,
        borderColor: isTransparent ? 'transparent' : `${color}30`,
        border: isTransparent ? 'none' : undefined,
        backdropFilter: isTransparent ? 'none' : undefined,
        WebkitBackdropFilter: isTransparent ? 'none' : undefined,
        background: isTransparent ? 'transparent' : hexToRgba(bgColor, opacity),
      }}
    >
      <span
        className="font-bold text-white leading-tight tracking-wide max-w-full truncate"
        style={{
          fontSize: sz.main,
          color: fontColor ?? color,
          textShadow: fontColor ? undefined : `0 0 12px ${color}60`,
        }}
      >
        {displayText}
      </span>
      {subtext && (
        <span
          className="text-white/55 font-medium tracking-widest uppercase mt-0.5 max-w-full truncate"
          style={{ fontSize: sz.sub, color: fontColor ? `${fontColor}8c` : undefined }}
        >
          {subtext}
        </span>
      )}
    </motion.div>
  );
}
