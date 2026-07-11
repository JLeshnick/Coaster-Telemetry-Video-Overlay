import { useState, useRef, RefObject } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';
import { getWidgetDefaultSizes } from '@/lib/utils';
import type { HUDWidget } from '@/lib/types';

export function useWidgetInteraction(containerRef: RefObject<HTMLDivElement | null>) {
  const { layoutMode, canvasWidth, canvasHeight, updateWidget } = useHUDStore();
  const [dragTarget, _setDragTarget] = useState<string | null>(null);
  const [resizeTarget, _setResizeTarget] = useState<string | null>(null);
  const [startingWidgets, setStartingWidgets] = useState<HUDWidget[] | null>(null);
  const [snappedGuides, setSnappedGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const setDragTarget = (id: string | null) => {
    if (id !== null) {
      setStartingWidgets(useHUDStore.getState().widgets);
    }
    _setDragTarget(id);
  };

  const setResizeTarget = (id: string | null) => {
    if (id !== null) {
      setStartingWidgets(useHUDStore.getState().widgets);
    }
    _setResizeTarget(id);
  };

  const dragContextRef = useRef({ offsetX: 0, offsetY: 0, startW: 100, startH: 100, aspect: 1, dirX: 1, dirY: 1 });

  const handlePointerMove = (e: React.PointerEvent) => {
    if (layoutMode === 'docked' || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    
    if (dragTarget) {
      let x = (xPct * canvasWidth) + dragContextRef.current.offsetX;
      let y = (yPct * canvasHeight) + dragContextRef.current.offsetY;

      // Snapping Calculations (only in Freeform layout mode)
      let snappedX: number | null = null;
      let snappedY: number | null = null;

      if (layoutMode === 'grid') {
        const targetW = useHUDStore.getState().widgets.find(w => w.id === dragTarget);
        if (targetW) {
          const defaultDims = getWidgetDefaultSizes(targetW.type, targetW.size);
          const wW = targetW.width ?? defaultDims.width;
          const wH = targetW.height ?? defaultDims.height;
          const leftEdge = x - wW / 2;
          const topEdge = y - wH / 2;
          x = Math.round(leftEdge / 40) * 40 + wW / 2;
          y = Math.round(topEdge / 40) * 40 + wH / 2;
        } else {
          x = Math.round(x / 40) * 40;
          y = Math.round(y / 40) * 40;
        }
      } else if (layoutMode === 'freeform') {
        const targetW = useHUDStore.getState().widgets.find(w => w.id === dragTarget);
        if (targetW) {
          const defaultDims = getWidgetDefaultSizes(targetW.type, targetW.size);
          const wW = targetW.width ?? defaultDims.width;
          const wH = targetW.height ?? defaultDims.height;

          const SNAP_THRESHOLD = 15; // Snapping distance threshold in px

          // 1. Center of canvas horizontal alignment snap
          if (Math.abs(x - canvasWidth / 2) < SNAP_THRESHOLD) {
            x = canvasWidth / 2;
            snappedX = canvasWidth / 2;
          }
          // 2. Margin alignment snaps (40px padding from edges)
          else if (Math.abs((x - wW / 2) - 40) < SNAP_THRESHOLD) {
            x = 40 + wW / 2;
            snappedX = 40;
          }
          else if (Math.abs((x + wW / 2) - (canvasWidth - 40)) < SNAP_THRESHOLD) {
            x = canvasWidth - 40 - wW / 2;
            snappedX = canvasWidth - 40;
          }

          // 3. Center of canvas vertical alignment snap
          if (Math.abs(y - canvasHeight / 2) < SNAP_THRESHOLD) {
            y = canvasHeight / 2;
            snappedY = canvasHeight / 2;
          }
          // 4. Margin vertical alignment snaps (40px padding from edges)
          else if (Math.abs((y - wH / 2) - 40) < SNAP_THRESHOLD) {
            y = 40 + wH / 2;
            snappedY = 40;
          }
          else if (Math.abs((y + wH / 2) - (canvasHeight - 40)) < SNAP_THRESHOLD) {
            y = canvasHeight - 40 - wH / 2;
            snappedY = canvasHeight - 40;
          }

          // 5. Align with other widgets' centers and edges
          const otherWidgets = useHUDStore.getState().widgets.filter(w => w.id !== dragTarget && w.visible);
          for (const other of otherWidgets) {
            const oDims = getWidgetDefaultSizes(other.type, other.size);
            const oW = other.width ?? oDims.width;
            const oH = other.height ?? oDims.height;
            const oX = other.x ?? 0;
            const oY = other.y ?? 0;

            // X axis matching
            if (snappedX === null) {
              if (Math.abs(x - oX) < SNAP_THRESHOLD) { // Center-to-Center
                x = oX;
                snappedX = oX;
              } else if (Math.abs((x - wW / 2) - (oX - oW / 2)) < SNAP_THRESHOLD) { // Left-to-Left
                x = (oX - oW / 2) + wW / 2;
                snappedX = oX - oW / 2;
              } else if (Math.abs((x + wW / 2) - (oX + oW / 2)) < SNAP_THRESHOLD) { // Right-to-Right
                x = (oX + oW / 2) - wW / 2;
                snappedX = oX + oW / 2;
              }
            }

            // Y axis matching
            if (snappedY === null) {
              if (Math.abs(y - oY) < SNAP_THRESHOLD) { // Center-to-Center
                y = oY;
                snappedY = oY;
              } else if (Math.abs((y - wH / 2) - (oY - oH / 2)) < SNAP_THRESHOLD) { // Top-to-Top
                y = (oY - oH / 2) + wH / 2;
                snappedY = oY - oH / 2;
              } else if (Math.abs((y + wH / 2) - (oY + oH / 2)) < SNAP_THRESHOLD) { // Bottom-to-Bottom
                y = (oY + oH / 2) - wH / 2;
                snappedY = oY + oH / 2;
              }
            }
          }
        }
      }

      setSnappedGuides({ x: snappedX, y: snappedY });

      updateWidget(dragTarget, {
        x: Math.round(x),
        y: Math.round(y),
      });
    } else if (resizeTarget) {
      const wStore = useHUDStore.getState();
      const targetW = wStore.widgets.find(w => w.id === resizeTarget);
      if (targetW) {
         const mouseX = xPct * canvasWidth;
         const mouseY = yPct * canvasHeight;
         const widgetX = targetW.x ?? 0;
         const widgetY = targetW.y ?? 0;
         
         const dirX = dragContextRef.current.dirX;
         const dirY = dragContextRef.current.dirY;
         const defaultDims = getWidgetDefaultSizes(targetW.type, targetW.size);
         let newW = targetW.width ?? defaultDims.width;
         let newH = targetW.height ?? defaultDims.height;
         
         if (dirX !== 0) {
            newW = (dirX * (mouseX - widgetX) + dragContextRef.current.offsetX) * 2;
         }
         if (dirY !== 0) {
            newH = (dirY * (mouseY - widgetY) + dragContextRef.current.offsetY) * 2;
         }
         
         if (targetW.lockAspectRatio ?? true) {
            if (dirX !== 0 && dirY === 0) {
               newH = newW * dragContextRef.current.aspect;
            } else if (dirY !== 0 && dirX === 0) {
               newW = newH / dragContextRef.current.aspect;
            } else {
               newH = newW * dragContextRef.current.aspect;
            }
         }
         
         newW = Math.max(50, newW);
         newH = Math.max(50, newH);
         
         updateWidget(resizeTarget, {
            width: Math.round(newW),
            height: Math.round(newH)
         });
      }
    }
  };

  const handlePointerUp = () => {
    if (dragTarget || resizeTarget) {
      const currentWidgets = useHUDStore.getState().widgets;
      if (startingWidgets && JSON.stringify(startingWidgets) !== JSON.stringify(currentWidgets)) {
        useHUDStore.getState().pushStateToHistory(startingWidgets);
      }
    }
    _setDragTarget(null);
    _setResizeTarget(null);
    setStartingWidgets(null);
    setSnappedGuides({ x: null, y: null });
  };

  return {
    dragTarget,
    setDragTarget,
    resizeTarget,
    setResizeTarget,
    dragContextRef,
    handlePointerMove,
    handlePointerUp,
    snappedGuides,
  };
}
