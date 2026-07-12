import { useRef, useState, useEffect, useCallback } from 'react';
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
import { TrackControls } from '@/components/track/TrackControls';
import { HUDConfigPanel } from '@/components/config/HUDConfigPanel';
import { lazy, Suspense } from 'react';

const TelemetryTimeline = lazy(() => import('@/components/charts/TelemetryTimeline').then(m => ({ default: m.TelemetryTimeline })));
const ExportPanel = lazy(() => import('@/components/config/ExportPanel').then(m => ({ default: m.ExportPanel })));

import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

type DataPanelTab = 'telemetry' | 'track';

const PILL_BAR_H = 28;
const MIN_PANEL_H = 100;
const MAX_PANEL_H = 480;
const DEFAULT_PANEL_H = 200;

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const dataPanelRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  const {
    step, isChartCollapsed, sidebarWidth,
    dataPanelHeight, setIsChartCollapsed, setSidebarWidth, setDataPanelHeight,
    showTrimOverlay, setShowTrimOverlay, setIsResizing
  } = useUIStore();

  const isReady = useTelemetryStore((s) => s.isReady);
  const trackPoints = useTelemetryStore((s) => s.trackPoints);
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

  const [stepDirection, setStepDirection] = useState<'left' | 'right'>('right');
  const [prevStep, setPrevStep] = useState(step);

  useEffect(() => {
    if (step !== prevStep) {
      const order: Record<string, number> = { start: 0, upload: 1, sync: 2, design: 3, export: 4 };
      const currentIdx = order[step] ?? 0;
      const prevIdx = order[prevStep] ?? 0;
      setStepDirection(currentIdx > prevIdx ? 'right' : 'left');
      setPrevStep(step);
    }
  }, [step, prevStep]);

  // Initialize CSS variable for data panel height
  useEffect(() => {
    if (dataPanelRef.current) {
      const initialH = dataPanelHeight || DEFAULT_PANEL_H;
      dataPanelRef.current.style.setProperty('--data-panel-height', `${initialH}px`);
    }
  }, [dataPanelHeight]);

  // ─── Keyboard shortcuts ───────────────────────────────────────────────────
  useKeyboardShortcuts({ videoRef, enabled: step === 'design' || step === 'export' || step === 'sync' });

  // ─── Drag to resize data panel ───────────────────────────────────────────
  const onPanelDragStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    document.body.classList.add('is-resizing');
    setIsResizing(true);
    const startY = e.clientY;
    
    // Read the current height directly from the CSS variable to avoid React state reads
    const currentH = dataPanelRef.current 
      ? parseInt(dataPanelRef.current.style.getPropertyValue('--data-panel-height') || `${DEFAULT_PANEL_H}`, 10)
      : (dataPanelHeight || DEFAULT_PANEL_H);

    const onMove = (me: PointerEvent) => {
      // Dragging UP increases height (delta is positive)
      const delta = startY - me.clientY;
      const newHeight = Math.max(MIN_PANEL_H, Math.min(MAX_PANEL_H, currentH + delta));
      
      // Update DOM style directly for 60fps buttery smooth performance (bypasses React renders during drag!)
      if (dataPanelRef.current) {
        dataPanelRef.current.style.setProperty('--data-panel-height', `${newHeight}px`);
      }
    };
    
    const onUp = (me: PointerEvent) => {
      document.body.classList.remove('is-resizing');
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      
      // Save the final height back to Zustand once dragging is finished
      const delta = startY - me.clientY;
      const finalHeight = Math.max(MIN_PANEL_H, Math.min(MAX_PANEL_H, currentH + delta));
      setDataPanelHeight(finalHeight);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [dataPanelHeight, setDataPanelHeight, setIsResizing]);

  return (
    <TooltipProvider>
      <div
        className="flex flex-col h-screen overflow-hidden"
        style={{ background: 'var(--t-bg)', color: 'var(--t-text)' }}
      >
        {step !== 'start' && <Header />}

        {/* ── Main content view area (always 100% opaque, background is stable) ── */}
        <div className="flex-1 flex overflow-hidden">
          {/* === START STEP === */}
          {step === 'start' && (
            <div className="flex-1 flex overflow-hidden animate-fade-in">
              <StartScreen />
            </div>
          )}

          {/* === UPLOAD STEP === */}
          {step === 'upload' && (
            <div className="flex-1 overflow-y-auto scrollbar-none animate-step-in">
              <UploadPanel />
            </div>
          )}

          {/* === WORKSPACE STEPS (SYNC / DESIGN / EXPORT) === */}
          {step !== 'start' && step !== 'upload' && (
            <div className="flex-1 flex overflow-hidden animate-step-in">

              {/* ── Center: video + unified data panel ── */}
              <div
                className="flex-1 overflow-hidden min-w-0 flex flex-col"
                style={{ background: 'var(--t-bg)' }}
              >
                {/* Video area — flex-1, scales perfectly and holds the player */}
                <div
                  className="flex-1 min-h-0 flex flex-col justify-center items-center p-3 overflow-hidden"
                >
                  <div className="max-w-4xl w-full flex-1 min-h-0 flex flex-col justify-center items-center">
                    <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                      <VideoPlayer
                        videoRef={videoRef}
                        showHUD={step === 'design' || step === 'export'}
                        interactive={step === 'design'}
                        hudMode={step === 'sync' ? 'sync' : 'design'}
                      />
                    </div>
                    <div className="w-full shrink-0 pt-2">
                      <PlaybackControls videoRef={videoRef} />
                    </div>
                  </div>
                </div>

                {/* ── Unified data panel ── */}
                {isReady && (
                  <div ref={dataPanelRef} className="shrink-0 border-t border-white/10 flex flex-col">

                    {/* Drag-to-resize handle — top border of the panel */}
                    <div
                      className="h-1.5 cursor-row-resize bg-white/5 hover:bg-[var(--t-primary)]/40 active:bg-[var(--t-primary)]/70 transition-colors"
                      onPointerDown={isChartCollapsed ? undefined : onPanelDragStart}
                      style={{ cursor: isChartCollapsed ? 'default' : 'row-resize' }}
                    />

                    {/* Header bar: tabs LEFT · centered pill · spacer RIGHT */}
                    <div
                      className="relative flex items-center px-3 bg-black/40 border-b border-white/5 shrink-0"
                      style={{ height: PILL_BAR_H }}
                    >
                      {/* Left: tab switcher (only when expanded) */}
                      <div className="flex-1 z-10">
                        {!isChartCollapsed && (
                          <div className="flex items-center bg-[var(--t-bg-alt)] rounded-full p-0.5 border border-[var(--t-border)] gap-0.5 w-fit">
                            <button
                              onClick={() => handleTabChange('telemetry')}
                              className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                                dataPanelTab === 'telemetry'
                                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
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
                                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
                                  : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)]'
                              }`}
                            >
                              <Map className="w-3 h-3" />
                              Track Map
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Center: pill toggle — absolutely centered in the bar */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                        <button
                          className="pointer-events-auto flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[var(--t-bg-alt)] border border-[var(--t-border)] text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-btn-hover)] transition-all select-none cursor-pointer"
                          onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                        >
                          {isChartCollapsed ? '▲ Show Data' : '▼ Hide Data'}
                        </button>
                      </div>

                      {/* Right: expand button for active tab */}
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

                    {/* Collapsible content area — height governed by CSS variable */}
                    <div
                      className="chart-collapse overflow-hidden relative shrink-0"
                      style={{ height: isChartCollapsed ? 0 : 'var(--data-panel-height, 200px)' }}
                    >
                      <div key={dataPanelTab} className={`w-full h-full ${slideDirection === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'}`}>
                        {dataPanelTab === 'telemetry' ? (
                          <div className="px-3 py-2 w-full h-full">
                            <Suspense fallback={<div className="flex items-center justify-center h-full text-white/30 text-sm">Loading chart…</div>}>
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
              </div>

              {/* ── Resizer Handle (horizontal sidebar) ── */}
              <div
                className="w-1 cursor-col-resize hover:bg-[var(--t-primary)]/50 active:bg-[var(--t-primary)] transition-colors shrink-0 z-40 bg-white/5"
                onPointerDown={(e) => {
                  e.preventDefault();
                  document.body.classList.add('is-resizing');
                  setIsResizing(true);
                  const startX = e.clientX;
                  const startW = sidebarRef.current 
                    ? sidebarRef.current.offsetWidth 
                    : sidebarWidth;
                  
                  const onMove = (me: PointerEvent) => {
                    const delta = startX - me.clientX;
                    const newWidth = Math.max(300, Math.min(800, startW + delta));
                    if (sidebarRef.current) {
                      sidebarRef.current.style.width = `${newWidth}px`;
                    }
                  };
                  
                  const onUp = (me: PointerEvent) => {
                    document.body.classList.remove('is-resizing');
                    setIsResizing(false);
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    const delta = startX - me.clientX;
                    const finalWidth = Math.max(300, Math.min(800, startW + delta));
                    setSidebarWidth(finalWidth);
                  };
                  
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              />

              {/* ── Right: Config panels (fades in smoothly on step swap) ── */}
              <div
                ref={sidebarRef}
                className="shrink-0 border-l border-white/10 flex flex-col bg-black/20"
                style={{ width: sidebarWidth }}
              >
                <div key={step} className={`flex-1 flex flex-col overflow-hidden ${stepDirection === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'}`}>
                  {step === 'sync' && (
                    <div className="flex-1 flex flex-col overflow-hidden">
                      <div className="px-4 py-3 border-b border-white/5">
                        <h2 className="text-sm font-semibold text-white/80">Sync Telemetry</h2>
                      </div>
                      <div className="flex-1 overflow-y-auto scrollbar-none px-4 py-4">
                        <SyncPanel videoRef={videoRef} />
                      </div>
                    </div>
                  )}

                  {step === 'design' && (
                    <div className="flex-1 flex flex-col overflow-hidden">
                      <div className="px-4 py-3 border-b border-white/5">
                        <h2 className="text-sm font-semibold text-white/80">HUD Designer</h2>
                      </div>
                      <div className="flex-1 overflow-y-auto scrollbar-none px-4 py-4">
                        <HUDConfigPanel />
                      </div>
                    </div>
                  )}

                  {step === 'export' && (
                    <div className="flex-1 flex flex-col overflow-hidden">
                      <div className="px-4 py-3 border-b border-white/5">
                        <h2 className="text-sm font-semibold text-white/80">Export Video</h2>
                      </div>
                      <div className="flex-1 overflow-y-auto scrollbar-none px-4 py-4">
                        <Suspense fallback={<div className="flex items-center justify-center text-white/30 text-sm h-40">Loading Export Tools...</div>}>
                          <ExportPanel videoRef={videoRef} />
                        </Suspense>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {step !== 'start' && <StatusBar />}

        {/* Expanded Visualization Modal */}
        <Dialog open={expandedView !== null} onOpenChange={(open) => !open && setExpandedView(null)}>
          <DialogContent
            className="bg-[var(--t-bg)] border border-[var(--t-border-card)] text-white w-[90vw] max-w-[90vw] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden shadow-2xl rounded-xl z-50"
            showCloseButton={false}
          >
            <DialogHeader className="flex flex-row items-center justify-between px-4 py-3 border-b border-[var(--t-border)] bg-[var(--t-card)] shrink-0 sm:text-left">
              <div className="flex items-center gap-4 z-10">
                <DialogTitle className="flex items-center gap-2 text-[var(--t-text)] font-semibold text-sm">
                  <span>Expanded View:</span>
                </DialogTitle>
                <div className="flex items-center bg-[var(--t-bg-alt)] rounded-full p-0.5 border border-[var(--t-border)] gap-0.5 w-fit">
                  <button
                    onClick={() => handleExpandedViewChange('telemetry')}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all border cursor-pointer ${
                      expandedView === 'telemetry'
                        ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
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
                        ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25'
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
                  variant="ghost" size="sm"
                  className="text-[var(--t-text-muted)] hover:text-[var(--t-text)] gap-1 h-8 px-2 cursor-pointer border border-transparent hover:border-[var(--t-border)]"
                  onClick={() => setExpandedView(null)}
                >
                  <X className="w-4 h-4" /> Close
                </Button>
              </div>
            </DialogHeader>
            <div className="flex-1 min-h-0 bg-[var(--t-bg)] relative">
              <div key={expandedView} className={`w-full h-full p-4 ${slideDirection === 'right' ? 'animate-slide-in-right' : 'animate-slide-in-left'}`}>
                {expandedView === 'track' ? (
                  <TrackControls fullHeight videoRef={videoRef} />
                ) : (
                  <Suspense fallback={<div className="flex items-center justify-center h-full text-[var(--t-text-muted)] text-sm">Loading chart…</div>}>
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
