import { useState, useRef, RefObject } from 'react';
import { useHUDStore } from '@/stores/useHUDStore';

export function useWidgetInteraction(containerRef: RefObject<HTMLDivElement | null>) {
  const { layoutMode, canvasWidth, canvasHeight, updateWidget } = useHUDStore();
  const [dragTarget, setDragTarget] = useState<string | null>(null);
  const [resizeTarget, setResizeTarget] = useState<string | null>(null);
  const dragContextRef = useRef({ offsetX: 0, offsetY: 0, startW: 100, startH: 100, aspect: 1, dirX: 1, dirY: 1 });

  const handlePointerMove = (e: React.PointerEvent) => {
    if (layoutMode === 'docked' || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    
    if (dragTarget) {
      let x = (xPct * canvasWidth) + dragContextRef.current.offsetX;
      let y = (yPct * canvasHeight) + dragContextRef.current.offsetY;
      if (layoutMode === 'grid') {
        x = Math.round(x / 40) * 40;
        y = Math.round(y / 40) * 40;
      }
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
         
         let newW = targetW.width ?? 100;
         let newH = targetW.height ?? 100;
         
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
    setDragTarget(null);
    setResizeTarget(null);
  };

  return {
    dragTarget,
    setDragTarget,
    resizeTarget,
    setResizeTarget,
    dragContextRef,
    handlePointerMove,
    handlePointerUp,
  };
}
