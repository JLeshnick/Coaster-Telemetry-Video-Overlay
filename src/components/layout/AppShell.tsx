import { useRef } from 'react';
import { ChevronRight, Settings, BarChart2, Download, Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

import { Header } from './Header';
import { StatusBar } from './StatusBar';
import { UploadPanel } from '@/components/upload/UploadPanel';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { PlaybackControls } from '@/components/player/PlaybackControls';
import { SyncPanel } from '@/components/sync/SyncPanel';
import { TelemetryTimeline } from '@/components/charts/TelemetryTimeline';
import { TrackControls } from '@/components/track/TrackControls';
import { HUDConfigPanel } from '@/components/config/HUDConfigPanel';
import { ExportPanel } from '@/components/config/ExportPanel';

import { useUIStore, CHART_HEIGHT_PX } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { step, setStep, rightPanelTab, setRightPanelTab, chartHeight } = useUIStore();
  const isReady = useTelemetryStore((s) => s.isReady);

  useKeyboardShortcuts({ videoRef, enabled: step === 'play' || step === 'sync' });

  return (
    <TooltipProvider>
      <div className="flex flex-col h-screen bg-[#080810] text-white overflow-hidden">
        <Header />

        <div className="flex-1 flex overflow-hidden">
          {/* === UPLOAD STEP === */}
          {step === 'upload' && (
            <div className="flex-1 overflow-y-auto">
              <UploadPanel />
            </div>
          )}

          {/* === SYNC + PLAY STEPS === */}
          {(step === 'sync' || step === 'play') && (
            <div className="flex-1 flex overflow-hidden">
              {/* Left: Sync panel (only in sync step) */}
              {step === 'sync' && (
                <div className="w-80 shrink-0 border-r border-white/10 flex flex-col">
                  <div className="flex items-center justify-between px-4 pt-4 pb-2">
                    <h2 className="text-sm font-semibold text-white/80">Sync Telemetry</h2>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1 text-xs hover:opacity-80"
                    style={{ color: 'var(--t-primary)' }}
                      onClick={() => setStep('play')}
                    >
                      Done <ChevronRight className="w-3 h-3" />
                    </Button>
                  </div>
                  <ScrollArea className="flex-1 px-4 pb-4">
                    <SyncPanel videoRef={videoRef} />
                  </ScrollArea>
                </div>
              )}

              {/* Center: Video + chart */}
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Video area */}
                <div className="flex-1 p-4 flex items-start justify-center overflow-hidden">
                  <div className="w-full max-w-4xl">
                    <VideoPlayer videoRef={videoRef} />
                    <PlaybackControls videoRef={videoRef} />
                  </div>
                </div>

                {/* Chart */}
                {isReady && (
                  <div className="shrink-0 border-t border-white/10 bg-black/30 px-4 py-2" style={{ height: CHART_HEIGHT_PX[chartHeight] + 36 }}>
                    <TelemetryTimeline />
                  </div>
                )}
              </div>

              {/* Right: Config panels (only in play step) */}
              {step === 'play' && (
                <div className="w-72 shrink-0 border-l border-white/10 flex flex-col">
                  <div className="flex items-center justify-between px-3 pt-3 pb-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-white/40 hover:text-white text-xs gap-1 px-2"
                      onClick={() => setStep('sync')}
                    >
                      ← Re-sync
                    </Button>
                  </div>
                  <Tabs
                    value={rightPanelTab}
                    onValueChange={(v) => setRightPanelTab(v as typeof rightPanelTab)}
                    className="flex-1 flex flex-col overflow-hidden"
                  >
                    <TabsList className="mx-3 mb-1 bg-white/5 shrink-0">
                      <TabsTrigger value="hud" className="flex-1 text-xs gap-1">
                        <Settings className="w-3 h-3" /> HUD
                      </TabsTrigger>
                      <TabsTrigger value="track" className="flex-1 text-xs gap-1">
                        <Route className="w-3 h-3" /> Track
                      </TabsTrigger>
                      <TabsTrigger value="export" className="flex-1 text-xs gap-1">
                        <Download className="w-3 h-3" /> Export
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="hud" className="flex-1 overflow-hidden mt-0">
                      <ScrollArea className="h-full px-3 pb-4">
                        <HUDConfigPanel />
                      </ScrollArea>
                    </TabsContent>

                    <TabsContent value="track" className="flex-1 overflow-hidden mt-0">
                      <ScrollArea className="h-full px-3 pb-4">
                        <TrackControls />
                      </ScrollArea>
                    </TabsContent>

                    <TabsContent value="export" className="flex-1 overflow-hidden mt-0">
                      <ScrollArea className="h-full px-3 pb-4">
                        <ExportPanel videoRef={videoRef} />
                      </ScrollArea>
                    </TabsContent>
                  </Tabs>
                </div>
              )}
            </div>
          )}
        </div>

        <StatusBar />
      </div>
    </TooltipProvider>
  );
}
