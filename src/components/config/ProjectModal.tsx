import { useState, useEffect } from 'react';
import { X, Save, FolderOpen, Trash2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { saveProject, loadProjects, deleteProject, ProjectData } from '@/lib/db';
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

export function ProjectModal({ isOpen, onClose, mode }: Props) {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [saveName, setSaveName] = useState('');
  const [loadErrorMsg, setLoadErrorMsg] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadProjects().then(setProjects).catch(console.error);
      setSaveName('');
    }
  }, [isOpen]);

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
    
    await saveProject({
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
    });
    
    pStore.setProjectId(id);
    pStore.setProjectName(saveName.trim());
    pStore.setLastSaved(saveTime);
    
    onClose();
  };

  const handleLoad = async (p: ProjectData) => {
    const pStore = useProjectStore.getState();
    const electronAPI = (window as any).electronAPI;
    try {
      let videoDuration = 300;

      if (electronAPI && p.videoFilePath) {
        // Load video file in Electron
        const result = await electronAPI.readFile(p.videoFilePath);
        if (!result.success) throw new Error(result.error);
        const file = new File([result.buffer], p.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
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
      } else if (p.videoHandle) {
        if ((await p.videoHandle.queryPermission({ mode: 'read' })) !== 'granted') {
           await p.videoHandle.requestPermission({ mode: 'read' });
        }
        const file = await p.videoHandle.getFile();
        pStore.setVideoFile(file);
        pStore.setVideoHandle(p.videoHandle);

        const videoUrl = URL.createObjectURL(file);
        videoDuration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
          v.onerror = () => { resolve(300); URL.revokeObjectURL(videoUrl); };
          v.src = videoUrl;
        });
        usePlaybackStore.getState().setDuration(videoDuration);
      }
      
      if (p.telemetryData) {
        useTelemetryStore.getState().setData(p.telemetryData as any);
        if (p.detectedFilePaths) {
          const files = p.detectedFilePaths.map(df => {
            const file = new File([], df.name, { type: 'text/csv' });
            try {
              Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true });
            } catch (e) {
              (file as any).path = df.path;
            }
            return { sensor: df.sensor as any, file };
          });
          pStore.setDetectedFiles(files);
        }
      } else if (electronAPI && p.detectedFilePaths && p.detectedFilePaths.length > 0) {
        // Load CSV files in Electron
        const files: File[] = [];
        for (const df of p.detectedFilePaths) {
          if (df.path) {
            try {
              const result = await electronAPI.readFile(df.path);
              if (result.success) {
                const file = new File([result.buffer], df.name, { type: 'text/csv' });
                try {
                  Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true });
                } catch (e) {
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
      } else if (p.dataDirHandle) {
        if ((await p.dataDirHandle.queryPermission({ mode: 'read' })) !== 'granted') {
           await p.dataDirHandle.requestPermission({ mode: 'read' });
        }
        const files = [];
        for await (const entry of p.dataDirHandle.values()) {
           if (entry.kind === 'file') {
              files.push(await entry.getFile());
           }
        }
        const detected = detectFiles(files);
        pStore.setDetectedFiles(detected);
        pStore.setDataDirHandle(p.dataDirHandle);

        if (detected.length > 0) {
          const data = await runPipeline(detected, videoDuration, () => {});
          useTelemetryStore.getState().setData(data);
        }
      }

      pStore.setProjectId(p.id);
      pStore.setProjectName(p.name);
      pStore.setLastSaved(p.updatedAt);
      localStorage.setItem('hud-storage', p.hudState);
      localStorage.setItem('playback-storage', p.playbackState);
      
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      
      useUIStore.getState().setStep('sync');
      onClose();
    } catch (e) {
      console.error(e);
      setLoadErrorMsg('Failed to load project files. They may have been moved or deleted. Please re-upload them in the load screen.');
      // Still load HUD state even if files fail
      pStore.setProjectId(p.id);
      pStore.setProjectName(p.name);
      pStore.setLastSaved(p.updatedAt);
      localStorage.setItem('hud-storage', p.hudState);
      localStorage.setItem('playback-storage', p.playbackState);
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      useUIStore.getState().setStep('upload');
      onClose();
    }
  };

  const handleDeleteClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeleteConfirmId(id);
  };

  const triggerDelete = async () => {
    if (deleteConfirmId) {
      await deleteProject(deleteConfirmId);
      const updated = await loadProjects();
      setProjects(updated);
      setDeleteConfirmId(null);
    }
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-md bg-theme-card border-theme-card rounded-xl shadow-2xl p-0 overflow-hidden flex flex-col" showCloseButton={false}>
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
            <Button onClick={handleSave} disabled={!saveName.trim()} className="bg-purple-600 hover:bg-purple-500 text-white">
              Save
            </Button>
          </div>
        )}

        <div className="flex flex-col flex-1 min-h-0">
          <h3 className="text-xs text-white/40 uppercase tracking-wider mb-2 shrink-0">Saved Projects</h3>
          <ScrollArea className="flex-1 -mx-2 px-2">
            <div className="space-y-1 pb-2">
              {projects.length === 0 ? (
                <p className="text-sm text-white/30 text-center py-8">No saved projects found.</p>
              ) : (
                projects.map(p => (
                  <div 
                    key={p.id} 
                    className="group flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-colors cursor-pointer"
                    onClick={() => mode === 'load' ? handleLoad(p) : setSaveName(p.name)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm text-white truncate">{p.name}</div>
                      <div className="text-xs text-white/40">{new Date(p.updatedAt).toLocaleString()}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {mode === 'load' && (
                        <Button size="sm" variant="outline" className="h-7 text-xs border-blue-500/30 text-blue-400 hover:bg-blue-500/10 pointer-events-none">
                          Load
                        </Button>
                      )}
                       <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 w-7 p-0 text-white/30 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => handleDeleteClick(e, p.id)}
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

  <Dialog open={deleteConfirmId !== null} onOpenChange={(open) => !open && setDeleteConfirmId(null)}>
    <DialogContent className="bg-theme-card border-theme-card text-theme max-w-sm">
      <DialogHeader>
        <DialogTitle>Delete Project?</DialogTitle>
        <DialogDescription className="text-white/60 text-sm mt-1">
          Are you sure you want to delete this project? This action cannot be undone.
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="outline" onClick={() => setDeleteConfirmId(null)} className="border-white/10 text-white hover:bg-white/5">
          Cancel
        </Button>
        <Button onClick={triggerDelete} className="bg-red-600 hover:bg-red-500 text-white">
          Delete
        </Button>
      </div>
    </DialogContent>
  </Dialog>

  <Dialog open={loadErrorMsg !== null} onOpenChange={(open) => !open && setLoadErrorMsg(null)}>
    <DialogContent className="bg-theme-card border-theme-card text-theme max-w-sm">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-red-400">
          <AlertCircle className="w-5 h-5" />
          <span>Load Failed</span>
        </DialogTitle>
        <DialogDescription className="text-white/70 text-sm mt-2">
          {loadErrorMsg}
        </DialogDescription>
      </DialogHeader>
      <div className="flex justify-end mt-4">
        <Button onClick={() => setLoadErrorMsg(null)} className="bg-purple-600 hover:bg-purple-500 text-white">
          OK
        </Button>
      </div>
    </DialogContent>
  </Dialog>
  </>
  );
}
