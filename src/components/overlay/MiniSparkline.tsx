import { useEffect, useRef } from 'react';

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
    ctx.lineWidth = 1.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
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
    <div className="glass rounded-xl p-2 flex flex-col gap-1 min-w-24">
      <div className="flex items-baseline gap-1">
        <span className="text-base font-bold font-mono text-white">{displayVal}</span>
        <span className="text-xs text-white/50">{unit}</span>
      </div>
      <canvas ref={canvasRef} width={96} height={32} style={{ width: '100%', height: 32 }} />
      <span className="text-xs text-white/30 uppercase tracking-wider">{label}</span>
    </div>
  );
}
