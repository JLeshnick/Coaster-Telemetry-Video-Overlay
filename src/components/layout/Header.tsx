import { Activity, Keyboard, Save, FolderOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Button } from '@/components/ui/button';
import { ThemePicker } from '@/components/config/ThemePicker';
import { ProjectModal } from '@/components/config/ProjectModal';
import { KeyboardHelpDialog } from '@/components/layout/KeyboardHelpDialog';

export function Header() {
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);
  const setStep = useUIStore((s) => s.setStep);
  const projectName = useProjectStore((s) => s.projectName);
  const [modalMode, setModalMode] = useState<'save' | 'load' | null>(null);

  const handleNewProject = () => {
    if (window.confirm('Are you sure you want to start a new project? Any unsaved changes will be lost.')) {
      useHUDStore.getState().reset();
      usePlaybackStore.getState().reset();
      useProjectStore.getState().reset();
      setStep('upload');
    }
  };

  return (
    <>
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-black/40 backdrop-blur-sm shrink-0">
        <div className="flex items-center gap-2.5">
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
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/5 text-white/70 hover:text-white gap-1.5 h-8 px-3"
            onClick={handleNewProject}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="text-xs">New Project</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/5 text-white/70 hover:text-white gap-1.5 h-8 px-3"
            onClick={() => setModalMode('load')}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="text-xs">Load Project</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/5 text-white/70 hover:text-white gap-1.5 h-8 px-3"
            onClick={() => setModalMode('save')}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="text-xs">Save Project</span>
          </Button>
          
          <div className="w-px h-4 bg-white/20 mx-1" />
          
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

      <ProjectModal
        isOpen={modalMode !== null}
        mode={modalMode || 'save'}
        onClose={() => setModalMode(null)}
      />

      <KeyboardHelpDialog />
    </>
  );
}
