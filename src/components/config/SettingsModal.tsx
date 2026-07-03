import { useState, useEffect } from 'react';
import { Settings, Folder, ExternalLink, FileJson, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface AppSettings {
  projectsDir: string;
  defaultOpenDir: string;
  defaultExportDir: string;
}

interface LocalProject {
  id: string;
  name: string;
  filePath: string;
  updatedAt: number;
  videoFilePath?: string;
}

export function SettingsModal({ isOpen, onClose }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const electronAPI = (window as any).electronAPI;

  const loadSettingsAndProjects = async () => {
    if (!electronAPI) return;
    try {
      const activeSettings = await electronAPI.getSettings();
      setSettings(activeSettings);

      setLoadingProjects(true);
      const projectList = await electronAPI.listProjects();
      setProjects(projectList || []);
    } catch (err) {
      console.error('Failed to load settings or projects:', err);
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadSettingsAndProjects();
    }
  }, [isOpen]);

  const handleSelectDir = async (key: keyof AppSettings, title: string) => {
    if (!electronAPI || !settings) return;
    try {
      const selected = await electronAPI.selectDirectory(title);
      if (selected) {
        const updated = { ...settings, [key]: selected };
        const saved = await electronAPI.setSettings(updated);
        setSettings(saved);
        if (key === 'projectsDir') {
          // Re-load projects if projects directory changed
          setLoadingProjects(true);
          const projectList = await electronAPI.listProjects();
          setProjects(projectList || []);
          setLoadingProjects(false);
        }
      }
    } catch (err) {
      console.error('Failed to select directory:', err);
    }
  };

  const handleOpenDir = async (dirPath: string) => {
    if (!electronAPI) return;
    try {
      await electronAPI.openDirectory(dirPath);
    } catch (err) {
      console.error('Failed to open directory:', err);
    }
  };

  const handleLoadProject = async (proj: LocalProject) => {
    if (!electronAPI) return;
    const pStore = useProjectStore.getState();
    try {
      // Rehydrate state from loaded JSON
      const res = await electronAPI.readFile(proj.filePath);
      if (!res.success) throw new Error(res.error);

      // Parse project content
      const p = JSON.parse(new TextDecoder().decode(res.buffer));
      
      let videoDuration = 300;
      if (p.videoFilePath) {
        const videoRes = await electronAPI.readFile(p.videoFilePath);
        if (videoRes.success) {
          const file = new File([videoRes.buffer], p.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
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
      pStore.setProjectFilePath(proj.filePath);
      pStore.setLastSaved(p.updatedAt);
      localStorage.setItem('hud-storage', p.hudState);
      localStorage.setItem('playback-storage', p.playbackState);
      
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      
      useUIStore.getState().setStep('sync');
      onClose();
    } catch (err) {
      console.error('Failed to load project from settings:', err);
    }
  };

  const formatLastSaved = (ts: number) => {
    const date = new Date(ts);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[#0b0a14] border-white/10 text-white max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader className="flex flex-row items-center gap-2 border-b border-white/10 pb-4">
          <Settings className="w-5 h-5 text-[var(--t-primary)]" />
          <DialogTitle className="text-lg font-bold text-white">App Settings & Projects</DialogTitle>
        </DialogHeader>

        {settings ? (
          <div className="flex-1 overflow-y-auto space-y-6 py-4 pr-1">
            {/* Directories Section */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-white/80 uppercase tracking-wider">Storage Directories</h3>
              
              {/* Projects Dir */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60 font-medium">Projects Directory (JSON projects save here)</span>
                  <button 
                    onClick={() => handleOpenDir(settings.projectsDir)}
                    className="text-[var(--t-primary)] hover:underline flex items-center gap-1"
                  >
                    Open Folder <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={settings.projectsDir}
                    className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/80 focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xs px-3 h-8"
                    onClick={() => handleSelectDir('projectsDir', 'Select Projects Saving Directory')}
                  >
                    Browse
                  </Button>
                </div>
              </div>

              {/* Default Open Dir */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60 font-medium">Default Open Directory (for Video/CSV inputs)</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={settings.defaultOpenDir}
                    className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/80 focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xs px-3 h-8"
                    onClick={() => handleSelectDir('defaultOpenDir', 'Select Default Files Directory')}
                  >
                    Browse
                  </Button>
                </div>
              </div>

              {/* Default Export Dir */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60 font-medium">Default Export Directory (for finished videos)</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={settings.defaultExportDir}
                    className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/80 focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xs px-3 h-8"
                    onClick={() => handleSelectDir('defaultExportDir', 'Select Default Export Directory')}
                  >
                    Browse
                  </Button>
                </div>
              </div>
            </div>

            {/* Saved Projects List */}
            <div className="border-t border-white/10 pt-5 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-semibold text-white/80 uppercase tracking-wider">Available Projects</h3>
                <span className="text-xs text-white/40">{projects.length} project(s) found</span>
              </div>

              <ScrollArea className="h-60 border border-white/10 rounded-xl bg-white/5 p-2">
                {loadingProjects ? (
                  <div className="h-48 flex flex-col items-center justify-center gap-2 text-white/40">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--t-primary)]" />
                    <span className="text-xs">Scanning projects folder...</span>
                  </div>
                ) : projects.length === 0 ? (
                  <div className="h-48 flex flex-col items-center justify-center text-center text-white/40 p-4">
                    <FileJson className="w-10 h-10 mb-2 text-white/20" />
                    <span className="text-sm font-semibold">No Projects Found</span>
                    <span className="text-xs mt-1 max-w-sm">
                      Any projects saved in your projects folder ({settings.projectsDir}) will appear here automatically.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {projects.map((proj) => (
                      <div 
                        key={proj.id}
                        onClick={() => handleLoadProject(proj)}
                        className="group flex items-center justify-between p-3 rounded-lg border border-white/5 hover:border-white/20 bg-white/5 hover:bg-white/10 transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-[var(--t-primary)]/10 text-[var(--t-primary)]">
                            <Folder className="w-4 h-4" />
                          </div>
                          <div className="flex flex-col text-left">
                            <span className="text-sm font-semibold text-white group-hover:text-[var(--t-primary)] transition-colors">{proj.name}</span>
                            <span className="text-xxs text-white/40 truncate max-w-md">{proj.filePath}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end text-right shrink-0">
                          <span className="text-xxs text-white/60">Last saved</span>
                          <span className="text-xs text-white/80 font-medium">{formatLastSaved(proj.updatedAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </div>
          </div>
        ) : (
          <div className="h-48 flex items-center justify-center gap-2 text-white/40">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--t-primary)]" />
            <span className="text-xs">Loading app settings...</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
