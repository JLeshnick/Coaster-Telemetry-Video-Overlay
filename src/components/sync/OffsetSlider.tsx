import { Minus, Plus } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { formatOffset } from '@/lib/utils';
import { useState } from 'react';

export function OffsetSlider() {
  const { syncOffset, setSyncOffset, adjustSyncOffset, setSyncPoint, setSyncConfirmed } = usePlaybackStore();
  const [fineMode, setFineMode] = useState(false);
  const step = fineMode ? 0.01 : 0.05;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-white/70 mb-1">Sync Offset</p>
          <div className="text-2xl font-mono font-bold" style={{ color: 'var(--t-primary)' }}>
            {formatOffset(syncOffset)}
          </div>
          <p className="text-xs text-white/40 mt-1">
            Positive = video starts before telemetry
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="fine-mode" className="text-xs text-white/50">Fine</Label>
          <Switch id="fine-mode" checked={fineMode} onCheckedChange={setFineMode} />
        </div>
      </div>

      <Slider
        min={-30}
        max={30}
        step={step}
        value={[syncOffset]}
        onValueChange={(v) => {
          setSyncOffset(v[0]);
          setSyncPoint({
            videoTime: usePlaybackStore.getState().currentTime,
            telemetryTime: Math.max(0, usePlaybackStore.getState().currentTime - v[0]),
            source: 'manual'
          });
          setSyncConfirmed(true);
        }}
        className="w-full"
      />

      <div className="flex items-center justify-between text-xs text-white/40">
        <span>-30s</span>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="w-7 h-7 border-white/20 bg-white/5 text-white"
            onClick={() => adjustSyncOffset(-step)}>
            <Minus className="w-3 h-3" />
          </Button>
          <Button variant="outline" size="icon" className="w-7 h-7 border-white/20 bg-white/5 text-white"
            onClick={() => adjustSyncOffset(step)}>
            <Plus className="w-3 h-3" />
          </Button>
        </div>
        <span>+30s</span>
      </div>

      <Button
        variant="outline"
        size="sm"
        className="w-full border-white/20 bg-white/5 text-white/70 hover:text-white"
        onClick={() => {
          setSyncOffset(0);
          setSyncPoint(null);
          setSyncConfirmed(false);
        }}
      >
        Reset to Zero
      </Button>

      <p className="text-xs text-white/30 bg-white/5 rounded p-2">
        <strong className="text-white/50">Tip:</strong> Use <kbd className="text-white/60 bg-white/10 px-1 rounded text-xs">[</kbd> and{' '}
        <kbd className="text-white/60 bg-white/10 px-1 rounded text-xs">]</kbd> keys to nudge.
        Hold <kbd className="text-white/60 bg-white/10 px-1 rounded text-xs">Shift</kbd> for larger steps.
      </p>
    </div>
  );
}
