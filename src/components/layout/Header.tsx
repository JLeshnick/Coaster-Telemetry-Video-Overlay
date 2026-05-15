import { Activity, Keyboard } from 'lucide-react';
import { useUIStore } from '@/stores/useUIStore';
import { Button } from '@/components/ui/button';
import { ThemePicker } from '@/components/config/ThemePicker';

export function Header() {
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);

  return (
    <header className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-black/40 backdrop-blur-sm shrink-0">
      <div className="flex items-center gap-2.5">
        <Activity className="w-5 h-5" style={{ color: 'var(--t-primary)' }} />
        <h1 className="text-base font-semibold tracking-tight text-white">
          Coaster HUD Studio
        </h1>
      </div>
      <div className="flex items-center gap-1">
        <ThemePicker />
        <Button
          variant="ghost"
          size="sm"
          className="text-white/40 hover:text-white gap-1.5 h-8 px-2"
          onClick={() => setShowKeyboardHelp(true)}
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span className="text-xs hidden sm:inline">Shortcuts</span>
        </Button>
      </div>
    </header>
  );
}
