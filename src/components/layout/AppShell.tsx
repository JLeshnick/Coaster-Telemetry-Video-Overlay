import { useRef, useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { Map, X, BarChart2 } from 'lucide-react';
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
import { HUDConfigPanel } from '@/components/config/HUDConfigPanel';
import { TrackControls } from '@/components/track/TrackControls';

const ExportPanel = lazy(() =>
  import('@/components/config/ExportPanel').then((m) => ({ default: m.ExportPanel }))
);

const TelemetryTimeline = lazy(() =>
  import('@/components/charts/TelemetryTimeline').then((m) => ({ default: m.TelemetryTimeline }))
);

import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

type DataPanelTab = 'telemetry' | 'track';

const PILL_BAR_H = 28;
const MIN_PANEL_H = 100;
const MAX_PANEL_H = 480;
const DEFAULT_PANEL_H = 200;

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const dataPanelRef = useRef<HTMLDivElement>(null);

  const {
    step,
    isChartCollapsed,
    dataPanelHeight,
    sidebarWidth,
    setIsChartCollapsed,
    setDataPanelHeight,
    setSidebarWidth,
    showTrimOverlay,
    setShowTrimOverlay,
    setIsResizing,
  } = useUIStore();

  const isReady = useTelemetryStore((s) => s.isReady);
  const trackPoints = useTelemetryStore((s) => s.trackPoints);
  const videoFile = useProjectStore((s) => s.videoFile);

  const [dataPanelTab, setDataPanelTab] = useState<DataPanelTab>('telemetry');
  const [expandedView, setExpandedView] = useState<'telemetry' | 'track' | null>(null);
  const [slideDirection, setSlideDirection] = useState<'left' | 'right'>('right');

  const handleTabChange = (tab: DataPanelTab) => {
    if (tab !== dataPanelTab) {
      setSlideDirection(tab === 'track' ? 'right' : 'left');
      setDataPanelTab(tab);
    }
  };

  const handleExpandedViewChange = (view: 'telemetry' | 'track') => {
    if (view !== expandedView) {
      setSlideDirection(view === 'track' ? 'right' : 'left');
      setExpandedView(view);
    }
  };

  useEffect(() => {
    if (dataPanelRef.current) {
      const initialH = dataPanelHeight || DEFAULT_PANEL_H;
      dataPanelRef.current.style.setProperty('--data-panel-height', `${initialH}px`);
    }
  }, [dataPanelHeight]);

  useKeyboardShortcuts({
    videoRef,
    enabled: step === 'design' || step === 'export' || step === 'sync',
  });

  // Drag to resize bottom data tray
  const onPanelDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      document.body.classList.add('is-resizing');
      setIsResizing(true);
      const startY = e.clientY;

      const currentH = dataPanelRef.current
        ? parseInt(
            dataPanelRef.current.style.getPropertyValue('--data-panel-height') || `${DEFAULT_PANEL_H}`,
            10
          )
        : dataPanelHeight || DEFAULT_PANEL_H;

      const onMove = (me: PointerEvent) => {
        const delta = startY - me.clientY;
        const newHeight = Math.max(MIN_PANEL_H, Math.min(MAX_PANEL_H, currentH + delta));
        if (dataPanelRef.current) {
          dataPanelRef.current.style.setProperty('--data-panel-height', `${newHeight}px`);
        }
      };

      const onUp = (me: PointerEvent) => {
        document.body.classList.remove('is-resizing');
        setIsResizing(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const delta = startY - me.clientY;
        const finalHeight = Math.max(MIN_PANEL_H, Math.min(MAX_PANEL_H, currentH + delta));
        setDataPanelHeight(finalHeight);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [dataPanelHeight, setDataPanelHeight, setIsResizing]
  );

  // Drag to resize right sidebar
  const onSidebarDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      document.body.classList.add('is-resizing');
      setIsResizing(true);
      const startX = e.clientX;
      const initialW = sidebarWidth || 420;

      const onMove = (me: PointerEvent) => {
        const delta = startX - me.clientX;
        const newW = Math.max(340, Math.min(640, initialW + delta));
        setSidebarWidth(newW);
      };

      const onUp = () => {
        document.body.classList.remove('is-resizing');
        setIsResizing(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [sidebarWidth, setSidebarWidth, setIsResizing]
  );

  return (
    <TooltipProvider>
      <div
        className="flex flex-col h-screen w-screen overflow-hidden select-none"
        style={{ background: 'var(--t-bg)', color: 'var(--t-text)' }}
      >
        {/* Top Header Bar */}
        <Header />

        {/* ── STAGE 1: START SCREEN ── */}
        {step === 'start' && <StartScreen />}

        {/* ── STAGE 2: FULL UPLOAD WIZARD ── */}
        {step === 'upload' && (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col justify-center items-center">
            <div className="w-full max-w-2xl bg-[var(--t-card)] border border-[var(--t-border)] rounded-2xl p-6 shadow-xl">
              <UploadPanel />
            </div>
          </div>
        )}

        {/* ── STAGE 3, 4, 5: EDITING STUDIO WORKSPACE (Sync, Design, Export) ── */}
        {step !== 'start' && step !== 'upload' && (
          <div className="flex-1 flex overflow-hidden min-h-0 relative">
            
            {/* Center Canvas / Video Player Viewport */}
            <main
              className="flex-1 overflow-hidden min-w-0 flex flex-col relative"
              style={{ backgroundColor: 'var(--t-bg-alt)' }}
            >
              {/* Video Player Main Viewport */}
              <div className="flex-1 min-h-0 flex flex-col justify-center items-center p-3 sm:p-4 overflow-hidden relative">
                <div className="max-w-5xl w-full flex-1 min-h-0 flex flex-col justify-center items-center">
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center relative">
                    <VideoPlayer
                      videoRef={videoRef}
                      showHUD={step === 'design' || step === 'export'}
                      interactive={step === 'design'}
                      hudMode={step === 'sync' ? 'sync' : 'design'}
                    />
                  </div>

                  {/* Playback Controls Bar */}
                  {videoFile && (
                    <div className="w-full shrink-0 pt-2 z-20">
                      <PlaybackControls videoRef={videoRef} />
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Collapsible Telemetry Data Tray */}
              {isReady && (
                <div
                  ref={dataPanelRef}
                  className="shrink-0 border-t flex flex-col z-20"
                  style={{
                    borderColor: 'var(--t-border)',
                    backgroundColor: 'var(--t-bg)',
                  }}
                >
                  {/* Drag-to-resize handle */}
                  <div
                    className="h-1.5 cursor-row-resize hover:bg-[var(--t-primary)]/40 active:bg-[var(--t-primary)]/70 transition-colors"
                    onPointerDown={isChartCollapsed ? undefined : onPanelDragStart}
                    style={{ cursor: isChartCollapsed ? 'default' : 'row-resize' }}
                  />

                  {/* Header Tray Bar */}
                  <div
                    className="relative flex items-center px-3 border-b shrink-0"
                    style={{
                      height: PILL_BAR_H,
                      borderColor: 'var(--t-border)',
                      backgroundColor: 'var(--t-bg-alt)',
                    }}
                  >
                    <div className="flex-1 z-10">
                      {!isChartCollapsed && (
                        <div className="flex items-center bg-[var(--t-panel)] rounded-full p-0.5 border border-[var(--t-border)] gap-0.5 w-fit">
                          <button
                            onClick={() => handleTabChange('telemetry')}
                            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                              dataPanelTab === 'telemetry'
                                ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                                : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                            }`}
                          >
                            <BarChart2 className="w-3 h-3" />
                            Telemetry
                          </button>
                          <button
                            onClick={() => handleTabChange('track')}
                            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                              dataPanelTab === 'track'
                                ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                                : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                            }`}
                          >
                            <Map className="w-3 h-3" />
                            Track Map
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                      <button
                        className="pointer-events-auto flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[var(--t-card)] border border-[var(--t-border)] text-[10px] font-semibold text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all select-none cursor-pointer"
                        onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                      >
                        {isChartCollapsed ? '▲ Show Data' : '▼ Hide Data'}
                      </button>
                    </div>

                    <div className="flex-1 flex justify-end items-center z-10 gap-2">
                      {!isChartCollapsed && dataPanelTab === 'telemetry' && trackPoints.length > 0 && (
                        <button
                          className={`text-[10px] px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                            showTrimOverlay
                              ? 'border-[var(--t-primary)]/35 text-[var(--t-primary)] bg-[var(--t-primary)]/10 hover:bg-[var(--t-primary)]/20'
                              : 'border-[var(--t-border)] text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                          }`}
                          onClick={() => setShowTrimOverlay(!showTrimOverlay)}
                        >
                          {showTrimOverlay ? 'Hide Trim Blur' : 'Show Trim Blur'}
                        </button>
                      )}
                      {!isChartCollapsed && trackPoints.length > 0 && (
                        <button
                          className="text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-text)] px-2 py-0.5 rounded border border-[var(--t-border)] hover:bg-[var(--t-btn-hover)] transition-colors cursor-pointer"
                          onClick={() => setExpandedView(dataPanelTab)}
                        >
                          Expand ↗
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Collapsible Content */}
                  <div
                    className="overflow-hidden relative shrink-0 flex flex-col transition-all duration-200"
                    style={{ height: isChartCollapsed ? 0 : 'var(--data-panel-height, 200px)' }}
                  >
                    <div
                      key={dataPanelTab}
                      className={`flex-1 min-h-0 ${
                        slideDirection === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'
                      }`}
                    >
                      {dataPanelTab === 'telemetry' ? (
                        <div className="w-full h-full flex flex-col px-3 pb-2">
                          <Suspense
                            fallback={
                              <div className="flex items-center justify-center h-full text-[var(--t-text-muted)] text-sm">
                                Loading chart…
                              </div>
                            }
                          >
                            <TelemetryTimeline />
                          </Suspense>
                        </div>
                      ) : (
                        <div className="w-full h-full px-2 pb-2 pt-1">
                          <TrackControls videoRef={videoRef} fullHeight />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </main>

            {/* Drag Handle to Resize Sidebar */}
            <div
              className="w-1 cursor-col-resize hover:bg-[var(--t-primary)]/40 active:bg-[var(--t-primary)]/70 transition-colors z-30"
              onPointerDown={onSidebarDragStart}
            />

            {/* Right Contextual Step Sidebar (Sync, Design, or Export) */}
            <aside
              className="h-full flex flex-col border-l overflow-y-auto overflow-x-hidden p-4 z-20"
              style={{
                width: `${sidebarWidth || 420}px`,
                minWidth: '340px',
                maxWidth: '640px',
                backgroundColor: 'var(--t-bg)',
                borderColor: 'var(--t-border)',
              }}
            >
              {step === 'sync' && <SyncPanel videoRef={videoRef} />}
              {step === 'design' && <HUDConfigPanel />}
              {step === 'export' && (
                <Suspense fallback={<div className="flex items-center justify-center text-[var(--t-text-muted)] text-sm h-40">Loading Export Tools...</div>}>
                  <ExportPanel videoRef={videoRef} />
                </Suspense>
              )}
            </aside>
          </div>
        )}

        {/* Global Telemetry Metrics Status Bar */}
        {step !== 'start' && <StatusBar />}

        {/* Expanded Visualization Modal */}
        <Dialog open={expandedView !== null} onOpenChange={(open) => !open && setExpandedView(null)}>
          <DialogContent
            className="w-[90vw] max-w-[90vw] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden shadow-2xl rounded-xl z-50"
            style={{
              backgroundColor: 'var(--t-bg)',
              borderColor: 'var(--t-border)',
              color: 'var(--t-text)',
            }}
            showCloseButton={false}
          >
            <DialogHeader
              className="flex flex-row items-center justify-between px-4 py-3 border-b shrink-0 sm:text-left"
              style={{
                borderColor: 'var(--t-border)',
                backgroundColor: 'var(--t-card)',
              }}
            >
              <div className="flex items-center gap-4 z-10">
                <DialogTitle className="flex items-center gap-2 font-semibold text-sm" style={{ color: 'var(--t-text)' }}>
                  <span>Expanded View:</span>
                </DialogTitle>
                <div className="flex items-center bg-[var(--t-panel)] rounded-full p-0.5 border border-[var(--t-border)] gap-0.5 w-fit">
                  <button
                    onClick={() => handleExpandedViewChange('telemetry')}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                      expandedView === 'telemetry'
                        ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                        : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                    }`}
                  >
                    <BarChart2 className="w-3 h-3" />
                    Telemetry
                  </button>
                  <button
                    onClick={() => handleExpandedViewChange('track')}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                      expandedView === 'track'
                        ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold'
                        : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                    }`}
                  >
                    <Map className="w-3 h-3" />
                    Track Map
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3 z-10">
                {expandedView === 'telemetry' && (
                  <button
                    className={`text-[10px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                      showTrimOverlay
                        ? 'border-[var(--t-primary)]/35 text-[var(--t-primary)] bg-[var(--t-primary)]/10 hover:bg-[var(--t-primary)]/20'
                        : 'border-[var(--t-border)] text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                    }`}
                    onClick={() => setShowTrimOverlay(!showTrimOverlay)}
                  >
                    {showTrimOverlay ? 'Hide Trim Blur' : 'Show Trim Blur'}
                  </button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1 h-8 px-2 cursor-pointer border border-transparent hover:border-[var(--t-border)]"
                  style={{ color: 'var(--t-text-muted)' }}
                  onClick={() => setExpandedView(null)}
                >
                  <X className="w-4 h-4" /> Close
                </Button>
              </div>
            </DialogHeader>
            <div className="flex-1 min-h-0 relative flex flex-col" style={{ backgroundColor: 'var(--t-bg)' }}>
              <div
                key={expandedView}
                className={`flex-1 min-h-0 p-4 flex flex-col ${
                  slideDirection === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'
                }`}
              >
                {expandedView === 'track' ? (
                  <TrackControls fullHeight videoRef={videoRef} />
                ) : (
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center h-full text-[var(--t-text-muted)] text-sm">
                        Loading chart…
                      </div>
                    }
                  >
                    <TelemetryTimeline />
                  </Suspense>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
