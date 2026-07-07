import { lazy, Suspense } from 'react';
import { useUIStore } from '@/stores/useUIStore';

const TrackMap3D = lazy(() => import('./TrackMap3D').then(m => ({ default: m.TrackMap3D })));

interface Props {
  fullHeight?: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function TrackControls({ fullHeight, videoRef }: Props) {
  const { trackColorBy: colorBy, setTrackColorBy: setColorBy } = useUIStore();

  return (
    <div className={fullHeight ? 'flex flex-col h-full' : 'space-y-2'}>
      <div className="flex items-center gap-3 px-1 py-1 shrink-0">
        <span className="text-xs text-white/50">Color by:</span>
        <button
          className={`text-xs px-2 py-0.5 rounded transition-colors cursor-pointer ${colorBy === 'speed' ? 'text-green-400 bg-green-400/10' : 'text-white/40 hover:text-white/70'}`}
          onClick={() => setColorBy('speed')}
        >
          Speed
        </button>
        <button
          className={`text-xs px-2 py-0.5 rounded transition-colors cursor-pointer ${colorBy === 'gForce' ? 'bg-[var(--t-primary)]/10' : 'text-white/40 hover:text-white/70'}`}
          style={colorBy === 'gForce' ? { color: 'var(--t-primary)' } : {}}
          onClick={() => setColorBy('gForce')}
        >
          G-Force
        </button>
      </div>

      <div className={fullHeight ? 'flex-1 min-h-0' : ''}>
        <Suspense fallback={<div className="flex items-center justify-center text-white/30 text-sm h-40">Loading 3D Map...</div>}>
          <TrackMap3D colorBy={colorBy} fullHeight={fullHeight} videoRef={videoRef} />
        </Suspense>
      </div>
    </div>
  );
}
