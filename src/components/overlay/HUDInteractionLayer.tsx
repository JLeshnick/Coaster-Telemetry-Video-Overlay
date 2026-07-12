import { useRef, useState, useEffect } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { useWidgetInteraction } from '@/hooks/useWidgetInteraction';
import { computeAllBoxes } from '@/lib/hud-geometry';
import { getWidgetDefaultSizes } from '@/lib/utils';
import { cn } from '@/lib/utils';

/**
 * Transparent DOM interaction layer that sits ON TOP of HUDCanvasLayer.
 * Renders NO widget visuals — only selection, hit-boxes, resize handles, and
 * snap guides. All positioning comes from the shared `computeAllBoxes` geometry
 * so hit-testing lines up exactly with what `drawHUD` paints; all drag/resize
 * math is delegated to the existing `useWidgetInteraction` hook (unchanged),
 * which operates in editor-canvas coordinate space independent of rendering.
 *
 * Docked mode: click selects (no free drag, matching the docked design).
 * Freeform/grid: drag body to move, 8 handles to resize, snap guides shown.
 */

const resizeHandles = [
  { name: 'tl', dirX: -1, dirY: -1, className: '-top-1.5 -left-1.5 cursor-nwse-resize' },
  { name: 'tc', dirX: 0,  dirY: -1, className: '-top-1.5 left-[50%] -translate-x-[50%] cursor-ns-resize' },
  { name: 'tr', dirX: 1,  dirY: -1, className: '-top-1.5 -right-1.5 cursor-nesw-resize' },
  { name: 'ml', dirX: -1, dirY: 0,  className: 'top-[50%] -left-1.5 -translate-y-[50%] cursor-ew-resize' },
  { name: 'mr', dirX: 1,  dirY: 0,  className: 'top-[50%] -right-1.5 -translate-y-[50%] cursor-ew-resize' },
  { name: 'bl', dirX: -1, dirY: 1,  className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
  { name: 'bc', dirX: 0,  dirY: 1,  className: '-bottom-1.5 left-[50%] -translate-x-[50%] cursor-ns-resize' },
  { name: 'br', dirX: 1,  dirY: 1,  className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
];

export function HUDInteractionLayer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgets = useHUDStore((s) => s.widgets);
  const layoutMode = useHUDStore((s) => s.layoutMode);
  const canvasWidth = useHUDStore((s) => s.canvasWidth);
  const canvasHeight = useHUDStore((s) => s.canvasHeight);
  const selectedWidgetId = useHUDStore((s) => s.selectedWidgetId);
  const setSelectedWidgetId = useHUDStore((s) => s.setSelectedWidgetId);

  const {
    dragTarget, setDragTarget, setResizeTarget, dragContextRef,
    handlePointerMove, handlePointerUp, snappedGuides,
  } = useWidgetInteraction(containerRef);

  const editable = layoutMode === 'freeform' || layoutMode === 'grid';

  // Track the content-area size so boxes recompute on mount + resize.
  const [dims, setDims] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setDims({ w: el.clientWidth, h: el.clientHeight });
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Content-pixel boxes for hit-testing / handle placement (widgetScale = 1).
  const boxes = dims.w && dims.h
    ? computeAllBoxes(widgets, layoutMode, dims.w, dims.h, canvasWidth, canvasHeight, dims.w / canvasWidth)
    : new Map();

  const beginDrag = (e: React.PointerEvent, id: string) => {
    setSelectedWidgetId(id);
    if (!editable || !containerRef.current) return;
    const w = widgets.find((x) => x.id === id);
    if (!w) return;
    const defaultDims = getWidgetDefaultSizes(w.type, w.size);
    const baseW = w.width ?? defaultDims.width;
    const baseH = w.height ?? defaultDims.height;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
    const mouseY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
    dragContextRef.current = {
      offsetX: (w.x ?? 0) - mouseX,
      offsetY: (w.y ?? 0) - mouseY,
      startW: baseW,
      startH: baseH,
      aspect: baseH / baseW,
      dirX: 0,
      dirY: 0,
    };
    setDragTarget(id);
  };

  const beginResize = (e: React.PointerEvent, id: string, dirX: number, dirY: number) => {
    setSelectedWidgetId(id);
    if (!editable || !containerRef.current) return;
    const w = widgets.find((x) => x.id === id);
    if (!w) return;
    const defaultDims = getWidgetDefaultSizes(w.type, w.size);
    const baseW = w.width ?? defaultDims.width;
    const baseH = w.height ?? defaultDims.height;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
    const mouseY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
    const widgetX = w.x ?? 0;
    const widgetY = w.y ?? 0;
    dragContextRef.current = {
      offsetX: (baseW / 2) - dirX * (mouseX - widgetX),
      offsetY: (baseH / 2) - dirY * (mouseY - widgetY),
      startW: baseW,
      startH: baseH,
      aspect: baseH / baseW,
      dirX,
      dirY,
    };
    setResizeTarget(id);
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-30 overflow-hidden"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerDown={(e) => { if (e.target === e.currentTarget) setSelectedWidgetId(null); }}
    >
      {/* Grid overlay while manipulating (grid mode) */}
      {layoutMode === 'grid' && dragTarget && (
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: `${40 * (dims.w / canvasWidth)}px ${40 * (dims.h / canvasHeight)}px`,
        }} />
      )}

      {/* Snap guides (freeform) */}
      {layoutMode === 'freeform' && dragTarget && snappedGuides && (
        <div className="absolute inset-0 pointer-events-none z-50">
          {snappedGuides.x !== null && (
            <div className="absolute top-0 bottom-0 border-l border-dashed border-[var(--t-primary)]/80" style={{ left: `${(snappedGuides.x / canvasWidth) * 100}%` }} />
          )}
          {snappedGuides.y !== null && (
            <div className="absolute left-0 right-0 border-t border-dashed border-[var(--t-primary)]/80" style={{ top: `${(snappedGuides.y / canvasHeight) * 100}%` }} />
          )}
        </div>
      )}

      {widgets.filter((w) => w.visible).map((w) => {
        const box = boxes.get(w.id);
        if (!box) return null;
        const selected = selectedWidgetId === w.id;
        return (
          <div
            key={w.id}
            className={cn(
              'absolute group',
              editable ? 'cursor-move' : 'cursor-pointer',
              selected && 'ring-1 ring-[var(--t-primary)]/70'
            )}
            style={{ left: box.bx, top: box.by, width: box.wW, height: box.wH }}
            onPointerDown={(e) => beginDrag(e, w.id)}
            onPointerUp={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); setDragTarget(null); }}
          >
            {editable && selected && resizeHandles.map((h) => (
              <div
                key={h.name}
                className={cn(
                  'absolute w-3 h-3 bg-white border border-[var(--t-primary)] rounded-full z-50',
                  h.className
                )}
                onPointerDown={(e) => beginResize(e, w.id, h.dirX, h.dirY)}
                onPointerUp={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); setResizeTarget(null); }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
