import { RefreshCw, Keyboard } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AppTabProps {
  handleCheckForUpdates: () => void;
  updateChecking: boolean;
  updateResult: string | null;
  handleResetLocalStorage: () => void;
}

const KEYBOARD_SHORTCUTS = [
  { group: 'Playback', shortcuts: [
    { keys: ['Space'], desc: 'Play / Pause' },
    { keys: ['←'], desc: 'Seek back 5 seconds' },
    { keys: ['→'], desc: 'Seek forward 5 seconds' },
    { keys: ['Shift', '←'], desc: 'Seek back 1 second' },
    { keys: ['Shift', '→'], desc: 'Seek forward 1 second' },
  ]},
  { group: 'Project', shortcuts: [
    { keys: ['Cmd', 'S'], desc: 'Save project' },
    { keys: ['Cmd', 'O'], desc: 'Open / load project' },
  ]},
  { group: 'Interface', shortcuts: [
    { keys: ['?'], desc: 'Show keyboard shortcuts' },
    { keys: ['Esc'], desc: 'Close dialogs' },
  ]},
];

export function AppTab({ handleCheckForUpdates, updateChecking, updateResult, handleResetLocalStorage }: AppTabProps) {
  return (
    <div className="flex-1 overflow-y-auto p-6 font-sans">
      <div className="max-w-2xl space-y-6 text-left">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white">Application</h3>
          <p className="text-xs text-white/45 font-normal">Details about your Coaster HUD Studio installation, updates, and keyboard shortcuts.</p>
        </div>

        <div className="space-y-4 font-normal">
          {/* App Version Info */}
          <div className="bg-white/3 border border-white/8 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-white/6 pb-3">
              <div className="flex flex-col">
                <span className="text-xs font-bold text-white">Software Version</span>
                <span className="text-[10px] text-white/40 mt-0.5 font-normal">Desktop Application Release</span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[var(--t-primary)]/10 border border-[var(--t-primary)]/20 text-xxs font-bold text-[var(--t-primary)]">
                v1.0.1
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] text-white/50 font-bold uppercase tracking-wide">Update Manager</span>
              <div className="flex gap-3 items-center">
                <Button
                  size="sm"
                  className="bg-white/10 hover:bg-white/20 text-white font-semibold text-xs px-4 h-8 gap-1.5 shrink-0"
                  onClick={handleCheckForUpdates}
                  disabled={updateChecking}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                  Check for Updates
                </Button>
                {updateResult && (
                  <span className="text-xxs text-white/70 font-medium font-mono">{updateResult}</span>
                )}
              </div>
            </div>
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-white/6 pb-3">
              <Keyboard className="w-4 h-4 text-white/40" />
              <span className="text-xs font-bold text-white">Keyboard Shortcuts</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {KEYBOARD_SHORTCUTS.map((group) => (
                <div key={group.group} className="space-y-2">
                  <h5 className="text-[10px] font-bold text-white/35 uppercase tracking-wide">{group.group}</h5>
                  <div className="space-y-1.5 font-normal">
                    {group.shortcuts.map((sc) => (
                      <div key={sc.desc} className="flex items-center justify-between gap-3">
                        <span className="text-xxs text-white/55">{sc.desc}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sc.keys.map((k, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-white/8 border border-white/12 text-[9px] font-mono font-bold text-white/70">
                              {k}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Troubleshooting / Cache Reset */}
          <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">Troubleshooting</span>
              <p className="text-xxs text-white/40 mt-1 leading-relaxed font-normal">
                If you run into issues with the live preview or widgets getting misplaced, resetting the browser cache can clear stale layout configurations. 
                This will reload the application but your project files (.json) remain safe.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="border-red-500/20 hover:border-red-500/50 hover:bg-red-500/10 text-red-400 text-xs px-4 h-8"
              onClick={handleResetLocalStorage}
            >
              Reset Application Cache
            </Button>
          </div>

          {/* Privacy Disclaimers */}
          <div className="text-xxs text-white/25 space-y-1.5 leading-relaxed pt-1 font-normal">
            <p className="font-bold text-white/35">Privacy & Disclaimers</p>
            <p>
              Coaster HUD Studio processes and stores all data locally on your system. 
              No telemetry logs, CSV files, video tracks, or metadata are ever uploaded to remote servers.
            </p>
            <p>
              WebAssembly FFmpeg encoders are bundled locally in your installation. 
              Native encoding pipelines run directly within your local OS environment.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
