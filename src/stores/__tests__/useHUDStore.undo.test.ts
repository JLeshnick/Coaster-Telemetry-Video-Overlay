import { describe, it, expect, beforeEach } from 'vitest';
import { useHUDStore } from '../useHUDStore';

/**
 * Phase 4 guard: every editor mutation must produce exactly ONE undo step,
 * and undo must restore the prior value. Previously updateWidget /
 * setLayoutMode / setCanvasConfig did not push history at all.
 */
describe('useHUDStore undo coverage', () => {
  beforeEach(() => {
    useHUDStore.getState().reset();
  });

  it('updateWidget pushes exactly one undo step and undo restores', () => {
    const s = useHUDStore.getState();
    const id = s.widgets[0].id;
    const before = s.widgets[0].maxValue;
    const h0 = s.history.length;

    s.updateWidget(id, { maxValue: 999 });

    expect(useHUDStore.getState().history.length).toBe(h0 + 1);
    expect(useHUDStore.getState().widgets[0].maxValue).toBe(999);

    useHUDStore.getState().undo();
    expect(useHUDStore.getState().widgets[0].maxValue).toBe(before);
  });

  it('setLayoutMode pushes one undo step and undo restores', () => {
    const s = useHUDStore.getState();
    const h0 = s.history.length;
    expect(s.layoutMode).toBe('docked');

    s.setLayoutMode('freeform');
    expect(useHUDStore.getState().history.length).toBe(h0 + 1);
    expect(useHUDStore.getState().layoutMode).toBe('freeform');

    useHUDStore.getState().undo();
    expect(useHUDStore.getState().layoutMode).toBe('docked');
  });

  it('setLayoutMode with no change does not push history', () => {
    const s = useHUDStore.getState();
    const h0 = s.history.length;
    s.setLayoutMode('docked'); // already docked
    expect(useHUDStore.getState().history.length).toBe(h0);
  });

  it('setCanvasConfig pushes one undo step and undo restores', () => {
    const s = useHUDStore.getState();
    const h0 = s.history.length;

    s.setCanvasConfig({ bgColor: '#000000' });
    expect(useHUDStore.getState().history.length).toBe(h0 + 1);
    expect(useHUDStore.getState().canvasBgColor).toBe('#000000');

    useHUDStore.getState().undo();
    expect(useHUDStore.getState().canvasBgColor).toBe('transparent');
  });

  it('reorderWidget swaps array order and is undoable', () => {
    const s = useHUDStore.getState();
    const ids = s.widgets.map((w) => w.id);
    if (ids.length < 2) return;
    const h0 = s.history.length;

    s.reorderWidget(ids[0], 'down');
    const after = useHUDStore.getState().widgets.map((w) => w.id);
    expect(after[0]).toBe(ids[1]);
    expect(after[1]).toBe(ids[0]);
    expect(useHUDStore.getState().history.length).toBe(h0 + 1);

    useHUDStore.getState().undo();
    expect(useHUDStore.getState().widgets.map((w) => w.id)).toEqual(ids);
  });
});
