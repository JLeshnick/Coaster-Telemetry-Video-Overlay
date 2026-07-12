import { useThemeStore, THEMES } from '@/stores/useThemeStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useUIStore } from '@/stores/useUIStore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export function AppearanceTab() {
  const { themeId, setTheme, accentColor, setAccentColor } = useThemeStore();
  const { displayTimezone, setDisplayTimezone } = useProjectStore();
  const previewRenderer = useUIStore((s) => s.previewRenderer);
  const setPreviewRenderer = useUIStore((s) => s.setPreviewRenderer);
  const unitSystem = useUIStore((s) => s.unitSystem);
  const setUnitSystem = useUIStore((s) => s.setUnitSystem);
  const smoothWidgets = useUIStore((s) => s.smoothWidgets);
  const setSmoothWidgets = useUIStore((s) => s.setSmoothWidgets);

  const systemTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';

  return (
    <div className="flex-1 overflow-y-auto p-6 font-sans">
      <div className="max-w-3xl space-y-6 text-left">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[var(--t-text)]">Appearance & Localisation</h3>
          <p className="text-xs text-[var(--t-text-muted)] font-normal">Customize the visual theme and project display timezone preferences.</p>
        </div>

        {/* HUD Preview Engine */}
        <div className="space-y-3 font-normal">
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">HUD Preview Engine</h4>
          <div className="grid grid-cols-2 gap-2.5">
            {([
              { id: 'canvas', label: 'Canvas (WYSIWYG)', desc: 'Preview uses the exact export renderer' },
              { id: 'react', label: 'Legacy (React)', desc: 'Original per-widget overlay' },
            ] as const).map((opt) => {
              const isActive = previewRenderer === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setPreviewRenderer(opt.id)}
                  className={cn(
                    'flex flex-col items-start gap-0.5 p-3.5 rounded-xl border text-left transition-all cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8 text-[var(--t-text)]'
                      : 'border-[var(--t-border)] bg-[var(--t-panel)] hover:border-[var(--t-text-muted)]/30 hover:bg-[var(--t-panel)] text-[var(--t-text-muted)]'
                  )}
                >
                  <span className={cn('text-xs font-semibold', isActive ? 'text-[var(--t-text)]' : 'text-[var(--t-text-muted)]/80')}>{opt.label}</span>
                  <span className="text-[10px] text-[var(--t-text-muted)]/60">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme Grid */}
        <div className="space-y-3 font-normal">
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Color Theme</h4>
          <div className="grid grid-cols-2 gap-2.5">
            {THEMES.map((theme) => {
              const isActive = themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => setTheme(theme.id)}
                  className={cn(
                    'relative flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all duration-150 group cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8 text-[var(--t-text)]'
                      : 'border-[var(--t-border)] bg-[var(--t-panel)] hover:border-[var(--t-text-muted)]/30 hover:bg-[var(--t-panel)] text-[var(--t-text-muted)]'
                  )}
                >
                  {/* Color swatch */}
                  <div
                    className="w-8 h-8 rounded-lg shrink-0 ring-1 ring-[var(--t-border)] shadow-md"
                    style={{ background: theme.preview }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className={cn('text-xs font-semibold leading-none', isActive ? 'text-[var(--t-text)]' : 'text-[var(--t-text-muted)]/80')}>{theme.name}</p>
                    <p className="text-[10px] text-[var(--t-text-muted)]/60 mt-0.5 truncate font-normal">{theme.description}</p>
                  </div>
                  {isActive && (
                    <div
                      className="absolute top-2 right-2 w-2 h-2 rounded-full shadow-sm shadow-current"
                      style={{ backgroundColor: theme.preview }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Color customizer */}
        <div className="space-y-3 font-normal pt-4 border-t border-[var(--t-border)]">
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Accent Color</h4>
          <p className="text-xs text-[var(--t-text-muted)] mt-0.5 leading-normal">Choose an accent color for UI highlights, buttons, and gauges.</p>
          
          <div className="flex flex-wrap items-center gap-3">
            {[
              { hex: '#22d3ee', name: 'Cyan' },
              { hex: '#3b82f6', name: 'Blue' },
              { hex: '#38bdf8', name: 'Sky Blue' },
              { hex: '#10b981', name: 'Emerald' },
              { hex: '#a3e635', name: 'Lime' },
              { hex: '#f97316', name: 'Orange' },
              { hex: '#facc15', name: 'Yellow' },
              { hex: '#bd93f9', name: 'Purple' },
              { hex: '#f43f5e', name: 'Rose' },
            ].map((acc) => {
              const isActive = accentColor.toLowerCase() === acc.hex.toLowerCase();
              return (
                <button
                  key={acc.hex}
                  onClick={() => setAccentColor(acc.hex)}
                  className={cn(
                    'w-8 h-8 rounded-full border-2 transition-all relative cursor-pointer',
                    isActive ? 'border-[var(--t-text)] scale-110 shadow-[0_0_8px_var(--t-primary)]' : 'border-transparent hover:scale-105'
                  )}
                  style={{ backgroundColor: acc.hex }}
                  title={acc.name}
                />
              );
            })}
            
            {/* Custom Color Input */}
            <label
              className={cn(
                'w-8 h-8 rounded-full border-2 transition-all relative cursor-pointer flex items-center justify-center bg-[conic-gradient(at_top,_var(--tw-gradient-stops))] from-orange-600 via-indigo-600 to-emerald-500',
                ![
                  '#22d3ee', '#3b82f6', '#38bdf8', '#10b981', '#a3e635', '#f97316', '#facc15', '#bd93f9', '#f43f5e'
                ].some(hex => hex.toLowerCase() === accentColor.toLowerCase())
                  ? 'border-[var(--t-text)] scale-110 shadow-[0_0_8px_var(--t-primary)]'
                  : 'border-transparent hover:scale-105'
              )}
              title="Custom Color"
            >
              <input
                type="color"
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
              />
              <span className="text-[10px] font-bold text-[var(--t-text)] pointer-events-none">+</span>
            </label>
          </div>
        </div>

        {/* Unit System Selector */}
        <div className="space-y-3 font-normal pt-4 border-t border-[var(--t-border)]">
          <div>
            <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Unit System</h4>
            <p className="text-xs text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Toggle the unit system for displaying speed, elevation, and track distances in the charts and overlay previews.
            </p>
          </div>
          <div className="flex gap-2.5 max-w-md">
            {[
              { id: 'imperial', name: 'Imperial (MPH, FT)', desc: 'Miles per hour, feet' },
              { id: 'metric', name: 'Metric (KM/H, M)', desc: 'Kilometers per hour, meters' }
            ].map((sys) => {
              const isActive = unitSystem === sys.id;
              return (
                <button
                  key={sys.id}
                  onClick={() => setUnitSystem(sys.id as 'imperial' | 'metric')}
                  className={cn(
                    'flex-1 flex flex-col p-3.5 rounded-xl border text-left transition-all duration-150 cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8 text-[var(--t-text)] font-semibold'
                      : 'border-[var(--t-border)] bg-[var(--t-panel)] hover:border-[var(--t-text-muted)]/30 hover:bg-[var(--t-panel)] text-[var(--t-text-muted)]'
                  )}
                >
                  <span className="text-xs font-semibold leading-none">{sys.name}</span>
                  <span className="text-[9px] text-[var(--t-text-muted)]/60 mt-1">{sys.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Telemetry Smoothing */}
        <div className="space-y-3 font-normal pt-4 border-t border-[var(--t-border)]">
          <div>
            <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Telemetry Smoothing</h4>
            <p className="text-xs text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Smooth out high-frequency vibrations from phone sensors (e.g. from zippered cargo pockets) using a moving average filter for dials and gauge widgets.
            </p>
          </div>
          <div className="flex gap-2.5 max-w-md">
            {[
              { id: false, name: 'Raw Telemetry', desc: 'Unfiltered sensor values (highly responsive)' },
              { id: true, name: 'Smoothed HUD', desc: 'Apply 0.35s noise reduction filter (cleaner gauges)' }
            ].map((opt) => {
              const isActive = smoothWidgets === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  onClick={() => setSmoothWidgets(opt.id)}
                  className={cn(
                    'flex-1 flex flex-col p-3.5 rounded-xl border text-left transition-all duration-150 cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8 text-[var(--t-text)] font-semibold'
                      : 'border-[var(--t-border)] bg-[var(--t-panel)] hover:border-[var(--t-text-muted)]/30 hover:bg-[var(--t-panel)] text-[var(--t-text-muted)]'
                  )}
                >
                  <span className="text-xs font-semibold leading-none">{opt.name}</span>
                  <span className="text-[9px] text-[var(--t-text-muted)]/60 mt-1">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Timezone Selection */}
        <div className="space-y-3 font-normal pt-4 border-t border-[var(--t-border)]">
          <div>
            <h4 className="text-xs font-bold text-[var(--t-text)]">Project Display Timezone</h4>
            <p className="text-[10.5px] text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Select the timezone to display and format all video recording dates and HUD overlay timestamps.
              Defaults to your local computer's timezone.
            </p>
          </div>

          <div className="flex flex-col gap-3.5 max-w-md">
            <Select 
              value={displayTimezone} 
              onValueChange={(v) => setDisplayTimezone(v)}
            >
              <SelectTrigger className="w-full h-8 text-xs border-[var(--t-border)] bg-[var(--t-panel)] text-[var(--t-text)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-bg-alt)] border-[var(--t-border)] text-[var(--t-text)]">
                <SelectItem value={systemTimezone}>System Default ({systemTimezone})</SelectItem>
                <SelectItem value="UTC">UTC (Coordinated Universal Time)</SelectItem>
                <SelectItem value="America/New_York">US Eastern Time (EST/EDT)</SelectItem>
                <SelectItem value="America/Chicago">US Central Time (CST/CDT)</SelectItem>
                <SelectItem value="America/Denver">US Mountain Time (MST/MDT)</SelectItem>
                <SelectItem value="America/Los_Angeles">US Pacific Time (PST/PDT)</SelectItem>
                <SelectItem value="Europe/London">Greenwich Mean Time / BST (London)</SelectItem>
                <SelectItem value="Europe/Paris">Central European Time (CET/CEST)</SelectItem>
                <SelectItem value="Asia/Tokyo">Japan Standard Time (JST)</SelectItem>
                <SelectItem value="Australia/Sydney">Australian Eastern Time (AEST/AEDT)</SelectItem>
              </SelectContent>
            </Select>

            {/* Custom Timezone Input */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-[var(--t-text-muted)] uppercase font-semibold">Custom Timezone ID</span>
              <input
                type="text"
                placeholder="e.g. Europe/Berlin, America/Phoenix"
                className="w-full h-8 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded px-2.5 text-xs text-[var(--t-text)] placeholder:text-[var(--t-text-muted)]/30 focus:outline-none focus:border-[var(--t-text-muted)]/50 font-mono"
                value={displayTimezone}
                onChange={(e) => setDisplayTimezone(e.target.value)}
              />
              <span className="text-[9px] text-[var(--t-text-muted)]/60">
                Must be a valid IANA Time Zone database name.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
