import { Activity, Keyboard, Save, FolderOpen, Plus, Settings, Undo, Redo } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Button } from '@/components/ui/button';
import { ProjectModal } from '@/components/config/ProjectModal';
import { SettingsModal } from '@/components/config/SettingsModal';
import { KeyboardHelpDialog } from '@/components/layout/KeyboardHelpDialog';
import { ProjectInfoPopover } from '@/components/layout/ProjectInfoPopover';
import { StepNav } from '@/components/layout/StepNav';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function Header() {
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);
  const setStep = useUIStore((s) => s.setStep);
  const step = useUIStore((s) => s.step);
  const projectName = useProjectStore((s) => s.projectName);
  const { lastSaved, projectFilePath } = useProjectStore();
  const { undo, redo, history, future } = useHUDStore();
  const [modalMode, setModalMode] = useState<'save' | 'load' | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [projectPath, setProjectPath] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (projectFilePath) {
      setProjectPath(projectFilePath);
    } else {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        electronAPI.getSettings().then((s: any) => {
          if (s && s.projectsDir && projectName) {
            setProjectPath(`${s.projectsDir}/${projectName}.json`);
          } else {
            setProjectPath(null);
          }
        });
      }
    }
  }, [projectFilePath, projectName]);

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
    setStep('start');
    setConfirmOpen(false);
  };

  const handleLoadClick = async () => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI && electronAPI.loadProjectFile) {
      const result = await electronAPI.loadProjectFile();
      if (result && result.content) {
        const { rehydrateProject } = await import('@/lib/project-loader');
        const res = await rehydrateProject(result.content, {
          electronAPI,
          alreadyResolved: true,
          filePath: result.filePath,
        });
        useUIStore.getState().setStep(res.landingStep);
      }
    } else {
      setModalMode('load');
    }
  };

  const [showProjectMenu, setShowProjectMenu] = useState(false);

  return (
    <>
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-black/40 backdrop-blur-sm shrink-0 relative z-50">
        <div className="flex items-center gap-2.5 shrink-0">
          <Activity className="w-5 h-5" style={{ color: 'var(--t-primary)' }} />
          <h1 className="text-base font-semibold tracking-tight text-white flex items-center">
            Coaster HUD Studio
            {projectName && (
              <span className="ml-3 px-2 py-0.5 rounded-full bg-white/10 text-xs font-medium text-white/70">
                {projectName}
              </span>
            )}
          </h1>
        </div>

        {/* Middle: Step Navigation Ribbon */}
        <div className="flex-1 flex items-center justify-center">
          <StepNav />
        </div>

        {/* Right side: File ops & actions */}
        <div className="flex items-center justify-end gap-2 shrink-0 border-l border-white/10 pl-4">
          
          {/* Unified Project Dropdown Menu */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              className="border-white/20 bg-white/5 text-white/70 hover:text-white gap-1.5 h-8 px-3 cursor-pointer"
              onClick={() => setShowProjectMenu(!showProjectMenu)}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="text-xs">Project</span>
              <span className="text-[10px] text-white/30 ml-0.5">▼</span>
            </Button>
            
            {showProjectMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowProjectMenu(false)} />
                <div className="absolute right-0 mt-1.5 w-44 rounded-lg border border-[var(--t-border-card)] bg-[var(--t-card)] p-1.5 shadow-xl z-50 animate-in fade-in slide-in-from-top-1 duration-100">
                  <button
                    onClick={() => { handleNewProject(); setShowProjectMenu(false); }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text-muted)] hover:bg-[var(--t-btn-hover)] hover:text-[var(--t-text)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>New Project</span>
                  </button>
                  <button
                    onClick={() => { handleLoadClick(); setShowProjectMenu(false); }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text-muted)] hover:bg-[var(--t-btn-hover)] hover:text-[var(--t-text)] cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>Load Project</span>
                  </button>
                  <button
                    onClick={() => { handleSaveClick(); setShowProjectMenu(false); }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--t-text-muted)] hover:bg-[var(--t-btn-hover)] hover:text-[var(--t-text)] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                    <span>Save Project</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {lastSaved && (
            <span 
              className="text-xs text-white/40 mr-1 select-none cursor-help hover:text-white/60 transition-colors hidden md:inline"
              title={projectPath ? `Saved to: ${projectPath}` : 'Saved locally'}
            >
              Last saved at {formatLastSaved(lastSaved)}
            </span>
          )}
          
          {/* Undo/Redo — always in layout, dimmed on non-design steps */}
          <div className={`flex items-center gap-1 transition-opacity duration-200 ${step === 'design' ? 'opacity-100' : 'opacity-30 pointer-events-none'}`}>
            <Button
              variant="outline"
              size="icon"
              disabled={step !== 'design' || history.length === 0}
              className="w-8 h-8 border-white/20 bg-white/5 text-white/70 hover:text-white disabled:opacity-30 cursor-pointer"
              title="Undo (Cmd+Z)"
              onClick={undo}
            >
              <Undo className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              disabled={step !== 'design' || future.length === 0}
              className="w-8 h-8 border-white/20 bg-white/5 text-white/70 hover:text-white disabled:opacity-30 cursor-pointer mr-1"
              title="Redo (Cmd+Shift+Z)"
              onClick={redo}
            >
              <Redo className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="w-px h-4 bg-white/20 mx-1" />
          <Button
            variant="ghost"
            size="sm"
            className="text-white/40 hover:text-white gap-1.5 h-8 px-2"
            onClick={() => setShowSettings(true)}
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="text-xs hidden sm:inline">Settings</span>
          </Button>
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

      <ProjectModal
        isOpen={modalMode !== null}
        mode={modalMode || 'save'}
        onClose={() => setModalMode(null)}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="bg-theme-card border-theme-card text-theme max-w-sm">
          <DialogHeader>
            <DialogTitle>Start New Project?</DialogTitle>
            <DialogDescription className="text-white/60 text-sm mt-1">
              Are you sure you want to start a new project? Any unsaved changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} className="border-white/10 text-white hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={triggerNewProject} className="bg-red-600 hover:bg-red-500 text-white">
              Start New
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <KeyboardHelpDialog />
    </>
  );
}
