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
import type { WorkflowStep } from '@/lib/types';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

type DataPanelTab = 'telemetry' | 'track';
type LayoutType = 'start' | 'upload' | 'workspace';

function getLayoutType(s: WorkflowStep): LayoutType {
  if (s === 'start') return 'start';
  if (s === 'upload') return 'upload';
  return 'workspace';
}

const PILL_BAR_H = 28;
const MIN_PANEL_H = 100;
const MAX_PANEL_H = 480;
const DEFAULT_PANEL_H = 200;

export function AppShell() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const {
    step, isChartCollapsed, sidebarWidth,
    dataPanelHeight, setIsChartCollapsed, setSidebarWidth, setDataPanelHeight,
  } = useUIStore();

  const panelH = dataPanelHeight || DEFAULT_PANEL_H;
  const isReady = useTelemetryStore((s) => s.isReady);
  const trackPoints = useTelemetryStore((s) => s.trackPoints);
  const [dataPanelTab, setDataPanelTab] = useState<DataPanelTab>('telemetry');
  const [trackModalOpen, setTrackModalOpen] = useState(false);

  // ─── Smooth step transitions ─────────────────────────────────────────────
  // We ONLY transition when the layout style changes (e.g. upload -> workspace).
  // Navigating between workspace steps (sync, design, export) keeps the video and
  // chart layout 100% static, avoiding any black flash or choppy mounting.
  const [visibleStep, setVisibleStep] = useState(step);
  const [contentOpacity, setContentOpacity] = useState(1);
  const transitionRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number>(0);

  const prevLayoutType = useRef<LayoutType>(getLayoutType(step));

  useEffect(() => {
    const currentLayout = getLayoutType(step);
    const layoutChanged = currentLayout !== prevLayoutType.current;
    prevLayoutType.current = currentLayout;

    if (!layoutChanged) {
      // Instant transition within the same layout group (e.g. sync -> design)
      setVisibleStep(step);
      setContentOpacity(1);
      return;
    }

    // Smooth layout-change transition (e.g. upload -> sync)
    if (transitionRef.current) clearTimeout(transitionRef.current);
    cancelAnimationFrame(rafRef.current);

    setContentOpacity(0);

    transitionRef.current = setTimeout(() => {
      setVisibleStep(step);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = requestAnimationFrame(() => {
          setContentOpacity(1);
        });
      });
    }, 120);

    return () => {
      if (transitionRef.current) clearTimeout(transitionRef.current);
      cancelAnimationFrame(rafRef.current);
    };
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Keyboard shortcuts ───────────────────────────────────────────────────
  useKeyboardShortcuts({ videoRef, enabled: step === 'design' || step === 'export' || step === 'sync' });

  // ─── Drag to resize data panel ───────────────────────────────────────────
  const onPanelDragStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = panelH;

    const onMove = (me: PointerEvent) => {
      // Dragging UP increases height (delta is positive)
      const delta = startY - me.clientY;
      setDataPanelHeight(Math.max(MIN_PANEL_H, Math.min(MAX_PANEL_H, startH + delta)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [panelH, setDataPanelHeight]);

  return (
    <TooltipProvider>
      <div
        className="flex flex-col h-screen overflow-hidden"
        style={{ background: 'var(--t-bg)', color: 'var(--t-text)' }}
      >
        {visibleStep !== 'start' && <Header />}

        {/* ── Content area with layout transition cross-fade ── */}
        <div
          className="flex-1 flex overflow-hidden"
          style={{
            opacity: contentOpacity,
            transition: 'opacity 0.15s ease',
            willChange: 'opacity',
          }}
        >
          {visibleStep === 'start' && <StartScreen />}

          {visibleStep !== 'start' && (
            <div className="flex-1 flex overflow-hidden">
              {/* === UPLOAD STEP === */}
              {visibleStep === 'upload' && (
                <div className="flex-1 overflow-y-auto scrollbar-none">
                  <UploadPanel />
                </div>
              )}

              {/* === WORKSPACE STEPS (SYNC / DESIGN / EXPORT) === */}
              {visibleStep !== 'upload' && (
                <div className="flex-1 flex overflow-hidden">

                  {/* ── Center: video + unified data panel ── */}
                  <div
                    className="flex-1 overflow-hidden min-w-0 flex flex-col"
                    style={{ background: 'var(--t-bg)' }}
                  >
                    {/* Video area — fills the rest of the flex container */}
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
                        <div className="w-full shrink-0">
                          <PlaybackControls videoRef={videoRef} />
                        </div>
                      </div>
                    </div>

                    {/* ── Unified data panel ── */}
                    {isReady && (
                      <div className="shrink-0 border-t border-white/10 flex flex-col">

                        {/* Drag-to-resize handle — top border of the panel */}
                        <div
                          className="h-1 cursor-row-resize bg-white/5 hover:bg-[var(--t-primary)]/40 active:bg-[var(--t-primary)]/70 transition-colors"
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
                              <div className="flex items-center bg-black/50 rounded-full p-0.5 border border-white/8 gap-0.5 w-fit">
                                <button
                                  onClick={() => setDataPanelTab('telemetry')}
                                  className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all ${
                                    dataPanelTab === 'telemetry'
                                      ? 'bg-white/12 text-white'
                                      : 'text-white/40 hover:text-white/70'
                                  }`}
                                >
                                  <BarChart2 className="w-3 h-3" />
                                  Telemetry
                                </button>
                                <button
                                  onClick={() => setDataPanelTab('track')}
                                  className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all ${
                                    dataPanelTab === 'track'
                                      ? 'bg-white/12 text-white'
                                      : 'text-white/40 hover:text-white/70'
                                  }`}
                                >
                                  <Map className="w-3 h-3" />
                                  Track Map
                                  {trackPoints.length > 0 && (
                                    <span className="text-[10px] text-white/30 ml-0.5">{trackPoints.length} pts</span>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Center: pill toggle — absolutely centered in the bar */}
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                            <button
                              className="pointer-events-auto flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/60 border border-white/10 text-[10px] text-white/50 hover:text-white/80 hover:bg-white/8 transition-all select-none"
                              onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                            >
                              {isChartCollapsed ? '▲ Show Data' : '▼ Hide Data'}
                            </button>
                          </div>

                          {/* Right: expand button for track map */}
                          <div className="flex-1 flex justify-end z-10">
                            {!isChartCollapsed && dataPanelTab === 'track' && trackPoints.length > 0 && (
                              <button
                                className="text-[10px] text-white/40 hover:text-white/80 px-2 py-0.5 rounded border border-white/10 hover:border-white/30 transition-colors"
                                onClick={() => setTrackModalOpen(true)}
                              >
                                Expand ↗
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Collapsible content area */}
                        <div
                          className="chart-collapse overflow-hidden relative shrink-0"
                          style={{ height: isChartCollapsed ? 0 : panelH }}
                        >
                          {/* Telemetry tab */}
                          <div
                            className="absolute inset-0 transition-opacity duration-200"
                            style={{
                              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                              opacity: dataPanelTab === 'telemetry' ? 1 : 0,
                              pointerEvents: dataPanelTab === 'telemetry' ? 'auto' : 'none',
                            }}
                          >
                            <div className="px-3 py-2 w-full h-full">
                              <Suspense fallback={<div className="flex items-center justify-center h-full text-white/30 text-sm">Loading chart…</div>}>
                                <TelemetryTimeline />
                              </Suspense>
                            </div>
                          </div>

                          {/* Track Map tab */}
                          <div
                            style={{
                              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                              opacity: dataPanelTab === 'track' ? 1 : 0,
                              pointerEvents: dataPanelTab === 'track' ? 'auto' : 'none',
                              transition: 'opacity 0.2s',
                            }}
                          >
                            <div className="w-full h-full px-2 pb-2 pt-1">
                              <TrackControls videoRef={videoRef} fullHeight />
                            </div>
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

                  {/* ── Right: Config panels ── */}
                  <div
                    className="shrink-0 border-l border-white/10 flex flex-col bg-black/20"
                    style={{ width: sidebarWidth }}
                  >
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
              )}
            </div>
          )}
        </div>

        {visibleStep !== 'start' && <StatusBar />}

        {/* Track Map fullscreen modal */}
        <Dialog open={trackModalOpen} onOpenChange={(open) => !open && setTrackModalOpen(false)}>
          <DialogContent
            className="fixed inset-0 z-50 flex flex-col w-full max-w-none rounded-none border-none p-0"
            style={{ background: 'var(--t-bg)' }}
            showCloseButton={false}
          >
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
