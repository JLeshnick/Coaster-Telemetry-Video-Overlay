import { useRef, useState } from 'react';
import { Map, ChevronDown, ChevronUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { Header } from './Header';
import { StatusBar } from './StatusBar';
import { StartScreen } from '@/components/upload/StartScreen';
import { UploadPanel } from '@/components/upload/UploadPanel';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { PlaybackControls } from '@/components/player/PlaybackControls';
import { SyncPanel } from '@/components/sync/SyncPanel';
import { TrackControls } from '@/components/track/TrackControls';
import { HUDConfigPanel } from '@/components/config/HUDConfigPanel';
import { lazy, Suspense } from 'react';

// Lazy-load recharts-heavy timeline + ffmpeg-heavy export so neither lands in the entry chunk.
const TelemetryTimeline = lazy(() => import('@/components/charts/TelemetryTimeline').then(m => ({ default: m.TelemetryTimeline })));
const ExportPanel = lazy(() => import('@/components/config/ExportPanel').then(m => ({ default: m.ExportPanel })));

import { useUIStore, CHART_HEIGHT_PX } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { step, chartHeight, isChartCollapsed, sidebarWidth, setIsChartCollapsed, setSidebarWidth } = useUIStore();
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

                    {/* Center: scrollable column — video, chart, track */}
                    <div className="flex-1 overflow-y-auto min-w-0" style={{ background: 'var(--t-bg)' }}>
                      <div className="flex flex-col">
                        {/* Video + controls */}
                        <div className="p-3">
                          <div className="max-w-4xl mx-auto">
                            <VideoPlayer videoRef={videoRef} showHUD={step === 'design' || step === 'export'} interactive={step === 'design'} hudMode={step === 'sync' ? 'sync' : 'design'} />
                            <PlaybackControls videoRef={videoRef} />
                          </div>
                        </div>

                        {/* Telemetry chart */}
                        {isReady && (
                          <div
                            className="shrink-0 border-t border-white/10 bg-black/30 relative"
                            style={{ height: isChartCollapsed ? 0 : CHART_HEIGHT_PX[chartHeight] + 36 }}
                          >
                            <button
                              className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-black/60 hover:bg-black/80 border border-white/10 rounded-full text-[10px] text-white/50 hover:text-white/80 transition-colors z-30"
                              onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                            >
                              {isChartCollapsed ? 'Show Telemetry' : 'Hide Telemetry'}
                            </button>

                            {!isChartCollapsed && (
                              <div className="px-3 py-2 w-full h-full">
                                <Suspense fallback={<div className="flex items-center justify-center h-full text-white/30 text-sm">Loading chart…</div>}>
                                  <TelemetryTimeline />
                                </Suspense>
                              </div>
                            )}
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

                    {/* Resizer Handle */}
                    <div
                      className="w-1 cursor-col-resize hover:bg-[var(--t-primary)]/50 active:bg-[var(--t-primary)] transition-colors shrink-0 z-40 bg-white/5"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        const startX = e.clientX;
                        const startW = sidebarWidth;
                        const onMove = (me: PointerEvent) => {
                          const delta = startX - me.clientX;
                          setSidebarWidth(Math.max(300, Math.min(800, startW + delta)));
                        };
                        const onUp = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                      }}
                    />

                    {/* Right: Config panels (sync / design / export) */}
                    <div className="shrink-0 border-l border-white/10 flex flex-col bg-black/20" style={{ width: sidebarWidth }}>
                      {step === 'sync' && (
                        <div className="flex-1 flex flex-col overflow-hidden">
                          <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-white/80">Sync Telemetry</h2>
                          </div>
                          <div className="flex-1 overflow-y-auto px-4 py-4">
                            <SyncPanel videoRef={videoRef} />
                          </div>
                        </div>
                      )}

                      {step === 'design' && (
                        <div className="flex-1 flex flex-col overflow-hidden">
                          <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-white/80">HUD Designer</h2>
                          </div>
                          <div className="flex-1 overflow-y-auto px-4 py-4">
                            <HUDConfigPanel />
                          </div>
                        </div>
                      )}

                      {step === 'export' && (
                        <div className="flex-1 flex flex-col overflow-hidden">
                          <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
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
