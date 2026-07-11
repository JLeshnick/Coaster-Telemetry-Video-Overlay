import { describe, it, expect } from 'vitest';
import { computeWidgetBox, computeAllBoxes } from '../hud-geometry';
import type { HUDWidget } from '../types';

/**
 * Phase 5 keystone guard: pins the exact widget geometry that BOTH the export
 * renderer (drawHUD) and the live canvas preview consume. A change here shifts
 * every widget in both renderers, so these numbers must only move deliberately.
 */

function widget(partial: Partial<HUDWidget>): HUDWidget {
  return {
    id: 'w1',
    metric: 'speed',
    type: 'gauge',
    anchor: 'top-left',
    visible: true,
    color: '#fff',
    maxValue: 80,
    autoMax: true,
    size: 'md',
    precision: 1,
    x: 0,
    y: 0,
    ...partial,
  } as HUDWidget;
}

const CW = 1920;
const CH = 1080;

describe('hud-geometry computeWidgetBox', () => {
  it('docked top-left gauge (md) at scale 1', () => {
    const box = computeWidgetBox(widget({ anchor: 'top-left', width: undefined, height: undefined }), 'docked', CW, CH, 1920, 1080, 1);
    // gauge md = 104, PADDING = 16
    expect(box).toEqual({ bx: 16, by: 16, wW: 104, wH: 104 });
  });

  it('docked bottom-right gauge (md) at scale 1', () => {
    const box = computeWidgetBox(widget({ anchor: 'bottom-right', width: undefined, height: undefined }), 'docked', CW, CH, 1920, 1080, 1);
    expect(box).toEqual({ bx: 1920 - 16 - 104, by: 1080 - 16 - 104, wW: 104, wH: 104 });
  });

  it('docked mid-center gauge is centered', () => {
    const box = computeWidgetBox(widget({ anchor: 'mid-center', width: undefined, height: undefined }), 'docked', CW, CH, 1920, 1080, 1);
    expect(box.bx).toBe(CW / 2 - 52);
    expect(box.by).toBe(CH / 2 - 52);
  });

  it('docked honors widgetScale for both dims and padding', () => {
    const box = computeWidgetBox(widget({ anchor: 'top-left', width: undefined, height: undefined }), 'docked', CW, CH, 1920, 1080, 2);
    // dims 104*2 = 208, padding 16*2 = 32
    expect(box).toEqual({ bx: 32, by: 32, wW: 208, wH: 208 });
  });

  it('docked uses explicit width/height * scale', () => {
    const box = computeWidgetBox(widget({ anchor: 'top-left', width: 200, height: 100 }), 'docked', CW, CH, 1920, 1080, 2);
    expect(box).toEqual({ bx: 32, by: 32, wW: 400, wH: 200 });
  });

  it('freeform centers on normalized x/y and ignores widgetScale for explicit dims', () => {
    const box = computeWidgetBox(widget({ x: 960, y: 540, width: 200, height: 100 }), 'freeform', CW, CH, 1920, 1080, 1);
    // center (960,540) maps to same canvas; box top-left = center - half-dims
    expect(box).toEqual({ bx: 960 - 100, by: 540 - 50, wW: 200, wH: 100 });
  });

  it('freeform scales normalized position when output canvas differs from editor canvas', () => {
    const box = computeWidgetBox(widget({ x: 960, y: 540, width: 200, height: 100 }), 'freeform', 3840, 2160, 1920, 1080, 1);
    // 960/1920 * 3840 = 1920 center
    expect(box.bx).toBe(1920 - 100);
    expect(box.by).toBe(1080 - 50);
  });
});

describe('hud-geometry computeAllBoxes', () => {
  it('skips invisible widgets and keys by id', () => {
    const ws = [
      widget({ id: 'a', anchor: 'top-left', width: undefined, height: undefined }),
      widget({ id: 'b', visible: false }),
    ];
    const map = computeAllBoxes(ws, 'docked', CW, CH, 1920, 1080, 1);
    expect(map.has('a')).toBe(true);
    expect(map.has('b')).toBe(false);
  });
});
