import { Activity, Keyboard, Save, FolderOpen, Plus, Settings, Info } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Button } from '@/components/ui/button';
import { ProjectModal } from '@/components/config/ProjectModal';
import { SettingsModal } from '@/components/config/SettingsModal';
import { KeyboardHelpDialog } from '@/components/layout/KeyboardHelpDialog';
import { ProjectInfoPopover } from '@/components/layout/ProjectInfoPopover';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { generateId } from '@/lib/utils';

export function Header() {
  const setShowKeyboardHelp = useUIStore((s) => s.setShowKeyboardHelp);
  const setStep = useUIStore((s) => s.setStep);
  const projectName = useProjectStore((s) => s.projectName);
  const { projectId, lastSaved, projectFilePath } = useProjectStore();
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
      
      const projectFilePath = pStore.projectFilePath;

      // Probe video metadata if we have a video path and no metadata yet
      let videoMetadata = pStore.videoMetadata;
      if (!videoMetadata && pStore.videoFilePath) {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.probeVideo) {
          const probeResult = await electronAPI.probeVideo(pStore.videoFilePath);
          if (probeResult.success) {
            videoMetadata = probeResult.metadata;
            pStore.setVideoMetadata(videoMetadata);
          }
        }
      }

      const projectData = {
        id,
        name: projectName,
        updatedAt: saveTime,
        hudState,
        playbackState,
        videoFilePath: pStore.videoFilePath,
        detectedFilePaths,
        telemetryData,
        videoMetadata,
      };

      const electronAPI = (window as any).electronAPI;
      if (electronAPI && electronAPI.saveProjectFile) {
        const result = await electronAPI.saveProjectFile(projectName, projectData, projectFilePath);
        if (result.success) {
          if (!projectId) pStore.setProjectId(id);
          pStore.setLastSaved(saveTime);
          if (result.filePath) {
            pStore.setProjectFilePath(result.filePath);
            pStore.setProjectName(result.name);
          }
        }
      } else {
        const { saveProject } = await import('@/lib/db');
        await saveProject({
          ...projectData,
          videoHandle: pStore.videoHandle,
          dataDirHandle: pStore.dataDirHandle
        });
        if (!projectId) pStore.setProjectId(id);
        pStore.setLastSaved(saveTime);
      }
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
            onClick={async () => {
              const electronAPI = (window as any).electronAPI;
              if (electronAPI && electronAPI.loadProjectFile) {
                const result = await electronAPI.loadProjectFile();
                if (result && result.content) {
                  // Rehydrate state from loaded JSON
                  const p = result.content;
                  const pStore = useProjectStore.getState();
                  
                  try {
                    let videoDuration = 300;
                    if (p.videoFilePath) {
                      const res = await electronAPI.readFile(p.videoFilePath);
                      if (res.success) {
                        const file = new File([res.buffer], p.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
                        pStore.setVideoFile(file);
                        pStore.setVideoFilePath(p.videoFilePath);

                        const videoUrl = URL.createObjectURL(file);
                        videoDuration = await new Promise<number>((resolve) => {
                          const v = document.createElement('video');
                          v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
                          v.onerror = () => { resolve(300); URL.revokeObjectURL(videoUrl); };
                          v.src = videoUrl;
                        });
                        usePlaybackStore.getState().setDuration(videoDuration);
                      }
                    }

                    if (p.telemetryData) {
                      useTelemetryStore.getState().setData(p.telemetryData as any);
                      if (p.detectedFilePaths) {
                        const files = p.detectedFilePaths.map((df: any) => {
                          const file = new File([], df.name, { type: 'text/csv' });
                          try { Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true }); }
                          catch { (file as any).path = df.path; }
                          return { sensor: df.sensor, file };
                        });
                        pStore.setDetectedFiles(files);
                      }
                    }

                    pStore.setProjectId(p.id);
                    pStore.setProjectName(p.name);
                    pStore.setProjectFilePath(result.filePath);
                    pStore.setLastSaved(p.updatedAt);
                    localStorage.setItem('hud-storage', p.hudState);
                    localStorage.setItem('playback-storage', p.playbackState);
                    
                    useHUDStore.persist.rehydrate();
                    usePlaybackStore.persist.rehydrate();
                    
                    useUIStore.getState().setStep('sync');
                  } catch (err) {
                    console.error('Failed to load project native', err);
                  }
                }
              } else {
                setModalMode('load');
              }
            }}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="text-xs">Load Project</span>
          </Button>
          {lastSaved && (
            <span 
              className="text-xs text-white/40 mr-1 select-none cursor-help hover:text-white/60 transition-colors"
              title={projectPath ? `Saved to: ${projectPath}` : 'Saved locally'}
            >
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
          
          {/* Project info popover */}
          <ProjectInfoPopover />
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
