import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

interface Props {
  data: Array<number | null>;
  color: string;
  label: string;
  unit: string;
  currentValue: number | null;
}

export function MiniSparkline({ data, color, label, unit, currentValue }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);

    const valid = data.filter((v): v is number => v !== null);
    if (!valid.length) return;

    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const range = max - min || 1;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();

    data.forEach((v, i) => {
      if (v === null) return;
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * (height * 0.8) - height * 0.1;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });

    ctx.stroke();
  }, [data, color]);

  const displayVal = currentValue !== null
    ? (Math.abs(currentValue) >= 10 ? Math.round(currentValue) : currentValue.toFixed(1))
    : '--';

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-xl p-3 flex flex-col gap-1.5 min-w-[7rem] shadow-lg border border-white/10"
      style={{ boxShadow: `0 4px 16px ${color}20` }}
    >
      <div className="flex items-baseline gap-1.5">
        <motion.span 
          key={displayVal}
          initial={{ opacity: 0.6, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xl font-bold font-mono text-white tracking-tight"
          style={{ textShadow: `0 0 10px ${color}80` }}
        >
          {displayVal}
        </motion.span>
        <span className="text-xs text-white/80 font-semibold">{unit}</span>
      </div>
      <canvas ref={canvasRef} width={100} height={36} style={{ width: '100%', height: 36, filter: `drop-shadow(0 2px 4px ${color}40)` }} />
      <span className="text-[0.65rem] text-white/50 uppercase tracking-widest font-medium">{label}</span>
    </motion.div>
  );
}
