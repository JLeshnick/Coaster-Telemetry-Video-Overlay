import { Activity, Keyboard, Save, FolderOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Button } from '@/components/ui/button';
import { ThemePicker } from '@/components/config/ThemePicker';
import { ProjectModal } from '@/components/config/ProjectModal';
import { KeyboardHelpDialog } from '@/components/layout/KeyboardHelpDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { generateId } from '@/lib/utils';

export function Header() {
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);
  const setStep = useUIStore((s) => s.setStep);
  const projectName = useProjectStore((s) => s.projectName);
  const { projectId, lastSaved } = useProjectStore();
  const [modalMode, setModalMode] = useState<'save' | 'load' | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleSaveClick = async () => {
    if (projectName) {
      const hudState = localStorage.getItem('hud-storage') || '{}';
      const playbackState = localStorage.getItem('playback-storage') || '{}';
      const pStore = useProjectStore.getState();
      
      const detectedFilePaths = pStore.detectedFiles.map(d => ({
        sensor: d.sensor,
        path: (d.file as any).path || '',
        name: d.file.name
      }));

      const telemetryStore = useTelemetryStore.getState();
      const telemetryData = telemetryStore.timeline.length > 0 ? {
        timeline: telemetryStore.timeline,
        chartData: telemetryStore.chartData,
        trackPoints: telemetryStore.trackPoints,
        duration: telemetryStore.duration || 0,
        sensorCoverage: telemetryStore.sensorCoverage || {}
      } : null;

      const saveTime = Date.now();
      const id = projectId || generateId();
      
      const { saveProject } = await import('@/lib/db');
      await saveProject({
        id,
        name: projectName,
        updatedAt: saveTime,
        hudState,
        playbackState,
        videoHandle: pStore.videoHandle,
        dataDirHandle: pStore.dataDirHandle,
        videoFilePath: pStore.videoFilePath,
        detectedFilePaths,
        telemetryData
      });

      if (!projectId) {
        pStore.setProjectId(id);
      }
      pStore.setLastSaved(saveTime);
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
          {lastSaved && (
            <span className="text-xs text-white/40 mr-1 select-none">
              Last saved at {formatLastSaved(lastSaved)}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/5 text-white/70 hover:text-white gap-1.5 h-8 px-3"
            onClick={handleSaveClick}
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
