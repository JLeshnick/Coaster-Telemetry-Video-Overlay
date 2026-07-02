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

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mode: 'save' | 'load';
}

export function ProjectModal({ isOpen, onClose, mode }: Props) {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [saveName, setSaveName] = useState('');

  useEffect(() => {
    if (isOpen) {
      loadProjects().then(setProjects).catch(console.error);
      setSaveName('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!saveName.trim()) return;
    const hudState = localStorage.getItem('hud-storage') || '{}';
    const playbackState = localStorage.getItem('playback-storage') || '{}';
    const pStore = useProjectStore.getState();
    
    await saveProject({
      id: generateId(),
      name: saveName.trim(),
      updatedAt: Date.now(),
      hudState,
      playbackState,
      videoHandle: pStore.videoHandle,
      dataDirHandle: pStore.dataDirHandle
    });
    
    onClose();
  };

  const handleLoad = async (p: ProjectData) => {
    const pStore = useProjectStore.getState();
    try {
      let videoDuration = 300;

      if (p.videoHandle) {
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
      
      if (p.dataDirHandle) {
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

      pStore.setProjectName(p.name);
      localStorage.setItem('hud-storage', p.hudState);
      localStorage.setItem('playback-storage', p.playbackState);
      
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      
      useUIStore.getState().setStep('sync');
      onClose();
    } catch (e) {
      console.error(e);
      alert('Failed to load project files. They may have been moved or deleted. Please re-upload them in the load screen.');
      // Still load HUD state even if files fail
      pStore.setProjectName(p.name);
      localStorage.setItem('hud-storage', p.hudState);
      localStorage.setItem('playback-storage', p.playbackState);
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      useUIStore.getState().setStep('upload');
      onClose();
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this project?')) {
      await deleteProject(id);
      const updated = await loadProjects();
      setProjects(updated);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 text-white">
            {mode === 'save' ? <Save className="w-4 h-4 text-purple-400" /> : <FolderOpen className="w-4 h-4 text-blue-400" />}
            <span className="font-semibold">{mode === 'save' ? 'Save Project' : 'Load Project'}</span>
          </div>
          <Button variant="ghost" size="sm" className="text-white/60 hover:text-white h-7 w-7 p-0" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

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
                          onClick={(e) => handleDelete(e, p.id)}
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
      </div>
    </div>
  );
}
