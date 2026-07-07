import { useMemo } from 'react';
import { motion } from 'motion/react';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Gauge, Zap, ArrowDown } from 'lucide-react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

const SIZES = {
  sm: { w: 180, h: 80, padding: 'p-2', titleText: 'text-[9px]', itemGap: 'gap-1', labelText: 'text-[8px]', valText: 'text-xs', iconSize: 12 },
  md: { w: 250, h: 110, padding: 'p-3', titleText: 'text-[10px] tracking-widest', itemGap: 'gap-2', labelText: 'text-[10px]', valText: 'text-base font-semibold', iconSize: 16 },
  lg: { w: 320, h: 150, padding: 'p-4', titleText: 'text-xs tracking-widest font-bold', itemGap: 'gap-3.5', labelText: 'text-xs', valText: 'text-xl font-bold', iconSize: 20 }
};

export function RideStatsCard({ size = 'md', color = '#10b981' }: Props) {
  const conf = SIZES[size];
  const timeline = useTelemetryStore((s) => s.timeline);

  const stats = useMemo(() => {
    if (!timeline || !timeline.length) return null;
    let maxSpeed = 0;
    let maxG = 0;
    let maxAlt = -Infinity;
    let minAlt = Infinity;

    for (let i = 0; i < timeline.length; i++) {
      const f = timeline[i];
      if (f.speed !== null && f.speed > maxSpeed) maxSpeed = f.speed;
      if (f.gForce !== null && f.gForce > maxG) maxG = f.gForce;
      if (f.altitude !== null) {
        if (f.altitude > maxAlt) maxAlt = f.altitude;
        if (f.altitude < minAlt) minAlt = f.altitude;
      }
    }

    const elevationDrop = (maxAlt !== -Infinity && minAlt !== Infinity) ? (maxAlt - minAlt) : 0;
    return { maxSpeed, maxG, elevationDrop };
  }, [timeline]);

  const displaySpeed = stats ? `${stats.maxSpeed.toFixed(1)} MPH` : '-- MPH';
  const displayG = stats ? `${stats.maxG.toFixed(2)} G` : '-- G';
  const displayDrop = stats ? `${stats.elevationDrop.toFixed(0)} FT` : '-- FT';

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`glass rounded-xl flex flex-col select-none shadow-lg border border-white/10 ${conf.padding}`}
      style={{ width: conf.w, height: conf.h, boxShadow: '0 4px 16px rgba(255,255,255,0.05)' }}
    >
      {/* Title */}
      <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-2">
        <span className={`${conf.titleText} uppercase text-white/40 font-extrabold`}>Ride Summary</span>
        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }} />
      </div>

      {/* Grid of stats */}
      <div className="grid grid-cols-3 h-full items-center gap-1">
        {/* Max Speed */}
        <div className="flex flex-col items-center justify-center text-center">
          <div className="flex items-center gap-1 text-white/50 mb-0.5">
            <Gauge size={conf.iconSize} className="shrink-0" style={{ color }} />
            <span className={`${conf.labelText} font-medium`}>Max Speed</span>
          </div>
          <span className={`${conf.valText} text-white font-mono`}>{displaySpeed}</span>
        </div>

        {/* Max G */}
        <div className="flex flex-col items-center justify-center text-center border-x border-white/10">
          <div className="flex items-center gap-1 text-white/50 mb-0.5">
            <Zap size={conf.iconSize} className="shrink-0 text-orange-400" />
            <span className={`${conf.labelText} font-medium`}>Peak Gs</span>
          </div>
          <span className={`${conf.valText} text-white font-mono`}>{displayG}</span>
        </div>

        {/* Elev Drop */}
        <div className="flex flex-col items-center justify-center text-center">
          <div className="flex items-center gap-1 text-white/50 mb-0.5">
            <ArrowDown size={conf.iconSize} className="shrink-0 text-cyan-400" />
            <span className={`${conf.labelText} font-medium`}>Max Drop</span>
          </div>
          <span className={`${conf.valText} text-white font-mono`}>{displayDrop}</span>
        </div>
      </div>
    </motion.div>
  );
}
