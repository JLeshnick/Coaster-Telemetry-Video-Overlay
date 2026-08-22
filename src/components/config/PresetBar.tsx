import { useHUDStore } from '@/stores/useHUDStore';

export function PresetBar() {
  const { setPreset } = useHUDStore();

  return (
    <div>
      <label className="block mb-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
        HUD Layout Presets
      </label>
      <div className="grid grid-cols-4 gap-1.5">
        {(['minimal', 'full', 'racing', 'clear'] as const).map((p) => (
          <button
            key={p}
            className="py-2 px-2 rounded-md border text-xs font-semibold capitalize text-[var(--t-text)] bg-[var(--t-card)] border-[var(--t-border)] hover:bg-[var(--t-panel)] hover:border-[var(--t-primary)]/50 transition-all cursor-pointer text-center"
            onClick={() => setPreset(p)}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
