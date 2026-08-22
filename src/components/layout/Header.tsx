import { useState, useEffect } from 'react';
import {
  Save,
  FolderOpen,
  Plus,
  Settings,
  Undo,
  Redo,
  RotateCcw,
  Sun,
  Moon,
  Download,
  ChevronDown,
  FileJson,
  Video,
} from 'lucide-react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { ProjectModal } from '@/components/config/ProjectModal';
import { SettingsModal } from '@/components/config/SettingsModal';
import { KeyboardHelpDialog } from '@/components/layout/KeyboardHelpDialog';
import { StepNav } from '@/components/layout/StepNav';
import { CoasterIcon } from '@/components/icons/CoasterIcon';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const GithubIcon = ({ className, style }: { className?: string; style?: React.CSSProperties }) => (
  <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);

export function Header() {
  const setStep = useUIStore((s) => s.setStep);
  const step = useUIStore((s) => s.step);
  const projectName = useProjectStore((s) => s.projectName);
  const isReady = useTelemetryStore((s) => s.isReady);
  const { lastSaved } = useProjectStore();
  const { undo, redo, history, future, reset: resetHUD } = useHUDStore();
  const { themeId, setTheme } = useThemeStore();
  const isDark = themeId === 'dark';

  const [modalMode, setModalMode] = useState<'save' | 'load' | null>(null);
  const [lastModalMode, setLastModalMode] = useState<'save' | 'load'>('load');
  const [showSettings, setShowSettings] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  useEffect(() => {
    if (modalMode) {
      setLastModalMode(modalMode);
    }
  }, [modalMode]);

  const handleSaveClick = async () => {
    if (projectName) {
      const { saveActiveProject } = await import('@/lib/project-saver');
      await saveActiveProject();
    } else {
      setModalMode('save');
    }
  };

  const formatLastSaved = (ts: number | null) => {
    if (!ts) return null;
    const date = new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const handleNewProject = () => {
    setConfirmOpen(true);
  };

  const triggerNewProject = () => {
    useHUDStore.getState().reset();
    usePlaybackStore.getState().reset();
    useProjectStore.getState().reset();
    localStorage.removeItem('hud-storage');
    localStorage.removeItem('playback-storage');
    setStep('start');
    setConfirmOpen(false);
  };

  const handleResetHUD = () => {
    resetHUD();
    setResetConfirmOpen(false);
  };

  return (
    <>
      <header
        className="h-[54px] px-4 flex items-center justify-between border-b flex-shrink-0 relative z-50 select-none box-border w-full"
        style={{
          borderColor: 'var(--t-border)',
          backgroundColor: 'var(--t-bg)',
        }}
      >
        {/* Left: Logo & Studio Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setStep('start')}
            className="flex items-center gap-2 cursor-pointer bg-transparent border-0 p-0 text-left"
          >
            <CoasterIcon className="w-10 h-7 shrink-0" style={{ color: 'var(--t-primary)' }} />
            <div className="flex flex-col min-w-0 justify-center">
              <div className="flex items-center gap-2">
                <span
                  className="font-extrabold text-[13.5px] tracking-tight leading-none truncate"
                  style={{ color: 'var(--t-text)' }}
                >
                  Coaster HUD Studio
                </span>
                {projectName && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--t-panel)] border border-[var(--t-border)] text-[10.5px] font-semibold text-[var(--t-primary)] truncate max-w-[140px]">
                    {projectName}
                  </span>
                )}
              </div>
              <span
                className="text-[9.5px] tracking-wide leading-tight mt-0.5 truncate hidden md:inline-block"
                style={{ color: 'var(--t-text-muted)' }}
              >
                Live POV Telemetry & HUD Overlay Studio
              </span>
            </div>
          </button>
        </div>

        {/* Center: Wizard Step Navigation (Visible when not on start screen) */}
        {step !== 'start' && (
          <div className="flex items-center justify-center">
            <StepNav />
          </div>
        )}

        {/* Right Header Actions */}
        <div className="flex items-center gap-2">
          
          {/* Quick Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold cursor-pointer transition-all duration-150 border shadow-xs"
              style={{
                backgroundColor: 'var(--t-primary)',
                color: 'var(--t-on-primary)',
                borderColor: 'var(--t-primary)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${
                  showExportMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showExportMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                <div
                  className="absolute right-0 mt-1.5 w-52 rounded-lg border p-1.5 shadow-2xl z-50 animate-in fade-in slide-in-from-top-1 duration-100"
                  style={{
                    backgroundColor: 'var(--t-card)',
                    borderColor: 'var(--t-border)',
                  }}
                >
                  <button
                    onClick={() => {
                      setStep('export');
                      setShowExportMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <div className="flex flex-col">
                      <span className="font-semibold">Render Video Overlay</span>
                      <span className="text-[10px] text-[var(--t-text-muted)]">Configure resolution, fps & encode</span>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      handleSaveClick();
                      setShowExportMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer mt-0.5 border-t border-[var(--t-border)]"
                  >
                    <FileJson className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <div className="flex flex-col">
                      <span className="font-semibold">Export Project JSON</span>
                      <span className="text-[10px] text-[var(--t-text-muted)]">Download project file backup</span>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Project Management Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowProjectMenu(!showProjectMenu)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-semibold text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all cursor-pointer"
              style={{
                borderColor: 'var(--t-border)',
                backgroundColor: 'var(--t-bg-alt)',
              }}
            >
              <FolderOpen className="w-3.5 h-3.5 text-[var(--t-primary)]" />
              <span className="hidden sm:inline">Project</span>
              <ChevronDown className="w-3 h-3 text-[var(--t-text-muted)]" />
            </button>

            {showProjectMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowProjectMenu(false)} />
                <div
                  className="absolute right-0 mt-1.5 w-44 rounded-lg border p-1.5 shadow-2xl z-50 animate-in fade-in slide-in-from-top-1 duration-100"
                  style={{
                    backgroundColor: 'var(--t-card)',
                    borderColor: 'var(--t-border)',
                  }}
                >
                  <button
                    onClick={() => {
                      handleNewProject();
                      setShowProjectMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>New Project</span>
                  </button>
                  <button
                    onClick={() => {
                      setModalMode('load');
                      setShowProjectMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>Load Project</span>
                  </button>
                  <button
                    onClick={() => {
                      handleSaveClick();
                      setShowProjectMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>Save Project</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Last Saved indicator */}
          {lastSaved && (
            <span
              className="text-[11px] text-[var(--t-text-muted)] mr-1 hidden lg:inline"
              title="Timestamp of last save"
            >
              Saved {formatLastSaved(lastSaved)}
            </span>
          )}

          {/* Undo / Redo controls */}
          <div
            className={`flex items-center gap-0.5 border rounded-md p-0.5 transition-opacity ${
              step === 'design' ? 'opacity-100' : 'opacity-30 pointer-events-none'
            }`}
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            <button
              disabled={step !== 'design' || history.length === 0}
              onClick={undo}
              title="Undo (Cmd+Z)"
              className="w-7 h-7 flex items-center justify-center rounded text-[var(--t-text)] hover:bg-[var(--t-panel)] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
            >
              <Undo className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={step !== 'design' || future.length === 0}
              onClick={redo}
              title="Redo (Cmd+Shift+Z)"
              className="w-7 h-7 flex items-center justify-center rounded text-[var(--t-text)] hover:bg-[var(--t-panel)] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
            >
              <Redo className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Reset HUD Layout to Defaults */}
          <button
            onClick={() => setResetConfirmOpen(true)}
            title="Reset HUD layout & widgets to default"
            className="flex items-center gap-1.5 px-2.5 h-[34px] rounded-md border text-[12px] font-semibold text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all cursor-pointer"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          {/* Light / Dark Mode Toggle */}
          <button
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            title="Toggle Light / Dark Mode"
            className="w-[34px] h-[34px] flex items-center justify-center rounded-md border text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all cursor-pointer"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Settings Modal Trigger */}
          <button
            onClick={() => setShowSettings(true)}
            title="Settings & Appearance"
            className="w-[34px] h-[34px] flex items-center justify-center rounded-md border text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all cursor-pointer"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* GitHub Repo Link */}
          <a
            href="https://github.com/JLeshnick/Coaster-Telemetry-Video-Overlay"
            target="_blank"
            rel="noopener noreferrer"
            title="View on GitHub"
            className="w-[34px] h-[34px] flex items-center justify-center rounded-md border text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all cursor-pointer"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            <GithubIcon className="w-4 h-4" />
          </a>
        </div>
      </header>

      <ProjectModal
        isOpen={modalMode !== null}
        mode={lastModalMode}
        onClose={() => setModalMode(null)}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
      />

      {/* New Project Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          className="max-w-sm"
          style={{
            backgroundColor: 'var(--t-card)',
            borderColor: 'var(--t-border)',
            color: 'var(--t-text)',
          }}
        >
          <DialogHeader>
            <DialogTitle>Start New Project?</DialogTitle>
            <DialogDescription className="text-sm mt-1 text-[var(--t-text-muted)]">
              Are you sure you want to start a new project? Any unsaved telemetry or HUD changes will be reset.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <button
              onClick={() => setConfirmOpen(false)}
              className="px-3 py-1.5 rounded-md border text-xs font-semibold text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
              style={{ borderColor: 'var(--t-border)' }}
            >
              Cancel
            </button>
            <button
              onClick={triggerNewProject}
              className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
            >
              Start New
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset HUD Layout Confirmation Dialog */}
      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent
          className="max-w-sm"
          style={{
            backgroundColor: 'var(--t-card)',
            borderColor: 'var(--t-border)',
            color: 'var(--t-text)',
          }}
        >
          <DialogHeader>
            <DialogTitle>Reset HUD Layout?</DialogTitle>
            <DialogDescription className="text-sm mt-1 text-[var(--t-text-muted)]">
              This will reset all widget configurations, positions, and sizing to default values.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <button
              onClick={() => setResetConfirmOpen(false)}
              className="px-3 py-1.5 rounded-md border text-xs font-semibold text-[var(--t-text)] hover:bg-[var(--t-panel)] cursor-pointer"
              style={{ borderColor: 'var(--t-border)' }}
            >
              Cancel
            </button>
            <button
              onClick={handleResetHUD}
              className="px-3 py-1.5 rounded-md bg-[var(--t-primary)] text-[var(--t-on-primary)] text-xs font-semibold cursor-pointer"
            >
              Reset to Defaults
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <KeyboardHelpDialog />
    </>
  );
}
