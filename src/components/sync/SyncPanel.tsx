import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OffsetSlider } from './OffsetSlider';
import { PointSyncTool } from './PointSyncTool';
import { AutoSyncTool } from './AutoSyncTool';
import { AccelerationPreview } from './AccelerationPreview';
import { useUIStore } from '@/stores/useUIStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Button } from '@/components/ui/button';
import { Scissors } from 'lucide-react';
import { cn } from '@/lib/utils';
import type React from 'react';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function SyncPanel({ videoRef }: Props) {
  const { syncPanelTab, setSyncPanelTab } = useUIStore();
  const { duration, trimStart, trimEnd, isTrimming, setTrim, setIsTrimming } = usePlaybackStore();

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <AccelerationPreview />

        <Tabs value={syncPanelTab} onValueChange={(v) => setSyncPanelTab(v as typeof syncPanelTab)}>
          <TabsList className="w-full bg-white/5">
            <TabsTrigger value="offset" className="flex-1 text-xs">Offset Slider</TabsTrigger>
            <TabsTrigger value="point" className="flex-1 text-xs">Point Sync</TabsTrigger>
            <TabsTrigger value="auto" className="flex-1 text-xs">Auto-Detect</TabsTrigger>
          </TabsList>

          <TabsContent value="offset" className="mt-4">
            <OffsetSlider />
          </TabsContent>

          <TabsContent value="point" className="mt-4">
            <PointSyncTool videoRef={videoRef} />
          </TabsContent>

          <TabsContent value="auto" className="mt-4">
            <AutoSyncTool videoRef={videoRef} />
          </TabsContent>
        </Tabs>
      </div>

      <div className="pt-4 border-t border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-white/50" />
            <h3 className="text-sm font-medium text-white/80">Video Trim</h3>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsTrimming(!isTrimming)}
            className={cn(
              "text-xs gap-1 border-white/15",
              isTrimming ? "bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border-amber-500/30 font-medium" : "bg-white/5 text-white/70 hover:text-white"
            )}
          >
            <Scissors className="w-3.5 h-3.5" />
            {isTrimming ? "Close Visual Scrubber" : "Open Visual Scrubber"}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-white/50">Start Time (s)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max={trimEnd || duration}
              className="w-full bg-white/5 border border-white/20 rounded px-2 py-1.5 text-sm text-white"
              value={trimStart}
              onChange={(e) => setTrim(Number(e.target.value), trimEnd || duration)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-white/50">End Time (s)</label>
            <input
              type="number"
              step="0.1"
              min={trimStart}
              max={duration}
              className="w-full bg-white/5 border border-white/20 rounded px-2 py-1.5 text-sm text-white"
              value={trimEnd || duration}
              onChange={(e) => setTrim(trimStart, Number(e.target.value))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
