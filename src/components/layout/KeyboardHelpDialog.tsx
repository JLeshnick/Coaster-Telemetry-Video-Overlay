import { useUIStore } from '@/stores/useUIStore';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

/** Keep in sync with the bindings in src/hooks/useKeyboardShortcuts.ts */
const SHORTCUTS: Array<{ keys: string[]; description: string }> = [
  { keys: ['Space'], description: 'Play / pause video' },
  { keys: ['←', '→'], description: 'Seek 1 second' },
  { keys: ['Shift', '←', '→'], description: 'Seek 5 seconds' },
  { keys: ['[', ']'], description: 'Nudge sync offset by 0.05s' },
  { keys: ['Shift', '[', ']'], description: 'Nudge sync offset by 0.5s' },
];

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.75rem] items-center justify-center rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs font-medium text-white/90 shadow-sm">
      {children}
    </kbd>
  );
}

export function KeyboardHelpDialog() {
  const showKeyboardHelp = useUIStore((s) => s.showKeyboardHelp);
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);

  return (
    <Dialog open={showKeyboardHelp} onOpenChange={setShowKeyboardHelp}>
      <DialogContent className="bg-theme-card border-theme-card text-theme">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription className="text-white/50">
            Available during the Sync, Design, and Export steps.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 divide-y divide-white/5">
          {SHORTCUTS.map((s) => (
            <div key={s.description} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-white/70">{s.description}</span>
              <div className="flex items-center gap-1.5">
                {s.keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
