import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OffsetSlider } from './OffsetSlider';
import { PointSyncTool } from './PointSyncTool';
import { AutoSyncTool } from './AutoSyncTool';
import { AccelerationPreview } from './AccelerationPreview';
import { useUIStore } from '@/stores/useUIStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Button } from '@/components/ui/button';
import { Scissors } from 'lucide-react';
import { cn, formatTime } from '@/lib/utils';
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

      <div className="pt-4 border-t border-white/10">
        <div className="glass-panel p-4 rounded-xl flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-white/80">
              <Scissors className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-medium">Visual Video Trimming</span>
            </div>
            <p className="text-xs text-white/40 max-w-[200px]">
              {trimStart > 0 || (trimEnd && trimEnd < duration)
                ? `Video trimmed to ${formatTime(trimStart)} - ${formatTime(trimEnd || duration)}`
                : "Isolate the telemetry action by trimming start/end points."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsTrimming(!isTrimming)}
            className={cn(
              "text-xs gap-1.5 border-white/15",
              isTrimming ? "bg-amber-500/20 text-amber-400 border-amber-500/30 font-medium" : "bg-white/5 text-white/70 hover:text-white"
            )}
          >
            <Scissors className="w-3.5 h-3.5" />
            {isTrimming ? "Close Trimmer" : "Trim Video"}
          </Button>
        </div>
      </div>
    </div>
  );
}
