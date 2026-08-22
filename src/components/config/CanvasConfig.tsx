import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useHUDStore } from '@/stores/useHUDStore';

export function CanvasConfig() {
  const {
    layoutMode, setLayoutMode,
    splitScreen, setSplitScreen,
    canvasWidth, canvasHeight, canvasBgColor, setCanvasConfig, allowOutsideBounds, marginFillMode
  } = useHUDStore();

  return (
    <div className="space-y-3">
      <label className="block mb-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
        HUD Layout Mode
      </label>
      <div className="flex w-full bg-[var(--t-bg-alt)] p-1 rounded-lg border gap-1" style={{ borderColor: 'var(--t-border)' }}>
        {(['docked', 'freeform', 'grid'] as const).map((m) => {
          const active = layoutMode === m;
          return (
            <button
              key={m}
              className={`flex-1 text-xs py-1.5 rounded-md transition-all border font-semibold capitalize cursor-pointer flex items-center justify-center ${
                active 
                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold' 
                  : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
              }`}
              onClick={() => setLayoutMode(m)}
            >
              {m}
            </button>
          );
        })}
      </div>

      <label className="block mb-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)] pt-2">
        Split-Screen View
      </label>
      <div className="flex flex-col gap-1 w-full bg-[var(--t-bg-alt)] p-1 rounded-lg border" style={{ borderColor: 'var(--t-border)' }}>
        {[
          { value: 'none', label: 'None (Direct POV Overlay)' },
          { value: 'right', label: 'Side-by-Side (Video Left / HUD Right)' },
          { value: 'bottom', label: 'Top-and-Bottom (Video Top / HUD Bottom)' }
        ].map((opt) => {
          const active = splitScreen === opt.value;
          return (
            <button
              key={opt.value}
              className={`text-xs py-1.5 px-3 rounded-md transition-all border font-semibold text-left cursor-pointer flex items-center ${
                active 
                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25 font-bold' 
                  : 'bg-transparent text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
              }`}
              onClick={() => setSplitScreen(opt.value as any)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-2">
        <label className="text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
          Canvas Bounds
        </label>
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <span className="text-xs text-[var(--t-text-muted)]">Allow Outside Video</span>
          <input 
            type="checkbox" 
            checked={allowOutsideBounds} 
            onChange={(e) => setCanvasConfig({ allowOutsideBounds: e.target.checked })} 
            className="w-4 h-4 rounded border-[var(--t-border)] bg-[var(--t-bg-alt)] text-[var(--t-primary)] focus:ring-0 cursor-pointer" 
          />
        </label>
      </div>

      {allowOutsideBounds && (
        <div className="grid grid-cols-2 gap-2 mt-2 p-3 bg-[var(--t-card)] rounded-lg border" style={{ borderColor: 'var(--t-border)' }}>
          <div>
            <Label className="text-[10px] text-[var(--t-text-muted)]">Canvas Width</Label>
            <input
              type="number"
              className="w-full h-7 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded px-1.5 text-xs text-[var(--t-text)]"
              value={canvasWidth}
              onChange={(e) => setCanvasConfig({ width: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label className="text-[10px] text-[var(--t-text-muted)]">Canvas Height</Label>
            <input
              type="number"
              className="w-full h-7 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded px-1.5 text-xs text-[var(--t-text)]"
              value={canvasHeight}
              onChange={(e) => setCanvasConfig({ height: Number(e.target.value) })}
            />
          </div>
          <div className="col-span-2 mt-1">
            <Label className="text-[10px] text-[var(--t-text-muted)]">Background Color</Label>
            <Select
              value={canvasBgColor}
              onValueChange={(v) => setCanvasConfig({ bgColor: v })}
            >
              <SelectTrigger className="w-full h-7 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded px-1.5 text-xs text-[var(--t-text)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
                <SelectItem value="transparent">Transparent</SelectItem>
                <SelectItem value="#000000">Solid Black</SelectItem>
                <SelectItem value="#09090b">Night Black</SelectItem>
                <SelectItem value="#18181c">Dark Slate</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 mt-1">
            <Label className="text-[10px] text-white/50">Margin Fill Mode</Label>
            <Select
              value={marginFillMode}
              onValueChange={(v: 'color' | 'blur') => setCanvasConfig({ marginFillMode: v })}
            >
              <SelectTrigger className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-theme-card border-theme-card text-theme">
                <SelectItem value="color">Use Background Color</SelectItem>
                <SelectItem value="blur">Blurred Background Video</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}
