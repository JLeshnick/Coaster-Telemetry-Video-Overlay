import { Button } from '@/components/ui/button';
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
      <p className="text-xs text-white/40 uppercase tracking-wider">Layout Mode</p>
      <div className="flex w-full bg-white/5 p-1 rounded-lg border border-white/5 gap-1">
        {(['docked', 'freeform', 'grid'] as const).map((m) => {
          const active = layoutMode === m;
          return (
            <button
              key={m}
              className={`flex-1 text-xs py-1.5 rounded-md transition-all border font-semibold capitalize cursor-pointer flex items-center justify-center ${
                active 
                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25' 
                  : 'bg-transparent text-white/40 border-transparent hover:text-white/70 hover:bg-white/3'
              }`}
              onClick={() => setLayoutMode(m)}
            >
              {m}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-white/40 uppercase tracking-wider mt-4">Split-Screen Layout</p>
      <div className="flex flex-col gap-1 w-full bg-white/5 p-1 rounded-lg border border-white/5">
        {[
          { value: 'none', label: 'None (Overlay)' },
          { value: 'right', label: 'Side-by-Side (Video Left / HUD Right)' },
          { value: 'bottom', label: 'Top-and-Bottom (Video Top / HUD Bottom)' }
        ].map((opt) => {
          const active = splitScreen === opt.value;
          return (
            <button
              key={opt.value}
              className={`text-xs py-1.5 px-3 rounded-md transition-all border font-semibold text-left cursor-pointer flex items-center ${
                active 
                  ? 'bg-[var(--t-primary)]/15 text-[var(--t-primary)] border-[var(--t-primary)]/25' 
                  : 'bg-transparent text-white/40 border-transparent hover:text-white/70 hover:bg-white/3'
              }`}
              onClick={() => setSplitScreen(opt.value as any)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-4 mb-2">
        <Label className="text-xs text-white/40 uppercase tracking-wider">Canvas Bounds</Label>
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <span className="text-xs text-white/70">Allow Outside Video</span>
          <input 
            type="checkbox" 
            checked={allowOutsideBounds} 
            onChange={(e) => setCanvasConfig({ allowOutsideBounds: e.target.checked })} 
            className="w-4 h-4 rounded border-white/20 bg-white/5 text-[var(--t-primary)] focus:ring-0" 
          />
        </label>
      </div>

      {allowOutsideBounds && (
        <div className="grid grid-cols-2 gap-2 mt-2 p-3 bg-black/20 rounded-lg border border-white/5">
          <div>
            <Label className="text-[10px] text-white/50">Canvas Width</Label>
            <input
              type="number"
              className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
              value={canvasWidth}
              onChange={(e) => setCanvasConfig({ width: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label className="text-[10px] text-white/50">Canvas Height</Label>
            <input
              type="number"
              className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white"
              value={canvasHeight}
              onChange={(e) => setCanvasConfig({ height: Number(e.target.value) })}
            />
          </div>
          <div className="col-span-2 mt-1">
            <Label className="text-[10px] text-white/50">Background Color</Label>
            <Select
              value={canvasBgColor}
              onValueChange={(v) => setCanvasConfig({ bgColor: v })}
            >
              <SelectTrigger className="w-full h-7 bg-white/5 border border-white/20 rounded px-1.5 text-xs text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-theme-card border-theme-card text-theme">
                <SelectItem value="transparent">Transparent</SelectItem>
                <SelectItem value="#000000">Solid Black</SelectItem>
                <SelectItem value="#ffffff">Solid White</SelectItem>
                <SelectItem value="#1a1a1a">Dark Gray</SelectItem>
                <SelectItem value="rgba(0,0,0,0.5)">Semi-Transparent Black</SelectItem>
                <SelectItem value="rgba(255,255,255,0.5)">Semi-Transparent White</SelectItem>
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
