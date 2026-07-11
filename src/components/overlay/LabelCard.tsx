import { motion } from 'motion/react';

interface Props {
  text: string;
  subtext?: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  fontColor?: string;
  bgColor?: string;
}

const SIZES = {
  sm: { main: '0.8rem',  sub: '0.55rem', px: '0.75rem', py: '0.4rem' },
  md: { main: '1.1rem',  sub: '0.65rem', px: '1rem',    py: '0.6rem' },
  lg: { main: '1.55rem', sub: '0.8rem',  px: '1.25rem', py: '0.75rem' },
};

export function LabelCard({ text, subtext, color, size = 'md', fontColor, bgColor }: Props) {
  const sz = SIZES[size];
  const displayText = text || 'Custom Label';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl flex flex-col items-center justify-center shadow-lg border border-white/10 text-center"
      style={{
        padding: `${sz.py} ${sz.px}`,
        boxShadow: `0 4px 20px ${color}25`,
        borderColor: `${color}30`,
        background: bgColor,
      }}
    >
      <span
        className="font-bold text-white leading-tight tracking-wide"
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
          className="text-white/55 font-medium tracking-widest uppercase mt-0.5"
          style={{ fontSize: sz.sub, color: fontColor ? `${fontColor}8c` : undefined }}
        >
          {subtext}
        </span>
      )}
    </motion.div>
  );
}
