import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';

interface Props {
  data: Array<number | null>;
  color: string;
  label: string;
  unit: string;
  currentValue: number | null;
  precision?: number;
  centered?: boolean; // when true, data is centered and a dot marker is drawn at the midpoint
}

export function MiniSparkline({ data, color, label, unit, currentValue, precision = 1, centered }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const redraw = () => {
      const dpr = window.devicePixelRatio || 1;
      const displayW = canvas.clientWidth || 100;
      const displayH = canvas.clientHeight || 36;

      if (canvas.width !== displayW * dpr || canvas.height !== displayH * dpr) {
        canvas.width = displayW * dpr;
        canvas.height = displayH * dpr;
      }

      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);

      const valid = data.filter((v): v is number => v !== null);
      if (!valid.length) return;

      const min = Math.min(...valid);
      const max = Math.max(...valid);
      const range = max - min || 1;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * dpr;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6 * dpr;
      ctx.beginPath();

      let firstPoint = true;
      data.forEach((v, i) => {
        if (v === null) return;
        const x = (i / Math.max(data.length - 1, 1)) * width;
        const y = height - ((v - min) / range) * (height * 0.8) - height * 0.1;
        if (firstPoint) { ctx.moveTo(x, y); firstPoint = false; }
        else { ctx.lineTo(x, y); }
      });

      ctx.stroke();

      // Helper: draw a high-visibility playhead marker (colored ring + white core)
      const drawPlayheadDot = (dotX: number, dotY: number) => {
        // Outer colored glow
        ctx.shadowColor = color;
        ctx.shadowBlur = 10 * dpr;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 5.5 * dpr, 0, Math.PI * 2);
        ctx.fill();

        // White inner core — stands out against any sparkline color
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.5 * dpr, 0, Math.PI * 2);
        ctx.fill();
      };

      // Draw the playhead indicator
      if (centered) {
        // In centered mode the current frame is at the midpoint
        const midIdx = Math.floor(data.length / 2);
        const midVal = data[midIdx];
        if (midVal !== null && midVal !== undefined) {
          const dotX = (midIdx / Math.max(data.length - 1, 1)) * width;
          const dotY = height - ((midVal - min) / range) * (height * 0.8) - height * 0.1;

          // Dashed vertical guide line (subtle, below the main line visually)
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255,255,255,0.25)`;
          ctx.lineWidth = 1 * dpr;
          ctx.setLineDash([3 * dpr, 3 * dpr]);
          ctx.beginPath();
          ctx.moveTo(dotX, 0);
          ctx.lineTo(dotX, height);
          ctx.stroke();
          ctx.setLineDash([]);

          drawPlayheadDot(dotX, dotY);
        }
      } else {
        // Edge-playhead mode: dot at the rightmost valid data point
        let lastValidX = -1, lastValidY = -1;
        data.forEach((v, i) => {
          if (v === null) return;
          lastValidX = (i / Math.max(data.length - 1, 1)) * width;
          lastValidY = height - ((v - min) / range) * (height * 0.8) - height * 0.1;
        });
        if (lastValidX >= 0) {
          drawPlayheadDot(lastValidX, lastValidY);
        }
      }
    };

    redraw();

    const resizeObserver = new ResizeObserver(() => {
      redraw();
    });
    resizeObserver.observe(canvas);

    return () => {
      resizeObserver.disconnect();
    };
  }, [data, color, centered]);

  const displayVal = currentValue !== null
    ? currentValue.toFixed(precision)
    : '--';

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass rounded-xl p-3 flex flex-col gap-1.5 min-w-[7rem] shadow-lg border border-white/10 w-full h-full justify-between"
      style={{ boxShadow: `0 4px 16px ${color}20` }}
    >
      <div className="flex items-baseline gap-1.5 shrink-0 unskew">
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
      <canvas ref={canvasRef} className="w-full flex-1 min-h-[20px]" style={{ filter: `drop-shadow(0 2px 4px ${color}40)` }} />
      <span className="text-[0.65rem] text-white/50 uppercase tracking-widest font-medium shrink-0 unskew">{label}</span>
    </motion.div>
  );
}
