import { useState, useEffect, useCallback } from 'react';
import { X, Save, FolderOpen, Trash2, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { saveProject, loadProjects, deleteProject } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { detectFiles } from '@/lib/file-detection';
import { runPipeline } from '@/lib/data-pipeline';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mode: 'save' | 'load';
}

interface AppSettings {
  projectsDir: string;
  defaultOpenDir: string;
  defaultExportDir: string;
}

export function ProjectModal({ isOpen, onClose, mode }: Props) {
  const [projects, setProjects] = useState<any[]>([]);
  const [saveName, setSaveName] = useState('');
  const [loadErrorMsg, setLoadErrorMsg] = useState<string | null>(null);
  const [deleteConfirmProject, setDeleteConfirmProject] = useState<any | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(false);

  const electronAPI = (window as any).electronAPI;

  const loadProjectsList = useCallback(async () => {
    setLoading(true);
    try {
      if (electronAPI) {
        const activeSettings = await electronAPI.getSettings();
        setSettings(activeSettings);
        const list = await electronAPI.listProjects();
        setProjects(list || []);
      } else {
        const list = await loadProjects();
        setProjects(list);
      }
    } catch (e) {
      console.error('Failed to load projects list:', e);
    } finally {
      setLoading(false);
    }
  }, [electronAPI]);

  useEffect(() => {
    if (isOpen) {
      loadProjectsList();
      setSaveName('');
      setDeleteConfirmProject(null);
    }
  }, [isOpen, loadProjectsList]);

  const handleChangeProjectsDir = async () => {
    if (!electronAPI || !settings) return;
    try {
      const selected = await electronAPI.selectDirectory('Select Projects Saving Directory');
      if (selected) {
        const updated = { ...settings, projectsDir: selected };
        const saved = await electronAPI.setSettings(updated);
        setSettings(saved);
        // Reload projects list from new dir
        setLoading(true);
        const list = await electronAPI.listProjects();
        setProjects(list || []);
      }
    } catch (err) {
      console.error('Failed to change projects directory:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!saveName.trim()) return;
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
    
    const id = pStore.projectId || generateId();
    const saveTime = Date.now();
    
    const projectData = {
      id,
      name: saveName.trim(),
      updatedAt: saveTime,
      hudState,
      playbackState,
      videoHandle: pStore.videoHandle,
      dataDirHandle: pStore.dataDirHandle,
      videoFilePath: pStore.videoFilePath,
      detectedFilePaths,
      telemetryData
    };

    if (electronAPI && electronAPI.saveProjectFile) {
      const result = await electronAPI.saveProjectFile(saveName.trim(), projectData, null, true);
      if (result.success && result.filePath) {
        pStore.setProjectFilePath(result.filePath);
        pStore.setProjectName(result.name);
      }
    } else {
      await saveProject({
        ...projectData,
        videoHandle: typeof pStore.videoHandle === 'object' && pStore.videoHandle !== null && typeof pStore.videoHandle.getPath === 'function' 
          ? { isVideoHandle: true } 
          : pStore.videoHandle,
        dataDirHandle: pStore.dataDirHandle
      });
    }
    
    pStore.setProjectId(id);
    pStore.setProjectName(saveName.trim());
    pStore.setLastSaved(saveTime);
    
    onClose();
  };

  const handleLoad = async (p: any) => {
    const pStore = useProjectStore.getState();
    try {
      let rawData = p;
      if (electronAPI && p.filePath) {
        // Read file from disk
        const res = await electronAPI.readFile(p.filePath);
        if (!res.success) throw new Error(res.error);
        rawData = JSON.parse(new TextDecoder().decode(res.buffer));
      }

      let videoDuration = 300;

      if (electronAPI && rawData.videoFilePath) {
        // In Electron, we bypass reading the file contents into memory and stream it via local file:// url.
        const size = rawData.videoMetadata?.fileSizeBytes || 0;
        const file = new File([], rawData.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
        try {
          Object.defineProperty(file, 'path', { value: rawData.videoFilePath, writable: false });
          Object.defineProperty(file, 'size', { value: size, writable: false });
        } catch {
          (file as any).path = rawData.videoFilePath;
          (file as any).size = size;
        }
        pStore.setVideoFilePath(rawData.videoFilePath);
        pStore.setVideoFile(file);

        const cleanPath = rawData.videoFilePath.replace(/\\/g, '/');
        const videoUrl = cleanPath.startsWith('/') ? `file://${cleanPath}` : `file:///${cleanPath}`;

        videoDuration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.onloadedmetadata = () => { resolve(v.duration); };
          v.onerror = () => { resolve(300); };
          v.src = videoUrl;
        });
        usePlaybackStore.getState().setDuration(videoDuration);
      } else if (rawData.videoHandle) {
        if ((await rawData.videoHandle.queryPermission({ mode: 'read' })) !== 'granted') {
           await rawData.videoHandle.requestPermission({ mode: 'read' });
        }
        const file = await rawData.videoHandle.getFile();
        pStore.setVideoFile(file);
        pStore.setVideoHandle(rawData.videoHandle);

        const videoUrl = URL.createObjectURL(file);
        videoDuration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
          v.onerror = () => { resolve(300); URL.revokeObjectURL(videoUrl); };
          v.src = videoUrl;
        });
        usePlaybackStore.getState().setDuration(videoDuration);
      }
      
      if (rawData.telemetryData) {
        useTelemetryStore.getState().setData(rawData.telemetryData as any);
        if (rawData.detectedFilePaths) {
          const files = rawData.detectedFilePaths.map((df: any) => {
            const file = new File([], df.name, { type: 'text/csv' });
            try {
              Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true });
            } catch {
              (file as any).path = df.path;
            }
            return { sensor: df.sensor as any, file };
          });
          pStore.setDetectedFiles(files);
        }
      } else if (electronAPI && rawData.detectedFilePaths && rawData.detectedFilePaths.length > 0) {
        // Load CSV files in Electron
        const files: File[] = [];
        for (const df of rawData.detectedFilePaths) {
          if (df.path) {
            try {
              const result = await electronAPI.readFile(df.path);
              if (result.success) {
                const file = new File([result.buffer], df.name, { type: 'text/csv' });
                try {
                  Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true });
                } catch {
                  (file as any).path = df.path;
                }
                files.push(file);
              } else {
                console.warn(`Failed to read CSV file: ${df.path}`, result.error);
              }
            } catch (err) {
              console.warn(`Failed to load file at path: ${df.path}`, err);
            }
          }
        }
        const detected = detectFiles(files);
        pStore.setDetectedFiles(detected);
        
        if (detected.length > 0) {
          const data = await runPipeline(detected, videoDuration, () => {});
          useTelemetryStore.getState().setData(data);
        }
      } else if (rawData.dataDirHandle) {
        if ((await rawData.dataDirHandle.queryPermission({ mode: 'read' })) !== 'granted') {
           await rawData.dataDirHandle.requestPermission({ mode: 'read' });
        }
        const files = [];
        for await (const entry of rawData.dataDirHandle.values()) {
           if (entry.kind === 'file') {
              files.push(await entry.getFile());
           }
        }
        const detected = detectFiles(files);
        pStore.setDetectedFiles(detected);
        pStore.setDataDirHandle(rawData.dataDirHandle);

        if (detected.length > 0) {
          const data = await runPipeline(detected, videoDuration, () => {});
          useTelemetryStore.getState().setData(data);
        }
      }

      // Restore video metadata
      if (rawData.videoMetadata) {
        pStore.setVideoMetadata(rawData.videoMetadata);
      }
      if (rawData.displayTimezone) {
        pStore.setDisplayTimezone(rawData.displayTimezone);
      }

      pStore.setProjectId(rawData.id);
      pStore.setProjectName(rawData.name);
      if (p.filePath) pStore.setProjectFilePath(p.filePath);
      pStore.setLastSaved(rawData.updatedAt);
      localStorage.setItem('hud-storage', rawData.hudState);
      localStorage.setItem('playback-storage', rawData.playbackState);
      
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      
      useUIStore.getState().setStep('sync');
      onClose();
    } catch (e) {
      console.error(e);
      setLoadErrorMsg('Failed to load project files. They may have been moved or deleted. Please re-upload them in the load screen.');
      // Still load HUD state even if files fail
      pStore.setProjectId(p.id || generateId());
      pStore.setProjectName(p.name || 'Untitled');
      pStore.setLastSaved(p.updatedAt || Date.now());
      localStorage.setItem('hud-storage', p.hudState || '{}');
      localStorage.setItem('playback-storage', p.playbackState || '{}');
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      useUIStore.getState().setStep('upload');
      onClose();
    }
  };

  const handleDeleteClick = (e: React.MouseEvent, proj: any) => {
    e.stopPropagation();
    setDeleteConfirmProject(proj);
  };

  const triggerDelete = async () => {
    if (deleteConfirmProject) {
      if (electronAPI && deleteConfirmProject.filePath) {
        await electronAPI.deleteProjectFile(deleteConfirmProject.filePath);
      } else {
        await deleteProject(deleteConfirmProject.id);
      }
      loadProjectsList();
      setDeleteConfirmProject(null);
    }
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-md bg-theme-card border-theme-card rounded-xl shadow-2xl p-0 overflow-hidden flex flex-col font-sans" showCloseButton={false}>
        <DialogHeader className="flex flex-row items-center justify-between px-4 py-3 border-b border-theme-card shrink-0">
          <DialogTitle className="flex items-center gap-2 text-theme text-base font-semibold">
            {mode === 'save' ? <Save className="w-4 h-4 text-purple-400" /> : <FolderOpen className="w-4 h-4 text-blue-400" />}
            <span>{mode === 'save' ? 'Save Project' : 'Load Project'}</span>
          </DialogTitle>
          <Button variant="ghost" size="sm" className="text-white/60 hover:text-white h-7 w-7 p-0" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </DialogHeader>

        <div className="p-4 flex-1 overflow-hidden flex flex-col">
        {mode === 'save' && (
          <div className="mb-4 flex gap-2">
            <input 
              type="text" 
              placeholder="Project Name..." 
              className="flex-1 bg-white/5 border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              autoFocus
            />
            <Button onClick={handleSave} disabled={!saveName.trim()} className="bg-purple-600 hover:bg-purple-500 text-white font-bold">
              Save
            </Button>
          </div>
        )}

        <div className="flex flex-col flex-1 min-h-0">
          <div className="flex items-center justify-between mb-2 shrink-0">
            <h3 className="text-xs text-white/40 uppercase tracking-wider font-semibold">Saved Projects</h3>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-white/45" />}
          </div>

          {mode === 'load' && settings && (
            <div className="mb-3 p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 flex-1 text-left">
                <span className="text-[9px] text-white/40 uppercase tracking-wider block font-bold leading-none mb-1">Projects Folder</span>
                <span className="text-xxs text-white/70 font-mono block break-all leading-normal" title={settings.projectsDir}>
                  {settings.projectsDir}
                </span>
              </div>
              <Button 
                size="xs" 
                variant="outline" 
                className="h-6 text-[10px] border-white/15 hover:bg-white/5 text-white shrink-0 cursor-pointer mt-0.5"
                onClick={handleChangeProjectsDir}
              >
                Change
              </Button>
            </div>
          )}

          <ScrollArea className="flex-1 -mx-2 px-2">
            <div className="space-y-1 pb-2 font-normal">
              {projects.length === 0 ? (
                <p className="text-sm text-white/30 text-center py-8">
                  {loading ? 'Scanning directory...' : 'No saved projects found.'}
                </p>
              ) : (
                projects.map(p => (
                  <div 
                    key={p.id} 
                    className="group flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-colors cursor-pointer"
                    onClick={() => mode === 'load' ? handleLoad(p) : setSaveName(p.name)}
                  >
                    <div className="min-w-0 flex-1 text-left">
                      <div className="font-semibold text-sm text-white truncate">{p.name}</div>
                      <div className="text-xs text-white/40 mt-0.5">{new Date(p.updatedAt).toLocaleString()}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {mode === 'load' && (
                        <Button size="sm" variant="outline" className="h-7 text-xs border-blue-500/30 text-blue-400 hover:bg-blue-500/10 pointer-events-none font-bold">
                          Load
                        </Button>
                      )}
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 w-7 p-0 text-white/30 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => handleDeleteClick(e, p)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <Dialog open={deleteConfirmProject !== null} onOpenChange={(open) => !open && setDeleteConfirmProject(null)}>
    <DialogContent className="bg-theme-card border-theme-card text-theme max-w-sm font-sans" showCloseButton={false}>
      <DialogHeader className="text-left">
        <DialogTitle className="text-base font-bold text-white leading-none">Delete Project?</DialogTitle>
        <DialogDescription className="text-white/60 text-xs mt-1.5 font-normal">
          Are you sure you want to delete <span className="font-bold text-white">"{deleteConfirmProject?.name}"</span>? This action cannot be undone.
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-end gap-2 mt-4 font-normal">
        <Button variant="outline" onClick={() => setDeleteConfirmProject(null)} className="border-white/10 text-white hover:bg-white/5 text-xs h-8">
          Cancel
        </Button>
        <Button onClick={triggerDelete} className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs h-8 shadow-md">
          Delete
        </Button>
      </div>
    </DialogContent>
  </Dialog>

  <Dialog open={loadErrorMsg !== null} onOpenChange={(open) => !open && setLoadErrorMsg(null)}>
    <DialogContent className="bg-theme-card border-theme-card text-theme max-w-sm font-sans" showCloseButton={false}>
      <DialogHeader className="text-left">
        <DialogTitle className="flex items-center gap-2 text-red-400 text-base font-bold leading-none">
          <AlertCircle className="w-4 h-4" />
          <span>Load Failed</span>
        </DialogTitle>
        <DialogDescription className="text-white/70 text-xs mt-2 font-normal">
          {loadErrorMsg}
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-end mt-4 font-normal">
        <Button onClick={() => setLoadErrorMsg(null)} className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs h-8">
          OK
        </Button>
      </div>
    </DialogContent>
  </Dialog>
  </>
  );
}
