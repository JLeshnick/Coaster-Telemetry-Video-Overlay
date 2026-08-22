import { lazy, Suspense } from 'react';
import { useUIStore } from '@/stores/useUIStore';
import { Box, Eye, Layers } from 'lucide-react';

const TrackMap3D = lazy(() => import('./TrackMap3D').then(m => ({ default: m.TrackMap3D })));

interface Props {
  fullHeight?: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function TrackControls({ fullHeight, videoRef }: Props) {
  const { 
    trackColorBy: colorBy, setTrackColorBy: setColorBy,
    trackViewMode: viewMode, setTrackViewMode: setViewMode,
  } = useUIStore();

  return (
    <div className={fullHeight ? 'flex flex-col h-full' : 'space-y-2'}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-1 shrink-0 border-b border-white/5 pb-2">
        {/* View Mode Presets */}
        <div className="flex items-center gap-1.5">
          <span className="text-xxs uppercase tracking-wider font-semibold text-white/40 mr-1">View:</span>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-all cursor-pointer flex items-center gap-1 ${viewMode === '3d' ? 'text-[var(--t-primary)] bg-[var(--t-primary)]/15 font-semibold' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => setViewMode('3d')}
            title="3D Orbit Perspective"
          >
            <Box className="w-3 h-3" />
            3D Orbit
          </button>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-all cursor-pointer flex items-center gap-1 ${viewMode === 'top' ? 'text-[var(--t-primary)] bg-[var(--t-primary)]/15 font-semibold' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => setViewMode('top')}
            title="2D Overhead / Top-Down View"
          >
            <Eye className="w-3 h-3" />
            Top (2D)
          </button>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-all cursor-pointer flex items-center gap-1 ${viewMode === 'side' ? 'text-[var(--t-primary)] bg-[var(--t-primary)]/15 font-semibold' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => setViewMode('side')}
            title="2D Side Profile / Elevation View"
          >
            <Layers className="w-3 h-3" />
            Side (2D)
          </button>
        </div>

        {/* Color Coding Mode */}
        <div className="flex items-center gap-1.5">
          <span className="text-xxs uppercase tracking-wider font-semibold text-white/40 mr-1">Color:</span>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-colors cursor-pointer ${colorBy === 'speed' ? 'text-green-400 bg-green-400/15 font-semibold' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => setColorBy('speed')}
          >
            Speed
          </button>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-colors cursor-pointer ${colorBy === 'gForce' ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] font-semibold' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => setColorBy('gForce')}
          >
            G-Force
          </button>
        </div>
      </div>

      <div className={fullHeight ? 'flex-1 min-h-0' : ''}>
        <Suspense fallback={<div className="flex items-center justify-center text-white/30 text-sm h-40">Loading 3D Map...</div>}>
          <TrackMap3D colorBy={colorBy} viewMode={viewMode} fullHeight={fullHeight} videoRef={videoRef} />
        </Suspense>
      </div>
    </div>
  );
}
