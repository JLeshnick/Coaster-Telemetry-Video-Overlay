import { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Save, FolderOpen, Trash2, AlertCircle, Loader2, Search, FileText, Calendar, HardDrive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { saveProject, loadProjects, deleteProject } from '@/lib/db';
import { CURRENT_SCHEMA_VERSION, CURRENT_PIPELINE_VERSION } from '@/lib/project-schema';
import { TIMELINE_HZ } from '@/lib/constants';
import { generateId } from '@/lib/utils';
import { useProjectStore } from '@/stores/useProjectStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { rehydrateProject } from '@/lib/project-loader';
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
  const [searchQuery, setSearchQuery] = useState('');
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
      setSearchQuery('');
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
      fps: TIMELINE_HZ
    } : undefined;
    
    const saveTime = Date.now();
    const id = pStore.projectId || generateId();
    
    const projectData = {
      id,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      pipelineVersion: CURRENT_PIPELINE_VERSION,
      timelineHz: TIMELINE_HZ,
      name: saveName.trim(),
      createdAt: pStore.lastSaved || saveTime,
      updatedAt: saveTime,
      videoMetadata: pStore.videoMetadata,
      videoFilePath: pStore.videoFilePath,
      videoFileName: pStore.videoFile?.name,
      detectedFilePaths,
      hudState: typeof hudState === 'string' ? JSON.parse(hudState) : hudState,
      playbackState: typeof playbackState === 'string' ? JSON.parse(playbackState) : playbackState,
      telemetryData,
      videoHandle: typeof pStore.videoHandle === 'object' && pStore.videoHandle !== null && typeof pStore.videoHandle.getPath === 'function' 
        ? { isVideoHandle: true } 
        : pStore.videoHandle,
      dataDirHandle: pStore.dataDirHandle
    };

    if (electronAPI && electronAPI.saveProjectFile) {
      const result = await electronAPI.saveProjectFile(saveName.trim(), projectData, null, true);
      if (result.success && result.filePath) {
        pStore.setProjectFilePath(result.filePath);
        pStore.setProjectName(result.name);
      }
    } else {
      await saveProject(projectData as any);
    }
    
    pStore.setProjectId(id);
    pStore.setProjectName(saveName.trim());
    pStore.setLastSaved(saveTime);
    
    onClose();
  };

  const handleLoad = async (p: any) => {
    const result = await rehydrateProject(p, { electronAPI, filePath: p.filePath });
    if (!result.ok && result.error) {
      setLoadErrorMsg(result.error);
    }
    useUIStore.getState().setStep(result.landingStep);
    onClose();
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

  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects;
    const q = searchQuery.toLowerCase();
    return projects.filter(p => (p.name || '').toLowerCase().includes(q));
  }, [projects, searchQuery]);

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent 
        className="w-full max-w-xl max-h-[85vh] h-[580px] bg-theme-card border-theme-card rounded-xl shadow-2xl p-0 overflow-hidden flex flex-col font-sans" 
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          if (mode !== 'save') {
            e.preventDefault();
          }
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
        }}
      >
        <DialogHeader className="flex flex-row items-center justify-between px-5 py-3.5 border-b border-theme-card shrink-0">
          <DialogTitle className="flex items-center gap-2.5 text-theme text-base font-bold">
            {mode === 'save' ? <Save className="w-4 h-4 text-purple-400" /> : <FolderOpen className="w-4 h-4 text-blue-400" />}
            <span>{mode === 'save' ? 'Save Project' : 'Load Project'}</span>
          </DialogTitle>
          <Button variant="ghost" size="sm" className="text-white/60 hover:text-white h-7 w-7 p-0 cursor-pointer rounded-lg hover:bg-white/10" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </DialogHeader>

        <div className="p-4 flex-1 overflow-hidden flex flex-col min-h-0 gap-3">
        {mode === 'save' && (
          <div className="flex gap-2 shrink-0">
            <input 
              type="text" 
              placeholder="Project Name..." 
              className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              autoFocus
            />
            <Button onClick={handleSave} disabled={!saveName.trim()} className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-5 cursor-pointer">
              Save
            </Button>
          </div>
        )}

        {/* Directory Bar & Search Controls */}
        <div className="flex flex-col gap-2 shrink-0">
          {mode === 'load' && settings && (
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 text-left flex items-center gap-2">
                <HardDrive className="w-3.5 h-3.5 text-white/40 shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="text-[9px] text-white/40 uppercase tracking-wider block font-bold leading-none mb-0.5">Projects Directory</span>
                  <span className="text-xxs text-white/70 font-mono block truncate" title={settings.projectsDir}>
                    {settings.projectsDir}
                  </span>
                </div>
              </div>
              <Button 
                size="xs" 
                variant="outline" 
                className="h-6 text-[10px] border-white/15 hover:bg-white/10 text-white shrink-0 cursor-pointer"
                onClick={handleChangeProjectsDir}
              >
                Change
              </Button>
            </div>
          )}

          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 pointer-events-none" />
            <input 
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-8 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 text-white/40 hover:text-white text-xs cursor-pointer p-0.5"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Project Cards List */}
        <div className="flex flex-col flex-1 min-h-0 bg-black/20 rounded-xl border border-white/5 p-2 overflow-hidden">
          <div className="flex items-center justify-between px-2 py-1 mb-1 shrink-0">
            <span className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">
              {filteredProjects.length} {filteredProjects.length === 1 ? 'Project' : 'Projects'}
            </span>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-white/45" />}
          </div>

          <ScrollArea className="flex-1 pr-2">
            <div className="space-y-1.5 pb-2 font-normal">
              {filteredProjects.length === 0 ? (
                <div className="text-center py-12 flex flex-col items-center justify-center text-white/30 gap-2">
                  <FileText className="w-8 h-8 opacity-20" />
                  <p className="text-xs">
                    {loading ? 'Scanning directory...' : searchQuery ? 'No projects matching search.' : 'No saved projects found.'}
                  </p>
                </div>
              ) : (
                filteredProjects.map(p => (
                  <div 
                    key={p.id} 
                    className="group flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-all cursor-pointer"
                    onClick={() => mode === 'load' ? handleLoad(p) : setSaveName(p.name)}
                  >
                    <div className="min-w-0 flex-1 text-left flex items-start gap-2.5">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 mt-0.5 shrink-0 group-hover:bg-blue-500/20 transition-colors">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-white truncate group-hover:text-blue-300 transition-colors">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-2 text-xxs text-white/40 mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 opacity-60" />
                            {new Date(p.updatedAt).toLocaleDateString()} {new Date(p.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {p.filePath && (
                            <span className="truncate max-w-[180px] font-mono text-[9px] opacity-60" title={p.filePath}>
                              • {p.filePath.split('/').pop()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {mode === 'load' && (
                        <Button size="xs" variant="outline" className="h-7 px-3 text-xs border-blue-500/40 text-blue-400 hover:bg-blue-500/15 pointer-events-none font-bold rounded-md">
                          Load
                        </Button>
                      )}
                      <Button 
                        size="xs" 
                        variant="ghost" 
                        className="h-7 w-7 p-0 text-white/30 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity rounded-md cursor-pointer"
                        onClick={(e) => handleDeleteClick(e, p)}
                        title="Delete Project"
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
