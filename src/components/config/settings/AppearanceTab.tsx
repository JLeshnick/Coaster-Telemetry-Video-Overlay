import { useThemeStore, THEMES } from '@/stores/useThemeStore';
import { cn } from '@/lib/utils';

export function AppearanceTab() {
  const { themeId, setTheme } = useThemeStore();

  return (
    <div className="flex-1 overflow-y-auto p-6 font-sans">
      <div className="max-w-3xl space-y-6 text-left">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white">Appearance</h3>
          <p className="text-xs text-white/45 font-normal">Customize the color theme and visual style of Coaster HUD Studio.</p>
        </div>

        {/* Theme Grid */}
        <div className="space-y-3 font-normal">
          <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Color Theme</h4>
          <div className="grid grid-cols-3 gap-2.5">
            {THEMES.map((theme) => {
              const isActive = themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => setTheme(theme.id)}
                  className={cn(
                    'relative flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all duration-150 group cursor-pointer',
                    isActive
                      ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8'
                      : 'border-white/6 bg-white/3 hover:border-white/15 hover:bg-white/6'
                  )}
                >
                  {/* Color swatch */}
                  <div
                    className="w-8 h-8 rounded-lg shrink-0 ring-1 ring-white/10 shadow-md"
                    style={{ background: theme.preview }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className={cn('text-xs font-semibold leading-none', isActive ? 'text-white' : 'text-white/80')}>{theme.name}</p>
                    <p className="text-[10px] text-white/40 mt-0.5 truncate font-normal">{theme.description}</p>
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

        {/* Active theme preview badge */}
        <div className="flex items-center gap-3 p-3.5 bg-white/3 border border-white/8 rounded-xl font-normal">
          <div
            className="w-5 h-5 rounded-full ring-1 ring-white/15 shrink-0"
            style={{ background: THEMES.find(t => t.id === themeId)?.preview }}
          />
          <div>
            <p className="text-xs text-white/70">
              Active theme: <span className="font-bold text-white">{THEMES.find(t => t.id === themeId)?.name}</span>
            </p>
            <p className="text-[10px] text-white/35 mt-0.5">{THEMES.find(t => t.id === themeId)?.description}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
