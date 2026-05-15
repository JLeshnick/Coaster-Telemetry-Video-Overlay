import React from 'react';
import { TelemetryData } from '../lib/data-processing';

interface GaugeProps {
  val: number;
  label: string;
  unit: string;
  maxVal: number;
  color: string;
}

const posClasses: Record<string, string> = {
  'Top Left': 'top-4 left-4',
  'Top Center': 'top-4 left-1/2 -translate-x-1/2',
  'Top Right': 'top-4 right-4',
  'Mid Left': 'top-1/2 -translate-y-1/2 left-4',
  'Mid Center': 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
  'Mid Right': 'top-1/2 -translate-y-1/2 right-4',
  'Bottom Left': 'bottom-4 left-4',
  'Bottom Center': 'bottom-4 left-1/2 -translate-x-1/2',
  'Bottom Right': 'bottom-4 right-4',
};

const ProGauge: React.FC<GaugeProps> = ({ val, label, unit, maxVal, color }) => {
  const percentage = Math.min(100, Math.max(0, (val / maxVal) * 100));
  const dashArray = 251.2; // roughly 2 * pi * 40
  const offset = dashArray - (dashArray * percentage * 0.75) / 100; // 0.75 for 270 degrees arc

  return (
    <div className="relative w-32 h-32 flex flex-col items-center justify-center font-sans tracking-wide">
      {/* SVG Arc background */}
      <svg className="absolute top-0 left-0 w-full h-full transform -rotate-[225deg]" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="40" stroke="#333333" strokeWidth="8" fill="none" strokeDasharray={`${dashArray * 0.75} ${dashArray * 0.25}`} strokeLinecap="round" />
        <circle cx="50" cy="50" r="40" stroke={color} strokeWidth="8" fill="none" strokeDasharray={dashArray} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-100 ease-out" />
      </svg>
      {/* Value */}
      <div className="z-10 flex flex-col items-center pt-2">
        <span className="text-3xl font-bold text-white leading-none" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)'}}>
          {val % 1 !== 0 ? val.toFixed(1) : Math.round(val)}
        </span>
        <span className="text-[10px] text-gray-300 font-semibold tracking-widest mt-1 opacity-80">{unit}</span>
      </div>
      {/* Label outside arc */}
      <div className="absolute top-[80%] text-[10px] font-bold text-gray-400 tracking-widest uppercase">
        {label}
      </div>
    </div>
  );
};

export interface HUDOverlayProps {
  telemetry: TelemetryData | null;
  syncOffset: number;
  videoRef: React.RefObject<HTMLVideoElement>;
  positions: {
    speed: string;
    gforce: string;
    altitude: string;
    heartRate?: string;
  };
  watermark: string;
}

export const HUDOverlay: React.FC<HUDOverlayProps> = ({
  telemetry,
  syncOffset,
  videoRef,
  positions,
  watermark,
}) => {
  const [metrics, setMetrics] = React.useState({
    spd: 0,
    val: 0,
    alt: 0,
    hr: 0,
  });

  React.useEffect(() => {
    let frameId: number;

    const update = () => {
      if (videoRef.current && telemetry && telemetry.merged.length > 0) {
        const vt = videoRef.current.currentTime;
        let targetDataTime = vt - syncOffset;
        if (targetDataTime < 0) targetDataTime = 0;

        const approxIndex = Math.floor(targetDataTime * 10);
        const point =
          telemetry.merged[approxIndex] ||
          telemetry.merged[telemetry.merged.length - 1];

        if (point) {
          setMetrics({
            spd: point.spd || 0,
            val: point.val || 0,
            alt: point.alt || 0,
            hr: point.hr || 0,
          });
        }
      }
      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [telemetry, syncOffset, videoRef]);

  return (
    <div className="absolute inset-0 pointer-events-none select-none z-50 overflow-hidden">
      {watermark && (
        <div className="absolute top-4 right-4 text-white/50 text-xs font-bold tracking-[0.2em] uppercase">
          {watermark}
        </div>
      )}
      <div
        className={`absolute ${posClasses[positions.speed] || "bottom-4 left-4"} transition-all`}
      >
        <ProGauge
          val={metrics.spd}
          label="velocity"
          unit="MPH"
          maxVal={80}
          color="#00ff78"
        />
      </div>
      <div
        className={`absolute ${posClasses[positions.gforce] || "bottom-4 left-1/2"} transition-all`}
      >
        <ProGauge
          val={metrics.val}
          label="intensity"
          unit="G"
          maxVal={5}
          color="#00c8ff"
        />
      </div>
      <div
        className={`absolute ${posClasses[positions.altitude] || "bottom-4 right-4"} transition-all`}
      >
        <ProGauge
          val={metrics.alt}
          label="altitude"
          unit="FT"
          maxVal={300}
          color="#dc64ff"
        />
      </div>
      {metrics.hr > 0 && positions.heartRate && (
        <div
          className={`absolute ${posClasses[positions.heartRate] || "top-4 left-4"} transition-all`}
        >
          <ProGauge
            val={metrics.hr}
            label="heart rate"
            unit="BPM"
            maxVal={200}
            color="#ff3b3b"
          />
        </div>
      )}
    </div>
  );
};
