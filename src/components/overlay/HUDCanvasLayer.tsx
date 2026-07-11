import { useRef, useEffect } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { drawHUD, drawSyncOverlay } from '@/lib/hud-render';

/**
 * Live HUD preview rendered by the SAME `drawHUD` canvas code used for export —
 * true WYSIWYG. Mounted behind the `previewRenderer === 'canvas'` flag alongside
 * the legacy React `HUDLayer` (Phase 6). Interaction (drag/resize/select) is layered
 * on top separately in Phase 7 (HUDInteractionLayer); this component is render-only.
 *
 * Redraw strategy:
 *  - Playing → redraw on a 60fps RAF tick (mirrors HUDLayer's isPlaying loop).
 *  - Paused  → redraw only when widgets/config/time change (Zustand subscribe),
 *    so scrubbing or a single config edit costs exactly one redraw.
 */

const HUD_FPS = 60;

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** 'sync' draws the minimal alignment overlay; 'design' draws the full HUD. */
  hudMode?: 'sync' | 'design';
}

export function HUDCanvasLayer({ videoRef, hudMode = 'design' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const dprRef = useRef<number>(1);
  const hudModeRef = useRef(hudMode);
  hudModeRef.current = hudMode;

  const isPlaying = usePlaybackStore((s) => s.isPlaying);

  // One imperative draw of the current frame at the current size.
  const draw = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = container.clientWidth;
    const cssH = container.clientHeight;
    if (cssW === 0 || cssH === 0) return;

    const dpr = dprRef.current;
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    const { widgets, layoutMode } = useHUDStore.getState();
    const { getInterpolatedFrame, chartData, trackPoints, duration, timeline } = useTelemetryStore.getState();
    const playback = usePlaybackStore.getState();
    const video = videoRef.current;
    const activeTime = playback.isPlaying && video ? video.currentTime : playback.currentTime;
    const telemetryTime = Math.max(0, activeTime - playback.syncOffset);
    const frame = getInterpolatedFrame(telemetryTime);
    if (!frame) return;

    const videoDuration = video?.duration || duration;
    const bg = video && video.readyState >= 2 ? video : undefined;

    if (hudModeRef.current === 'sync') {
      drawSyncOverlay(ctx, frame, cssW, cssH, bg);
      return;
    }

    // Draw at CSS-pixel coordinates (widgetScale = 1) — the same coordinate
    // space the export uses after normalizing by displayW.
    drawHUD(
      ctx,
      frame,
      widgets,
      cssW,
      cssH,
      layoutMode,
      chartData,
      trackPoints,
      telemetryTime,
      duration,
      videoDuration,
      playback.syncOffset,
      timeline,
      1,
      bg,
    );
  };

  // Track container size + DPR.
  useEffect(() => {
    dprRef.current = Math.min(2, window.devicePixelRatio || 1);
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(container);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Playing → RAF loop; paused handled by the subscription below.
  useEffect(() => {
    if (!isPlaying) {
      draw();
      return;
    }
    const loop = (ts: number) => {
      if (ts - lastTickRef.current >= 1000 / HUD_FPS) {
        lastTickRef.current = ts;
        draw();
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // Paused → redraw on any relevant store change (config edits + scrub).
  useEffect(() => {
    const redrawIfPaused = () => {
      if (!usePlaybackStore.getState().isPlaying) draw();
    };
    const unsubHud = useHUDStore.subscribe(redrawIfPaused);
    const unsubPlayback = usePlaybackStore.subscribe(redrawIfPaused);
    const unsubTelemetry = useTelemetryStore.subscribe(redrawIfPaused);
    return () => {
      unsubHud();
      unsubPlayback();
      unsubTelemetry();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={containerRef} className="absolute inset-0 z-20 pointer-events-none overflow-hidden animate-fade-in">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
}
