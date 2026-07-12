import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AppSettings {
  projectsDir: string;
  defaultOpenDir: string;
  defaultExportDir: string;
}

interface PathsTabProps {
  settings: AppSettings;
  handleOpenDir: (dir: string) => void;
  handleSelectDir: (key: keyof AppSettings, title: string) => void;
}

export function PathsTab({ settings, handleOpenDir, handleSelectDir }: PathsTabProps) {
  return (
    <div className="flex-1 overflow-y-auto p-6 font-sans">
      <div className="max-w-2xl space-y-6 text-left">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[var(--t-text)]">Storage Directories</h3>
          <p className="text-xs text-[var(--t-text-muted)] font-normal">Manage default locations where the app reads and writes file assets.</p>
        </div>

        <div className="space-y-5 font-normal">
          {/* Projects Dir */}
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <span className="text-xs font-bold text-[var(--t-text)] block">Projects Directory</span>
                <p className="text-xxs text-[var(--t-text-muted)] mt-0.5 leading-relaxed max-w-md font-normal">
                  Default directory where JSON project overlays are saved and loaded from. Changing re-scans immediately.
                </p>
              </div>
              <button 
                onClick={() => handleOpenDir(settings.projectsDir)}
                className="text-[var(--t-primary)] hover:underline flex items-center gap-1 text-xxs font-semibold shrink-0 ml-4"
              >
                Open <ExternalLink className="w-3 h-3" />
              </button>
            </div>
            <div className="flex gap-2.5">
              <input
                type="text"
                readOnly
                value={settings.projectsDir}
                className="flex-1 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded-lg px-3 py-2 text-xs text-[var(--t-text-muted)] focus:outline-none font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                className="border-[var(--t-border)] hover:bg-[var(--t-panel)] text-[var(--t-text)] shrink-0 text-xs px-4 h-9"
                onClick={() => handleSelectDir('projectsDir', 'Select Projects Saving Directory')}
              >
                Change
              </Button>
            </div>
          </div>

          {/* Default Open Dir */}
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 space-y-3">
            <div>
              <span className="text-xs font-bold text-[var(--t-text)] block">Default Open Directory</span>
              <p className="text-xxs text-[var(--t-text-muted)] mt-0.5 leading-relaxed font-normal">
                Default folder that opens when uploading raw GoPro telemetry CSV folders or video files.
              </p>
            </div>
            <div className="flex gap-2.5">
              <input
                type="text"
                readOnly
                value={settings.defaultOpenDir}
                className="flex-1 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded-lg px-3 py-2 text-xs text-[var(--t-text-muted)] focus:outline-none font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                className="border-[var(--t-border)] hover:bg-[var(--t-panel)] text-[var(--t-text)] shrink-0 text-xs px-4 h-9"
                onClick={() => handleSelectDir('defaultOpenDir', 'Select Default Files Directory')}
              >
                Change
              </Button>
            </div>
          </div>

          {/* Default Export Dir */}
          <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 space-y-3">
            <div>
              <span className="text-xs font-bold text-[var(--t-text)] block">Default Export Directory</span>
              <p className="text-xxs text-[var(--t-text-muted)] mt-0.5 leading-relaxed font-normal">
                Default destination folder that opens when exporting POV videos with telemetry overlays.
              </p>
            </div>
            <div className="flex gap-2.5">
              <input
                type="text"
                readOnly
                value={settings.defaultExportDir}
                className="flex-1 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded-lg px-3 py-2 text-xs text-[var(--t-text-muted)] focus:outline-none font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                className="border-[var(--t-border)] hover:bg-[var(--t-panel)] text-[var(--t-text)] shrink-0 text-xs px-4 h-9"
                onClick={() => handleSelectDir('defaultExportDir', 'Select Default Export Directory')}
              >
                Change
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
