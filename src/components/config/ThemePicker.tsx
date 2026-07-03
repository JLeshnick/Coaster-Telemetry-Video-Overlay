import { Palette } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { useThemeStore, THEMES } from '@/stores/useThemeStore';
import { cn } from '@/lib/utils';

export function ThemePicker() {
  const { themeId, setTheme } = useThemeStore();
  const current = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-theme-muted hover:text-theme h-8 px-2"
        >
          <div
            className="w-3 h-3 rounded-full ring-1 ring-white/20"
            style={{ background: current.preview }}
          />
          <Palette className="w-3.5 h-3.5" />
          <span className="text-xs hidden sm:inline">{current.name}</span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-52 p-2 bg-theme-card border border-theme-card"
      >
        <p className="text-xs text-theme-muted uppercase tracking-wider px-2 pb-2">Theme</p>
        <div className="space-y-0.5">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              onClick={() => setTheme(theme.id)}
              className={cn(
                'w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left transition-colors',
                themeId === theme.id
                  ? 'bg-white/10 text-theme'
                  : 'text-theme-muted hover:bg-white/5 hover:text-theme',
              )}
            >
              <div
                className="w-4 h-4 rounded-full shrink-0 ring-1 ring-white/10"
                style={{ background: theme.preview }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium leading-none text-theme">{theme.name}</p>
                <p className="text-xs text-theme-muted mt-0.5 truncate">{theme.description}</p>
              </div>
              {themeId === theme.id && (
                <div
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: theme.preview }}
                />
              )}
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
