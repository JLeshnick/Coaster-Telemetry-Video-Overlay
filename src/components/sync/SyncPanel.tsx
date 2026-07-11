import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OffsetSlider } from './OffsetSlider';
import { PointSyncTool } from './PointSyncTool';
import { AutoSyncTool } from './AutoSyncTool';
import { AccelerationPreview } from './AccelerationPreview';
import { useUIStore } from '@/stores/useUIStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Button } from '@/components/ui/button';
import { Scissors, Link, Check } from 'lucide-react';
import { cn, formatTime } from '@/lib/utils';
import type React from 'react';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function SyncPanel({ videoRef }: Props) {
  const { syncPanelTab, setSyncPanelTab } = useUIStore();
  const setStep = useUIStore((s) => s.setStep);
  const { duration, trimStart, trimEnd, isTrimming, toggleTrimMode, syncOffset, syncPoint, syncConfirmed, setSyncConfirmed } = usePlaybackStore();

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <AccelerationPreview />

        {/* Sync Status Card */}
        <div className="glass-panel p-3.5 rounded-xl border border-white/10 flex flex-col gap-2 text-left bg-white/3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <div
                className="w-2 h-2 rounded-full"
                style={{
                  background: syncOffset !== 0 ? 'var(--t-success)' : 'var(--t-warn)',
                  boxShadow: `0 0 8px ${syncOffset !== 0 ? 'var(--t-success)' : 'var(--t-warn)'}`,
                }}
              />
              <span className="text-xs font-bold text-white uppercase tracking-wider">Sync Alignment</span>
            </div>
            <span className="text-[10px] text-white/50 font-mono bg-white/5 px-1.5 py-0.5 rounded border border-white/5">
              Offset: {syncOffset > 0 ? `+${syncOffset.toFixed(2)}` : syncOffset.toFixed(2)}s
            </span>
          </div>

          <div className="text-xxs text-white/70 leading-relaxed font-normal flex items-start gap-2">
            <Link className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: syncOffset !== 0 ? 'var(--t-success)' : 'var(--t-warn)' }} />
            <div className="min-w-0 flex-1">
              {syncOffset !== 0 ? (
                <div className="space-y-0.5">
                  <p className="font-semibold text-white">
                    Timelines Aligned {syncPoint?.method ? `via ${syncPoint.method}` : ''}
                  </p>
                  <p className="text-white/50 text-[10px]">
                    {syncPoint?.label || (
                      syncPoint?.source === 'manual' 
                        ? `Offset tuned manually to ${syncOffset.toFixed(2)}s.`
                        : `Timeline offset shifted by ${syncOffset.toFixed(2)} seconds.`
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="font-semibold" style={{ color: 'var(--t-warn)' }}>Unsynced (Default 0.0s)</p>
                  <p className="text-white/50 text-[10px]">
                    Timelines match raw start points. Use the tools below to match video playhead to telemetry peaks.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Confirm alignment — makes a correct 0.0s offset a valid "done" state
            and advances to Design. */}
        <div className="flex gap-2">
          <Button
            variant={syncConfirmed ? 'outline' : 'primary'}
            size="sm"
            className={cn('flex-1 gap-1.5', syncConfirmed && 'border-white/15 text-white/70')}
            onClick={() => { setSyncConfirmed(true); setStep('design'); }}
          >
            <Check className="w-3.5 h-3.5" />
            {syncConfirmed ? 'Alignment Confirmed — Continue' : 'Confirm Alignment'}
          </Button>
        </div>

        <Tabs value={syncPanelTab} onValueChange={(v) => setSyncPanelTab(v as typeof syncPanelTab)}>
          <TabsList className="w-full bg-white/5 p-1 rounded-lg border border-white/5">
            <TabsTrigger 
              value="offset" 
              className="flex-1 text-xs data-[state=active]:!bg-[var(--t-primary)]/15 data-[state=active]:!text-[var(--t-primary)] data-[state=active]:!border-[var(--t-primary)]/25 border border-transparent font-semibold cursor-pointer"
            >
              Offset Slider
            </TabsTrigger>
            <TabsTrigger 
              value="point" 
              className="flex-1 text-xs data-[state=active]:!bg-[var(--t-primary)]/15 data-[state=active]:!text-[var(--t-primary)] data-[state=active]:!border-[var(--t-primary)]/25 border border-transparent font-semibold cursor-pointer"
            >
              Point Sync
            </TabsTrigger>
            <TabsTrigger 
              value="auto" 
              className="flex-1 text-xs data-[state=active]:!bg-[var(--t-primary)]/15 data-[state=active]:!text-[var(--t-primary)] data-[state=active]:!border-[var(--t-primary)]/25 border border-transparent font-semibold cursor-pointer"
            >
              Auto-Detect
            </TabsTrigger>
          </TabsList>

          <TabsContent value="offset" className="mt-4 animate-slide-in-right">
            <OffsetSlider />
          </TabsContent>

          <TabsContent value="point" className="mt-4 animate-slide-in-right">
            <PointSyncTool videoRef={videoRef} />
          </TabsContent>

          <TabsContent value="auto" className="mt-4 animate-slide-in-right">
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
            onClick={() => toggleTrimMode(videoRef.current)}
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
