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
          <h3 className="text-base font-bold text-[var(--t-text)]">Application</h3>
          <p className="text-xs text-[var(--t-text-muted)] font-normal">Details about your Coaster HUD Studio installation, updates, and keyboard shortcuts.</p>
        </div>

        <div className="space-y-4 font-normal">
          {/* App Version Info */}
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-[var(--t-border)] pb-3">
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[var(--t-text)]">Software Version</span>
                <span className="text-[10px] text-[var(--t-text-muted)] mt-0.5 font-normal">
                  Coaster HUD Studio Release
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[var(--t-primary)]/10 border border-[var(--t-primary)]/20 text-xxs font-bold font-mono text-[var(--t-primary)]">
                  v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.0.9'}
                </span>
              </div>
            </div>

            {/* Build & Git Environment Info */}
            <div className="grid grid-cols-2 gap-3 py-1 text-xs border-b border-[var(--t-border)] pb-3">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-[var(--t-text-muted)] font-semibold uppercase tracking-wider">Active Branch</span>
                <span className="font-mono text-xxs text-[var(--t-text)] bg-[var(--t-bg-alt)] px-2 py-1 rounded border border-[var(--t-border)] w-fit font-bold">
                  {typeof __GIT_BRANCH__ !== 'undefined' ? __GIT_BRANCH__ : 'main'}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] text-[var(--t-text-muted)] font-semibold uppercase tracking-wider">Git Commit</span>
                <span className="font-mono text-xxs text-[var(--t-text)] bg-[var(--t-bg-alt)] px-2 py-1 rounded border border-[var(--t-border)] w-fit font-bold">
                  {typeof __GIT_COMMIT_HASH__ !== 'undefined' ? __GIT_COMMIT_HASH__ : 'dev'}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] text-[var(--t-text-muted)] font-bold uppercase tracking-wide">Update Manager</span>
              <div className="flex gap-3 items-center">
                <Button
                  size="sm"
                  className="bg-[var(--t-btn-bg)] hover:bg-[var(--t-btn-hover)] text-[var(--t-text)] font-semibold text-xs px-4 h-8 gap-1.5 shrink-0"
                  onClick={handleCheckForUpdates}
                  disabled={updateChecking}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                  Check for Updates
                </Button>
                {updateResult && (
                  <span className="text-xxs text-[var(--t-text-muted)] font-medium font-mono">{updateResult}</span>
                )}
              </div>
            </div>
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-[var(--t-border)] pb-3">
              <Keyboard className="w-4 h-4 text-[var(--t-text-muted)]" />
              <span className="text-xs font-bold text-[var(--t-text)]">Keyboard Shortcuts</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {KEYBOARD_SHORTCUTS.map((group) => (
                <div key={group.group} className="space-y-2">
                  <h5 className="text-[10px] font-bold text-[var(--t-text-muted)] opacity-70 uppercase tracking-wide">{group.group}</h5>
                  <div className="space-y-1.5 font-normal">
                    {group.shortcuts.map((sc) => (
                      <div key={sc.desc} className="flex items-center justify-between gap-3">
                        <span className="text-xxs text-[var(--t-text-muted)]">{sc.desc}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sc.keys.map((k, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-[var(--t-bg-alt)] border border-[var(--t-border)] text-[9px] font-mono font-bold text-[var(--t-text)]">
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
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 space-y-3">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-[var(--t-text)]">Troubleshooting</span>
              <p className="text-xxs text-[var(--t-text-muted)] mt-1 leading-relaxed font-normal">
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
          <div className="text-xxs text-[var(--t-text-muted)] opacity-60 space-y-1.5 leading-relaxed pt-1 font-normal">
            <p className="font-bold text-[var(--t-text)] opacity-70">Privacy & Disclaimers</p>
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
