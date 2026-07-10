import type { HUDWidget } from '@/lib/types';
import { getWidgetDefaultSizes } from '@/lib/utils';

/**
 * Single source of truth for widget bounding boxes in the export/canvas
 * coordinate space. Extracted verbatim from the inline geometry that used to
 * live in `drawHUD` (hud-render.ts), so output is pixel-identical.
 *
 * Both the canvas renderer (`drawHUD`) and the future live canvas preview +
 * interaction layer consume this, eliminating the drift risk of parallel math.
 *
 * Coordinate space:
 *  - docked:   widgets are anchored to 9 positions with `PADDING = 16 * widgetScale`.
 *  - freeform/grid: widget `x`/`y` are centers in editor-canvas space
 *    (`editorCanvasW`×`editorCanvasH`, default 1920×1080), normalized onto the
 *    output canvas.
 */

export interface WidgetBox {
  bx: number;
  by: number;
  wW: number;
  wH: number;
}

export type LayoutMode = 'docked' | 'freeform' | 'grid';

/** Default (pre-resize) pixel dims for a widget type/size, matching the live editor. */
function defaultDims(w: HUDWidget): { width: number; height: number } {
  return getWidgetDefaultSizes(w.type, w.size);
}

export function computeWidgetBox(
  w: HUDWidget,
  layoutMode: LayoutMode,
  canvasW: number,
  canvasH: number,
  editorCanvasW: number,
  editorCanvasH: number,
  widgetScale = 1.0,
): WidgetBox {
  let wW: number;
  let wH: number;

  if (w.width && w.height) {
    wW = layoutMode === 'docked' ? w.width * widgetScale : w.width;
    wH = layoutMode === 'docked' ? w.height * widgetScale : w.height;
  } else {
    const dims = defaultDims(w);
    wW = dims.width * widgetScale;
    wH = dims.height * widgetScale;
  }

  const PADDING = 16 * widgetScale;
  let bx = 0;
  let by = 0;

  if (layoutMode === 'docked') {
    const [vPos, hPos] = w.anchor.split('-');
    const baseX = hPos === 'left' ? PADDING : hPos === 'center' ? canvasW / 2 : canvasW - PADDING;
    const baseY = vPos === 'top' ? PADDING : vPos === 'mid' ? canvasH / 2 : canvasH - PADDING;
    bx = hPos === 'right' ? baseX - wW : hPos === 'center' ? baseX - wW / 2 : baseX;
    by = vPos === 'bottom' ? baseY - wH : vPos === 'mid' ? baseY - wH / 2 : baseY;
  } else {
    bx = ((w.x ?? 0) / editorCanvasW) * canvasW - wW / 2;
    by = ((w.y ?? 0) / editorCanvasH) * canvasH - wH / 2;
  }

  return { bx, by, wW, wH };
}

/** Bounding boxes for every visible widget, keyed by id — used for hit-testing. */
export function computeAllBoxes(
  widgets: HUDWidget[],
  layoutMode: LayoutMode,
  canvasW: number,
  canvasH: number,
  editorCanvasW: number,
  editorCanvasH: number,
  widgetScale = 1.0,
): Map<string, WidgetBox> {
  const map = new Map<string, WidgetBox>();
  for (const w of widgets) {
    if (!w.visible) continue;
    map.set(w.id, computeWidgetBox(w, layoutMode, canvasW, canvasH, editorCanvasW, editorCanvasH, widgetScale));
  }
  return map;
}
