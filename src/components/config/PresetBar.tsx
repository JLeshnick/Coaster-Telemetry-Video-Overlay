import { Button } from '@/components/ui/button';
import { useHUDStore } from '@/stores/useHUDStore';

export function PresetBar() {
  const { setPreset } = useHUDStore();

  return (
    <div>
      <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Presets</p>
      <div className="flex flex-wrap gap-2">
        {(['minimal', 'full', 'racing', 'clear'] as const).map((p) => (
          <Button key={p} variant="outline" size="sm"
            className="border-white/20 bg-white/5 text-white/70 hover:text-white capitalize text-xs"
            onClick={() => setPreset(p)}>
            {p}
          </Button>
        ))}
      </div>
    </div>
  );
}
