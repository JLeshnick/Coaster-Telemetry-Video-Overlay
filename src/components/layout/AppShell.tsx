import { useRef, useState } from 'react';
import { ChevronRight, Settings, Download, Map, ChevronDown, ChevronUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { Header } from './Header';
import { StatusBar } from './StatusBar';
import { StartScreen } from '@/components/upload/StartScreen';
import { UploadPanel } from '@/components/upload/UploadPanel';
import { WizardSidebar } from '@/components/layout/WizardSidebar';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { PlaybackControls } from '@/components/player/PlaybackControls';
import { SyncPanel } from '@/components/sync/SyncPanel';
import { TelemetryTimeline } from '@/components/charts/TelemetryTimeline';
import { TrackControls } from '@/components/track/TrackControls';
import { HUDConfigPanel } from '@/components/config/HUDConfigPanel';
import { lazy, Suspense } from 'react';

const ExportPanel = lazy(() => import('@/components/config/ExportPanel').then(m => ({ default: m.ExportPanel })));

import { useUIStore, CHART_HEIGHT_PX } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { step, setStep, rightPanelTab, setRightPanelTab, chartHeight } = useUIStore();
  const isReady = useTelemetryStore((s) => s.isReady);
  const trackPoints = useTelemetryStore((s) => s.trackPoints);
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackModalOpen, setTrackModalOpen] = useState(false);

  useKeyboardShortcuts({ videoRef, enabled: step === 'design' || step === 'export' || step === 'sync' });

  return (
    <TooltipProvider>
      <div
        className="flex flex-col h-screen overflow-hidden"
        style={{ background: 'var(--t-bg)', color: 'var(--t-text)' }}
      >
        {step !== 'start' && <Header />}

        <div className="flex-1 flex overflow-hidden">
          {/* === START STEP === */}
          {step === 'start' && (
            <StartScreen />
          )}

          {step !== 'start' && (
            <>
              <WizardSidebar />
              
              <div className="flex-1 flex overflow-hidden">
                {/* === UPLOAD STEP === */}
                {step === 'upload' && (
                  <div className="flex-1 overflow-y-auto">
                    <UploadPanel />
                  </div>
                )}

                {/* === SYNC / DESIGN / EXPORT STEPS === */}
                {(step === 'sync' || step === 'design' || step === 'export') && (
                  <div className="flex-1 flex overflow-hidden">

                    {/* Left panel for Sync only */}
                    {step === 'sync' && (
                      <div className="w-[400px] shrink-0 border-r border-white/10 flex flex-col bg-black/20">
                        <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-white/5">
                          <h2 className="text-sm font-semibold text-white/80">Sync Telemetry</h2>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="gap-1 text-xs hover:opacity-80"
                            style={{ color: 'var(--t-primary)' }}
                            onClick={() => setStep('design')}
                          >
                            Next <ChevronRight className="w-3 h-3" />
                          </Button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-4 py-4">
                          <SyncPanel videoRef={videoRef} />
                        </div>
                      </div>
                    )}

                    {/* Center: scrollable column — video, chart, track */}
                    <div className="flex-1 overflow-y-auto min-w-0" style={{ background: 'var(--t-bg)' }}>
                      <div className="flex flex-col">
                        {/* Video + controls */}
                        <div className="p-3">
                          <div className="max-w-4xl mx-auto">
                            <VideoPlayer videoRef={videoRef} showHUD={step === 'design' || step === 'export'} />
                            <PlaybackControls videoRef={videoRef} />
                          </div>
                        </div>

                        {/* Telemetry chart */}
                        {isReady && (
                          <div
                            className="shrink-0 border-t border-white/10 bg-black/30 px-3 py-2"
                            style={{ height: CHART_HEIGHT_PX[chartHeight] + 36 }}
                          >
                            <TelemetryTimeline />
                          </div>
                        )}

                        {/* 3D Track map */}
                        {isReady && (
                          <div className="shrink-0 border-t border-white/10">
                            <button
                              className="w-full flex items-center justify-between px-3 py-2 bg-black/20 hover:bg-black/30 transition-colors text-sm text-white/60 hover:text-white/90"
                              onClick={() => setTrackOpen((o) => !o)}
                            >
                              <div className="flex items-center gap-2">
                                <Map className="w-3.5 h-3.5" style={{ color: 'var(--t-secondary)' }} />
                                <span>3D Track Map</span>
                                {trackPoints.length > 0 && (
                                  <span className="text-xs text-white/30">{trackPoints.length} GPS pts</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {trackOpen && trackPoints.length > 0 && (
                                  <button
                                    className="text-xs text-white/40 hover:text-white/80 px-2 py-0.5 rounded border border-white/10 hover:border-white/30 transition-colors"
                                    onClick={(e) => { e.stopPropagation(); setTrackModalOpen(true); }}
                                  >
                                    Expand ↗
                                  </button>
                                )}
                                {trackOpen
                                  ? <ChevronUp className="w-3.5 h-3.5" />
                                  : <ChevronDown className="w-3.5 h-3.5" />}
                              </div>
                            </button>
                            {trackOpen && (
                              <div className="h-80 bg-black/40 px-2 pb-2">
                                <TrackControls videoRef={videoRef} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Config panels (design / export) */}
                    {(step === 'design' || step === 'export') && (
                      <div className="w-[420px] shrink-0 border-l border-white/10 flex flex-col bg-black/20">
                        {step === 'design' && (
                          <div className="flex-1 flex flex-col overflow-hidden">
                            <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
                              <h2 className="text-sm font-semibold text-white/80">HUD Designer</h2>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="gap-1 text-xs hover:opacity-80"
                                style={{ color: 'var(--t-primary)' }}
                                onClick={() => setStep('export')}
                              >
                                Export <ChevronRight className="w-3 h-3" />
                              </Button>
                            </div>
                            <div className="flex-1 overflow-y-auto px-4 py-4">
                              <HUDConfigPanel />
                            </div>
                          </div>
                        )}
                        
                        {step === 'export' && (
                          <div className="flex-1 flex flex-col overflow-hidden">
                            <div className="px-4 py-3 border-b border-white/5">
                              <h2 className="text-sm font-semibold text-white/80">Export Video</h2>
                            </div>
                            <div className="flex-1 overflow-y-auto px-4 py-4">
                              <Suspense fallback={<div className="flex items-center justify-center text-white/30 text-sm h-40">Loading Export Tools...</div>}>
                                <ExportPanel videoRef={videoRef} />
                              </Suspense>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {step !== 'start' && <StatusBar />}

        <Dialog open={trackModalOpen} onOpenChange={(open) => !open && setTrackModalOpen(false)}>
          <DialogContent className="fixed inset-0 z-50 flex flex-col w-full max-w-none rounded-none border-none p-0" style={{ background: 'var(--t-bg)' }} showCloseButton={false}>
            <DialogHeader className="flex flex-row items-center justify-between px-4 py-3 border-b border-white/10 shrink-0 sm:text-left">
              <DialogTitle className="flex items-center gap-2 text-white font-semibold text-base">
                <Map className="w-4 h-4" style={{ color: 'var(--t-secondary)' }} />
                <span>3D Track Map</span>
                {trackPoints.length > 0 && (
                  <span className="text-xs text-white/30 font-normal">{trackPoints.length} GPS points</span>
                )}
              </DialogTitle>
              <Button
                variant="ghost" size="sm"
                className="text-white/60 hover:text-white gap-1 h-8 px-2"
                onClick={() => setTrackModalOpen(false)}
              >
                <X className="w-4 h-4" /> Close
              </Button>
            </DialogHeader>
            <div className="flex-1 min-h-0 p-2">
              <TrackControls fullHeight videoRef={videoRef} />
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
