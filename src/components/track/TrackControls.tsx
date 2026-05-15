import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { TrackMap3D } from './TrackMap3D';

export function TrackControls() {
  const [colorBy, setColorBy] = useState<'speed' | 'gForce'>('speed');

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-xs text-white/50">Color by:</span>
        <div className="flex items-center gap-2">
          <button
            className={`text-xs px-2 py-0.5 rounded transition-colors ${colorBy === 'speed' ? 'text-green-400 bg-green-400/10' : 'text-white/40'}`}
            onClick={() => setColorBy('speed')}
          >
            Speed
          </button>
          <button
            className={`text-xs px-2 py-0.5 rounded transition-colors ${colorBy === 'gForce' ? 'bg-[var(--t-primary)]/10' : 'text-white/40'}`}
            style={colorBy === 'gForce' ? { color: 'var(--t-primary)' } : {}}
            onClick={() => setColorBy('gForce')}
          >
            G-Force
          </button>
        </div>
      </div>

      <TrackMap3D colorBy={colorBy} />
    </div>
  );
}
