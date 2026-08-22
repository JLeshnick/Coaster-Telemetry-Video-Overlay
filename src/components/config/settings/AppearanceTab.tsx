import { useThemeStore, THEMES } from '@/stores/useThemeStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useUIStore } from '@/stores/useUIStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { HUD_PRESET_THEMES } from '@/lib/constants';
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
  const { widgets, updateWidget } = useHUDStore();

  const systemTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';

  const handleApplyPresetHUDTheme = (theme: typeof HUD_PRESET_THEMES[0]) => {
    setAccentColor(theme.accent);
    widgets.forEach((w) => {
      updateWidget(w.id, {
        color: theme.swatch[1] || theme.accent,
        fontColor: theme.swatch[2] || '#ffffff',
        bgColor: theme.swatch[0] || '#09090b',
        opacity: 0.88,
      });
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 font-sans">
      <div className="max-w-3xl space-y-6 text-left">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[var(--t-text)]">Appearance & Theming</h3>
          <p className="text-xs text-[var(--t-text-muted)] font-normal">
            Customize application interface themes, HUD color presets, and display units.
          </p>
        </div>

        {/* Studio Color Mode */}
        <div className="space-y-3 font-normal">
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">
            Application Color Mode
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            {THEMES.map((theme) => {
              const isActive = themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => setTheme(theme.id)}
                  className={cn(
                    'relative flex items-center gap-3 p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/10 text-[var(--t-text)]'
                      : 'border-[var(--t-border)] bg-[var(--t-card)] hover:border-[var(--t-text-muted)]/30 text-[var(--t-text-muted)]'
                  )}
                >
                  <div
                    className="w-7 h-7 rounded-lg shrink-0 border"
                    style={{ background: theme.preview, borderColor: 'var(--t-border)' }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className={cn('text-xs font-semibold leading-none', isActive ? 'text-[var(--t-text)]' : 'text-[var(--t-text-muted)]')}>
                      {theme.name}
                    </p>
                    <p className="text-[10px] text-[var(--t-text-muted)] mt-0.5 truncate">
                      {theme.description}
                    </p>
                  </div>
                  {isActive && (
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--t-primary)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* HUD Preset Color Themes */}
        <div className="space-y-3 font-normal pt-4 border-t" style={{ borderColor: 'var(--t-border)' }}>
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">
            HUD Preset Color Themes (Baseball Scorecard Palette)
          </h4>
          <p className="text-xs text-[var(--t-text-muted)] leading-normal">
            Apply coordinated color palettes across all overlay dials, friction circles, readouts, and track plots.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            {HUD_PRESET_THEMES.map((t) => {
              const isSelected = accentColor.toLowerCase() === t.accent.toLowerCase();
              return (
                <button
                  key={t.id}
                  onClick={() => handleApplyPresetHUDTheme(t)}
                  className={`flex items-center gap-3 p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/10 text-[var(--t-text)]'
                      : 'border-[var(--t-border)] bg-[var(--t-card)] text-[var(--t-text)] hover:bg-[var(--t-panel)]'
                  }`}
                >
                  {/* Swatch */}
                  <div className="flex gap-0.5 shrink-0">
                    {t.swatch.map((col, i) => (
                      <div
                        key={i}
                        className="rounded-xs border border-black/20"
                        style={{
                          width: i === 0 ? '14px' : '8px',
                          height: '22px',
                          backgroundColor: col,
                        }}
                      />
                    ))}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold leading-tight truncate">
                      {t.name}
                    </div>
                    <div className="text-[9px] text-[var(--t-text-muted)] mt-0.5 truncate">
                      {t.description}
                    </div>
                  </div>

                  {isSelected && (
                    <div
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--t-primary)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Color customizer */}
        <div className="space-y-3 font-normal pt-4 border-t" style={{ borderColor: 'var(--t-border)' }}>
          <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">
            Custom Accent Color
          </h4>
          <p className="text-xs text-[var(--t-text-muted)] leading-normal">
            Fine-tune the primary UI highlight and active gauge color.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {[
              { hex: '#6366f1', name: 'Indigo (Baseball Studio)' },
              { hex: '#22d3ee', name: 'Cyan' },
              { hex: '#3b82f6', name: 'Blue' },
              { hex: '#10b981', name: 'Emerald' },
              { hex: '#f59e0b', name: 'Amber' },
              { hex: '#ef4444', name: 'Red' },
              { hex: '#ec4899', name: 'Pink' },
              { hex: '#8b5cf6', name: 'Purple' },
            ].map((acc) => {
              const isActive = accentColor.toLowerCase() === acc.hex.toLowerCase();
              return (
                <button
                  key={acc.hex}
                  onClick={() => setAccentColor(acc.hex)}
                  className={cn(
                    'w-7 h-7 rounded-full border-2 transition-all relative cursor-pointer',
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
                'w-7 h-7 rounded-full border-2 transition-all relative cursor-pointer flex items-center justify-center bg-[conic-gradient(at_top,_var(--tw-gradient-stops))] from-orange-600 via-indigo-600 to-emerald-500',
                ![
                  '#6366f1', '#22d3ee', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6'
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
              <span className="text-[10px] font-bold text-white pointer-events-none">+</span>
            </label>
          </div>
        </div>

        {/* Unit System Selector */}
        <div className="space-y-3 font-normal pt-4 border-t" style={{ borderColor: 'var(--t-border)' }}>
          <div>
            <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">
              Unit System
            </h4>
            <p className="text-xs text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Toggle between imperial and metric units across all HUD dials, chart axes, and export readouts.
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
                    'flex-1 flex flex-col p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/10 text-[var(--t-text)] font-semibold'
                      : 'border-[var(--t-border)] bg-[var(--t-card)] hover:border-[var(--t-text-muted)]/30 text-[var(--t-text-muted)]'
                  )}
                >
                  <span className="text-xs font-semibold leading-none">{sys.name}</span>
                  <span className="text-[9px] text-[var(--t-text-muted)] mt-1">{sys.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Telemetry Smoothing */}
        <div className="space-y-3 font-normal pt-4 border-t" style={{ borderColor: 'var(--t-border)' }}>
          <div>
            <h4 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">
              Telemetry Noise Filter
            </h4>
            <p className="text-xs text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Apply moving-average filtering to dampen phone accelerometer vibration noise on gauge needle movements.
            </p>
          </div>
          <div className="flex gap-2.5 max-w-md">
            {[
              { id: false, name: 'Raw Telemetry', desc: 'Unfiltered 60Hz sensor stream' },
              { id: true, name: 'Smoothed HUD', desc: '0.35s noise reduction filter' }
            ].map((opt) => {
              const isActive = smoothWidgets === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  onClick={() => setSmoothWidgets(opt.id)}
                  className={cn(
                    'flex-1 flex flex-col p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/10 text-[var(--t-text)] font-semibold'
                      : 'border-[var(--t-border)] bg-[var(--t-card)] hover:border-[var(--t-text-muted)]/30 text-[var(--t-text-muted)]'
                  )}
                >
                  <span className="text-xs font-semibold leading-none">{opt.name}</span>
                  <span className="text-[9px] text-[var(--t-text-muted)] mt-1">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Timezone Selection */}
        <div className="space-y-3 font-normal pt-4 border-t" style={{ borderColor: 'var(--t-border)' }}>
          <div>
            <h4 className="text-xs font-bold text-[var(--t-text)]">Project Display Timezone</h4>
            <p className="text-[10.5px] text-[var(--t-text-muted)] mt-0.5 leading-normal">
              Timezone used for formatting recorded timestamps on video overlays.
            </p>
          </div>

          <div className="flex flex-col gap-3 max-w-md">
            <Select 
              value={displayTimezone} 
              onValueChange={(v) => setDisplayTimezone(v)}
            >
              <SelectTrigger className="w-full h-8 text-xs border-[var(--t-border)] bg-[var(--t-card)] text-[var(--t-text)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
                <SelectItem value={systemTimezone}>System Default ({systemTimezone})</SelectItem>
                <SelectItem value="UTC">UTC (Coordinated Universal Time)</SelectItem>
                <SelectItem value="America/New_York">US Eastern Time (EST/EDT)</SelectItem>
                <SelectItem value="America/Chicago">US Central Time (CST/CDT)</SelectItem>
                <SelectItem value="America/Denver">US Mountain Time (MST/MDT)</SelectItem>
                <SelectItem value="America/Los_Angeles">US Pacific Time (PST/PDT)</SelectItem>
                <SelectItem value="Europe/London">Greenwich Mean Time (London)</SelectItem>
                <SelectItem value="Europe/Paris">Central European Time (Paris)</SelectItem>
                <SelectItem value="Asia/Tokyo">Japan Standard Time (Tokyo)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}
