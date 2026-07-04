import { useState, useEffect, useMemo } from 'react';
import { 
  Settings, Folder, ExternalLink, FileJson, Loader2, Play, 
  Trash2, HardDrive, Cpu, AlertTriangle, RefreshCw, Palette,
  Keyboard, Eye, EyeOff, ChevronDown, ChevronUp, Film, Database, FolderOpen
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useThemeStore, THEMES } from '@/stores/useThemeStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  ComposedChart, Line, XAxis, YAxis, ResponsiveContainer,
  CartesianGrid, Tooltip as RechartsTooltip,
} from 'recharts';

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

type TabKey = 'projects' | 'paths' | 'appearance' | 'app';

// All chartable metrics (excluding plot and trackMap widget types)
const ALL_PREVIEW_METRICS: MetricKey[] = [
  'speed', 'gForce', 'altitude', 'heartRate',
  'leanAngle', 'roll', 'pitch', 'yaw',
  'lateralG', 'longitudinalG', 'verticalG',
  'angularVelocity', 'heading', 'dbfs',
];

const DEFAULT_VISIBLE_METRICS: Set<MetricKey> = new Set(['speed', 'gForce', 'altitude', 'leanAngle']);

function CustomPreviewTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#0f0e1d] border border-white/15 rounded-lg p-2.5 text-xxs pointer-events-none space-y-0.5 shadow-xl">
      <p className="text-white/40 font-mono">Time: {Number(label).toFixed(1)}s</p>
      {payload.map((p: any) => {
        const def = METRICS[p.dataKey as MetricKey];
        return (
          <p key={p.dataKey} style={{ color: p.color }} className="font-semibold font-mono">
            {def?.label || p.dataKey}: {Number(p.value).toFixed(2)} {def?.unit || ''}
          </p>
        );
      })}
    </div>
  );
}

// Keyboard shortcut data
const KEYBOARD_SHORTCUTS = [
  { group: 'Playback', shortcuts: [
    { keys: ['Space'], desc: 'Play / Pause' },
    { keys: ['←'], desc: 'Seek back 5 seconds' },
    { keys: ['→'], desc: 'Seek forward 5 seconds' },
    { keys: ['Shift', '←'], desc: 'Seek back 1 second' },
    { keys: ['Shift', '→'], desc: 'Seek forward 1 second' },
  ]},
  { group: 'Project', shortcuts: [
    { keys: ['Cmd', 'S'], desc: 'Save project' },
    { keys: ['Cmd', 'O'], desc: 'Open / load project' },
  ]},
  { group: 'Interface', shortcuts: [
    { keys: ['?'], desc: 'Show keyboard shortcuts' },
    { keys: ['Esc'], desc: 'Close dialogs' },
  ]},
];

export function SettingsModal({ isOpen, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<TabKey>('projects');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [selectedProject, setSelectedProject] = useState<LocalProject | null>(null);
  const [previewContent, setPreviewContent] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [visiblePreviewMetrics, setVisiblePreviewMetrics] = useState<Set<MetricKey>>(DEFAULT_VISIBLE_METRICS);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [metricGroupExpanded, setMetricGroupExpanded] = useState(true);

  // App Update states
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<string | null>(null);

  // Theme
  const { themeId, setTheme } = useThemeStore();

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
      setSelectedProject(null);
      setPreviewContent(null);
      setShowDeleteConfirm(false);
      setUpdateResult(null);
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
          setLoadingProjects(true);
          const projectList = await electronAPI.listProjects();
          setProjects(projectList || []);
          setLoadingProjects(false);
          setSelectedProject(null);
          setPreviewContent(null);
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

  const handleSelectProject = async (proj: LocalProject) => {
    setSelectedProject(proj);
    setShowDeleteConfirm(false);
    if (!electronAPI) return;
    setLoadingPreview(true);
    try {
      const res = await electronAPI.readFile(proj.filePath);
      if (res.success) {
        const parsed = JSON.parse(new TextDecoder().decode(res.buffer));
        setPreviewContent(parsed);
      }
    } catch (err) {
      console.error('Failed to load project details for preview:', err);
      setPreviewContent(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleLoadProject = async (proj: LocalProject, rawData: any) => {
    if (!electronAPI || !rawData) return;
    const pStore = useProjectStore.getState();
    try {
      let videoDuration = 300;
      if (rawData.videoFilePath) {
        const videoRes = await electronAPI.readFile(rawData.videoFilePath);
        if (videoRes.success) {
          const file = new File([videoRes.buffer], rawData.videoFilePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
          pStore.setVideoFile(file);
          pStore.setVideoFilePath(rawData.videoFilePath);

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

      if (rawData.telemetryData) {
        useTelemetryStore.getState().setData(rawData.telemetryData as any);
        if (rawData.detectedFilePaths) {
          const files = rawData.detectedFilePaths.map((df: any) => {
            const file = new File([], df.name, { type: 'text/csv' });
            try { Object.defineProperty(file, 'path', { value: df.path, writable: true, configurable: true }); }
            catch { (file as any).path = df.path; }
            return { sensor: df.sensor, file };
          });
          pStore.setDetectedFiles(files);
        }
      }

      // Restore video metadata from project file
      if (rawData.videoMetadata) {
        pStore.setVideoMetadata(rawData.videoMetadata);
      }

      pStore.setProjectId(rawData.id);
      pStore.setProjectName(rawData.name);
      pStore.setProjectFilePath(proj.filePath);
      pStore.setLastSaved(rawData.updatedAt);
      localStorage.setItem('hud-storage', rawData.hudState);
      localStorage.setItem('playback-storage', rawData.playbackState);
      
      useHUDStore.persist.rehydrate();
      usePlaybackStore.persist.rehydrate();
      
      useUIStore.getState().setStep('sync');
      onClose();
    } catch (err) {
      console.error('Failed to load project:', err);
    }
  };

  const handleDeleteProject = async () => {
    if (!electronAPI || !selectedProject) return;
    setDeleting(true);
    try {
      const res = await electronAPI.deleteProjectFile(selectedProject.filePath);
      if (res.success) {
        const projectList = await electronAPI.listProjects();
        setProjects(projectList || []);
        setSelectedProject(null);
        setPreviewContent(null);
        setShowDeleteConfirm(false);
      }
    } catch (err) {
      console.error('Failed to delete project file:', err);
    } finally {
      setDeleting(false);
    }
  };

  const handleCheckForUpdates = async () => {
    if (!electronAPI) return;
    setUpdateChecking(true);
    setUpdateResult(null);
    try {
      const res = await electronAPI.checkForUpdates();
      if (res.success) {
        if (res.updateInfo) {
          setUpdateResult(`New version available: ${res.updateInfo.version}`);
        } else {
          setUpdateResult('Your application is up to date.');
        }
      } else {
        setUpdateResult(`Update check failed: ${res.message || res.error}`);
      }
    } catch (e: any) {
      setUpdateResult(`Error checking updates: ${e.message}`);
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleResetLocalStorage = () => {
    if (confirm('Are you sure you want to clear your local workspace cache? This resets your live layout edits but does NOT delete your saved project files.')) {
      localStorage.clear();
      window.location.reload();
    }
  };

  const togglePreviewMetric = (metric: MetricKey) => {
    setVisiblePreviewMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(metric)) next.delete(metric);
      else next.add(metric);
      return next;
    });
  };

  const toggleAllMetrics = () => {
    if (visiblePreviewMetrics.size === availableChartMetrics.length) {
      setVisiblePreviewMetrics(DEFAULT_VISIBLE_METRICS);
    } else {
      setVisiblePreviewMetrics(new Set(availableChartMetrics));
    }
  };

  const chartData = useMemo(() => {
    return previewContent?.telemetryData?.chartData || [];
  }, [previewContent]);

  // Only show metrics that actually have data in this project
  const availableChartMetrics = useMemo(() => {
    if (chartData.length === 0) return ALL_PREVIEW_METRICS;
    return ALL_PREVIEW_METRICS.filter((key) => {
      return chartData.some((pt: any) => typeof pt[key] === 'number' && !isNaN(pt[key]));
    });
  }, [chartData]);

  const maxValues = useMemo(() => {
    if (chartData.length === 0) return {};
    const res: Partial<Record<MetricKey, number>> = {};
    for (const key of ALL_PREVIEW_METRICS) {
      const vals = chartData.map((pt: any) => pt[key]).filter((v: any) => typeof v === 'number' && !isNaN(v));
      if (vals.length > 0) {
        res[key] = Math.max(...vals);
      }
    }
    return res;
  }, [chartData]);

  const formatLastSaved = (ts: number) => {
    const date = new Date(ts);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const NAV_TABS: { key: TabKey; icon: React.ReactNode; label: string; description: string }[] = [
    {
      key: 'projects',
      icon: <Folder className="w-4 h-4" />,
      label: 'Projects',
      description: 'Browse & preview'
    },
    {
      key: 'paths',
      icon: <HardDrive className="w-4 h-4" />,
      label: 'Storage',
      description: 'File directories'
    },
    {
      key: 'appearance',
      icon: <Palette className="w-4 h-4" />,
      label: 'Appearance',
      description: 'Themes & display'
    },
    {
      key: 'app',
      icon: <Cpu className="w-4 h-4" />,
      label: 'Application',
      description: 'Info & updates'
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[#08070f] border-white/10 text-white w-[90vw] max-w-[90vw] h-[90vh] flex flex-col p-0 overflow-hidden shadow-2xl">
        
        {/* MODAL HEADER */}
        <DialogHeader className="flex flex-row items-center gap-3 border-b border-white/10 px-6 py-4 shrink-0 bg-gradient-to-r from-white/3 to-transparent">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--t-primary)]/15 border border-[var(--t-primary)]/20 shrink-0">
            <Settings className="w-4 h-4 text-[var(--t-primary)]" />
          </div>
          <div className="flex-1 min-w-0">
            <DialogTitle className="text-base font-bold text-white leading-none">Settings & Project Manager</DialogTitle>
            <DialogDescription className="text-[10px] text-white/40 mt-0.5 leading-none">
              Configure app preferences, manage projects, and customize appearance
            </DialogDescription>
          </div>
        </DialogHeader>

        {settings ? (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            
            {/* SIDEBAR TABS */}
            <div className="w-52 border-r border-white/8 flex flex-col py-3 px-2.5 gap-0.5 shrink-0 bg-[#05040a]">
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150 group',
                    activeTab === tab.key
                      ? 'bg-[var(--t-primary)]/12 border border-[var(--t-primary)]/25 text-[var(--t-primary)]'
                      : 'text-white/50 hover:text-white hover:bg-white/5 border border-transparent'
                  )}
                >
                  <span className={cn('shrink-0 transition-colors', activeTab === tab.key ? 'text-[var(--t-primary)]' : 'text-white/40 group-hover:text-white/70')}>
                    {tab.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-none">{tab.label}</div>
                    <div className={cn('text-[9px] mt-0.5 leading-none truncate', activeTab === tab.key ? 'text-[var(--t-primary)]/60' : 'text-white/30')}>
                      {tab.description}
                    </div>
                  </div>
                </button>
              ))}

              {/* Sidebar footer */}
              <div className="mt-auto pt-3 px-1 border-t border-white/8">
                <p className="text-[9px] text-white/20 leading-relaxed">
                  Coaster HUD Studio
                </p>
                <p className="text-[9px] text-white/15">v1.0.1</p>
              </div>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              
              {/* ─── PROJECTS TAB ─── */}
              {activeTab === 'projects' && (
                <div className="flex-1 min-h-0 flex overflow-hidden">
                  {/* LEFT: Project List */}
                  <div className="w-72 shrink-0 border-r border-white/8 flex flex-col p-4 gap-3 bg-[#06050b]">
                    <div className="flex justify-between items-center shrink-0">
                      <h3 className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Projects</h3>
                      <span className="text-[10px] text-white/30 font-mono">{projects.length} saved</span>
                    </div>

                    <ScrollArea className="flex-1 -mx-1">
                      <div className="px-1">
                        {loadingProjects ? (
                          <div className="flex flex-col items-center justify-center gap-2 text-white/40 py-16">
                            <Loader2 className="w-5 h-5 animate-spin text-[var(--t-primary)]" />
                            <span className="text-xxs">Scanning projects folder...</span>
                          </div>
                        ) : projects.length === 0 ? (
                          <div className="flex flex-col items-center justify-center text-center text-white/40 p-4 py-16">
                            <FileJson className="w-8 h-8 mb-2 text-white/15" />
                            <span className="text-xs font-semibold">No Projects Found</span>
                            <span className="text-xxs text-white/30 max-w-[200px] mt-1">
                              Save a project first to see it listed here.
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {projects.map((proj) => (
                              <div 
                                key={proj.id}
                                onClick={() => handleSelectProject(proj)}
                                className={cn(
                                  'group flex flex-col p-3 rounded-xl border text-left transition-all cursor-pointer',
                                  selectedProject?.id === proj.id 
                                    ? 'border-[var(--t-primary)]/40 bg-[var(--t-primary)]/8' 
                                    : 'border-white/5 hover:border-white/12 bg-white/3 hover:bg-white/6'
                                )}
                              >
                                <div className="flex items-start gap-2">
                                  <div className={cn(
                                    'w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 transition-colors',
                                    selectedProject?.id === proj.id ? 'bg-[var(--t-primary)]' : 'bg-white/20 group-hover:bg-white/40'
                                  )} />
                                  <div className="min-w-0 flex-1">
                                    <span className={cn(
                                      'text-xs font-semibold transition-colors block truncate',
                                      selectedProject?.id === proj.id ? 'text-[var(--t-primary)]' : 'text-white group-hover:text-white/90'
                                    )}>{proj.name}</span>
                                    <span className="text-[9px] text-white/35 mt-0.5 truncate block">{proj.filePath.split('/').pop()}</span>
                                    <span className="text-[9px] text-white/25 mt-0.5 block">{formatLastSaved(proj.updatedAt)}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </ScrollArea>
                  </div>

                  {/* RIGHT: Project Inspector */}
                  <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {loadingPreview ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-white/40">
                        <Loader2 className="w-7 h-7 animate-spin text-[var(--t-primary)]" />
                        <span className="text-xs">Parsing telemetry data...</span>
                      </div>
                    ) : selectedProject && previewContent ? (
                      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-5 gap-4">
                        
                        {/* Inspector Header */}
                        <div className="flex justify-between items-start gap-4 shrink-0">
                          <div className="space-y-0.5 text-left min-w-0 flex-1">
                            <span className="text-[10px] text-white/35 uppercase tracking-widest font-semibold">Project Inspector</span>
                            <h4 className="text-xl font-bold text-white truncate">{previewContent.name}</h4>
                            <p className="text-[10px] text-white/30 truncate font-mono" title={selectedProject.filePath}>{selectedProject.filePath}</p>
                          </div>
                          
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-red-500/20 hover:border-red-500/50 hover:bg-red-500/10 text-red-400 text-xs px-3 h-8"
                              onClick={() => setShowDeleteConfirm(true)}
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </Button>
                            <Button
                              size="sm"
                              className="bg-[var(--t-primary)] hover:bg-[var(--t-primary)]/80 text-black font-bold text-xs px-4 gap-1.5 h-8 shadow-lg"
                              onClick={() => handleLoadProject(selectedProject, previewContent)}
                            >
                              <Play className="w-3.5 h-3.5 fill-current" /> Load Project
                            </Button>
                          </div>
                        </div>

                        {/* DELETE CONFIRMATION BANNER */}
                        {showDeleteConfirm && (
                          <div className="bg-red-950/20 border border-red-500/30 rounded-xl p-4 text-left flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-200 shrink-0">
                            <div className="flex gap-2.5">
                              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <h5 className="text-xs font-bold text-white">Delete Project File?</h5>
                                <p className="text-xxs text-white/70 leading-relaxed">
                                  Are you sure you want to delete <span className="font-semibold text-white">"{selectedProject.name}"</span>? 
                                  This only deletes the project configuration (.json). Your original POV video and raw CSV telemetry files will <span className="underline font-semibold text-white">NOT</span> be modified.
                                </p>
                              </div>
                            </div>
                            <div className="flex justify-end gap-2 shrink-0">
                              <Button size="xs" variant="ghost" className="text-white/60 hover:text-white text-xxs h-7" onClick={() => setShowDeleteConfirm(false)} disabled={deleting}>
                                Cancel
                              </Button>
                              <Button size="xs" className="bg-red-600 hover:bg-red-500 text-white font-semibold text-xxs px-3 h-7" onClick={handleDeleteProject} disabled={deleting}>
                                {deleting ? 'Deleting...' : 'Confirm Delete'}
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Metadata Stat Cards */}
                        <div className="grid grid-cols-3 gap-2.5 shrink-0">
                          <div className="bg-white/4 border border-white/6 rounded-xl p-3 flex flex-col text-left">
                            <span className="text-[9px] text-white/35 uppercase tracking-wide font-semibold">Duration</span>
                            <span className="text-lg font-bold font-mono text-white/95 mt-1 leading-none">
                              {previewContent.telemetryData?.duration ? `${previewContent.telemetryData.duration.toFixed(1)}s` : '—'}
                            </span>
                          </div>
                          <div className="bg-white/4 border border-white/6 rounded-xl p-3 flex flex-col text-left">
                            <span className="text-[9px] text-white/35 uppercase tracking-wide font-semibold">Data Points</span>
                            <span className="text-lg font-bold font-mono text-white/95 mt-1 leading-none">
                              {chartData.length ? chartData.length.toLocaleString() : '—'}
                            </span>
                          </div>
                          <div className="bg-white/4 border border-white/6 rounded-xl p-3 flex flex-col text-left">
                            <span className="text-[9px] text-white/35 uppercase tracking-wide font-semibold">Sensors Active</span>
                            <span className="text-lg font-bold font-mono text-white/95 mt-1 leading-none">
                              {availableChartMetrics.length}
                            </span>
                          </div>
                        </div>

                        {/* Linked Video Card */}
                        {previewContent.videoFilePath && (
                          <div className="bg-white/3 border border-white/8 rounded-xl p-4 shrink-0">
                            <div className="flex items-center gap-2 mb-2">
                              <Film className="w-3.5 h-3.5 text-[var(--t-secondary)]" />
                              <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Linked Video</span>
                            </div>
                            {/* Full filename */}
                            <p className="text-sm font-bold text-white mb-0.5">{previewContent.videoFilePath.split('/').pop()}</p>
                            {/* Full path */}
                            <p className="text-[10px] text-white/40 font-mono break-all leading-relaxed">{previewContent.videoFilePath}</p>
                            {/* Video metadata if available */}
                            {previewContent.videoMetadata && (
                              <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-white/6">
                                {previewContent.videoMetadata.width && previewContent.videoMetadata.height && (
                                  <div>
                                    <p className="text-[9px] text-white/30 uppercase tracking-wide">Resolution</p>
                                    <p className="text-xs font-mono font-bold text-white/80">{previewContent.videoMetadata.width}×{previewContent.videoMetadata.height}</p>
                                  </div>
                                )}
                                {previewContent.videoMetadata.fps && (
                                  <div>
                                    <p className="text-[9px] text-white/30 uppercase tracking-wide">FPS</p>
                                    <p className="text-xs font-mono font-bold text-white/80">{previewContent.videoMetadata.fps}</p>
                                  </div>
                                )}
                                {previewContent.videoMetadata.codec && (
                                  <div>
                                    <p className="text-[9px] text-white/30 uppercase tracking-wide">Codec</p>
                                    <p className="text-xs font-mono font-bold text-white/80">{previewContent.videoMetadata.codec}</p>
                                  </div>
                                )}
                                {previewContent.videoMetadata.fileSizeBytes && (
                                  <div>
                                    <p className="text-[9px] text-white/30 uppercase tracking-wide">Size</p>
                                    <p className="text-xs font-mono font-bold text-white/80">
                                      {(previewContent.videoMetadata.fileSizeBytes / (1024 * 1024)).toFixed(0)} MB
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}
                            {/* Camera info */}
                            {previewContent.videoMetadata && (previewContent.videoMetadata.cameraModel || previewContent.videoMetadata.cameraMake) && (
                              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-white/5">
                                <Cpu className="w-3 h-3 text-white/30" />
                                <span className="text-[10px] text-white/50">
                                  {[previewContent.videoMetadata.cameraMake, previewContent.videoMetadata.cameraModel].filter(Boolean).join(' ')}
                                </span>
                                {previewContent.videoMetadata.recordDate && (
                                  <span className="text-[10px] text-white/30 ml-auto">
                                    {new Date(previewContent.videoMetadata.recordDate).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                            )}
                            {/* Reveal button */}
                            {electronAPI?.revealFile && (
                              <button
                                onClick={() => electronAPI.revealFile(previewContent.videoFilePath)}
                                className="mt-3 flex items-center gap-1.5 text-[10px] text-white/35 hover:text-[var(--t-primary)] transition-colors group"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Show in Finder</span>
                                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </button>
                            )}
                            {/* Raw metadata tags — visible when camera model not detected */}
                            {previewContent.videoMetadata?.allTags && previewContent.videoMetadata.allTags.length > 0 && (
                              <details className="mt-3 pt-3 border-t border-white/5 group/details">
                                <summary className="cursor-pointer flex items-center gap-1.5 text-[10px] text-white/30 hover:text-white/60 transition-colors list-none">
                                  <span className="text-[10px]">▶</span>
                                  <span>All Metadata Tags ({previewContent.videoMetadata.allTags.length})</span>
                                </summary>
                                <div className="mt-2 space-y-0.5 max-h-40 overflow-y-auto pr-1">
                                  {previewContent.videoMetadata.allTags.map((t: { key: string; value: string }, i: number) => (
                                    <div key={i} className="flex gap-2 items-baseline">
                                      <span className="text-[9px] font-mono text-[var(--t-primary)]/60 shrink-0 w-44 truncate" title={t.key}>{t.key}</span>
                                      <span className="text-[9px] text-white/45 font-mono break-all">{t.value}</span>
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </div>
                        )}

                        {/* Raw Telemetry Files Card */}
                        {previewContent.detectedFilePaths && previewContent.detectedFilePaths.length > 0 && (
                          <div className="bg-white/3 border border-white/8 rounded-xl p-4 shrink-0">
                            <div className="flex items-center gap-2 mb-3">
                              <Database className="w-3.5 h-3.5 text-[var(--t-tertiary)]" />
                              <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Raw Telemetry Files</span>
                              <span className="ml-auto text-[9px] text-white/25 font-mono">{previewContent.detectedFilePaths.length} file{previewContent.detectedFilePaths.length !== 1 ? 's' : ''}</span>
                            </div>
                            <div className="space-y-2">
                              {previewContent.detectedFilePaths.map((df: any, idx: number) => (
                                <div key={idx} className="flex items-start justify-between gap-3 p-2.5 bg-white/3 border border-white/5 rounded-lg group">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-white/80 truncate">{df.name}</p>
                                    <p className="text-[9px] text-white/35 font-mono break-all leading-relaxed mt-0.5">{df.path}</p>
                                    {df.sensor && (
                                      <span className="inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[var(--t-tertiary)]/10 text-[var(--t-tertiary)] border border-[var(--t-tertiary)]/20">
                                        {df.sensor}
                                      </span>
                                    )}
                                  </div>
                                  {electronAPI?.revealFile && df.path && (
                                    <button
                                      onClick={() => electronAPI.revealFile(df.path)}
                                      className="shrink-0 text-white/20 hover:text-[var(--t-tertiary)] transition-colors mt-0.5"
                                      title="Show in Finder"
                                    >
                                      <FolderOpen className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Telemetry Chart Preview */}
                        <div className="flex flex-col border border-white/8 rounded-xl bg-white/2 overflow-hidden" style={{ height: '480px', minHeight: '420px' }}>
                          {/* Chart Header with metric toggles */}
                          <div className="flex items-start justify-between gap-3 p-3.5 border-b border-white/6 shrink-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Telemetry Traces</span>
                              {availableChartMetrics.length > 0 && (
                                <span className="text-[9px] text-white/25 font-mono">
                                  {visiblePreviewMetrics.size}/{availableChartMetrics.length} visible
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => setMetricGroupExpanded(!metricGroupExpanded)}
                                className="flex items-center gap-1 text-[10px] text-white/40 hover:text-white/70 transition-colors"
                              >
                                {metricGroupExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                {metricGroupExpanded ? 'Collapse' : 'Expand'} traces
                              </button>
                              {availableChartMetrics.length > 0 && (
                                <button
                                  onClick={toggleAllMetrics}
                                  className="flex items-center gap-1 px-2 py-1 rounded text-[10px] text-white/40 hover:text-white/70 hover:bg-white/5 transition-all border border-white/8 hover:border-white/15"
                                >
                                  {visiblePreviewMetrics.size === availableChartMetrics.length ? (
                                    <><EyeOff className="w-3 h-3" /> Reset</>
                                  ) : (
                                    <><Eye className="w-3 h-3" /> All</>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Metric toggle pills */}
                          {metricGroupExpanded && (
                            <div className="flex flex-wrap gap-1.5 px-3.5 py-2.5 border-b border-white/5 shrink-0 bg-white/1">
                              {availableChartMetrics.map((key) => {
                                const def = METRICS[key];
                                const maxVal = maxValues[key];
                                if (!def) return null;
                                const active = visiblePreviewMetrics.has(key);
                                return (
                                  <button
                                    key={key}
                                    onClick={() => togglePreviewMetric(key)}
                                    className={cn(
                                      'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all',
                                      active
                                        ? 'bg-white/10 text-white'
                                        : 'bg-transparent text-white/35 border-white/6 hover:border-white/15 hover:text-white/60'
                                    )}
                                    style={active ? { borderColor: def.defaultColor, backgroundColor: `${def.defaultColor}18` } : {}}
                                    title={maxVal !== undefined ? `Peak: ${maxVal.toFixed(2)} ${def.unit}` : undefined}
                                  >
                                    <span 
                                      className="w-1.5 h-1.5 rounded-full shrink-0" 
                                      style={{ backgroundColor: active ? def.defaultColor : 'rgba(255,255,255,0.2)' }}
                                    />
                                    {def.label}
                                    {maxVal !== undefined && (
                                      <span className={cn('text-[9px]', active ? 'opacity-60' : 'opacity-40')}>
                                        {maxVal.toFixed(1)}{def.unit}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                              {availableChartMetrics.length === 0 && chartData.length > 0 && (
                                <span className="text-xxs text-white/30 px-2">No chartable traces in this project.</span>
                              )}
                            </div>
                          )}

                          {/* Chart */}
                          <div className="flex-1 min-h-0 cursor-crosshair p-2">
                            {chartData.length > 0 && visiblePreviewMetrics.size > 0 ? (
                              <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart
                                  data={chartData}
                                  margin={{ top: 8, right: 12, bottom: 4, left: -20 }}
                                >
                                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                                  <XAxis
                                    dataKey="t"
                                    tick={{ fill: 'rgba(255,255,255,0.22)', fontSize: 9 }}
                                    tickLine={false}
                                    axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                                    tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
                                  />
                                  <YAxis
                                    tick={{ fill: 'rgba(255,255,255,0.22)', fontSize: 9 }}
                                    tickLine={false}
                                    axisLine={false}
                                  />
                                  <RechartsTooltip
                                    content={<CustomPreviewTooltip />}
                                    isAnimationActive={false}
                                  />
                                  {Array.from(visiblePreviewMetrics).map((key) => {
                                    const def = METRICS[key];
                                    if (!def) return null;
                                    return (
                                      <Line
                                        key={key}
                                        type="monotone"
                                        dataKey={key}
                                        name={def.label}
                                        stroke={def.defaultColor}
                                        strokeWidth={1.5}
                                        dot={false}
                                        isAnimationActive={false}
                                      />
                                    );
                                  })}
                                </ComposedChart>
                              </ResponsiveContainer>
                            ) : chartData.length > 0 ? (
                              <div className="h-full flex items-center justify-center text-white/25 text-xs">
                                Enable one or more telemetry traces above to view the plot.
                              </div>
                            ) : (
                              <div className="h-full flex items-center justify-center text-white/25 text-xs">
                                No telemetry timeline data saved in this project file.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center text-white/25 p-6">
                        <div className="w-14 h-14 rounded-2xl bg-white/3 border border-white/6 flex items-center justify-center mb-4">
                          <FileJson className="w-7 h-7 text-white/15" />
                        </div>
                        <span className="text-sm font-semibold text-white/50">Select a Project to Inspect</span>
                        <span className="text-xxs mt-2 max-w-[260px] leading-relaxed">
                          Click any project from the list on the left to peek at its telemetry traces, metadata, and linked video.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ─── STORAGE PATHS TAB ─── */}
              {activeTab === 'paths' && (
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="max-w-2xl space-y-6 text-left">
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-white">Storage Directories</h3>
                      <p className="text-xs text-white/45">Manage default locations where the app reads and writes file assets.</p>
                    </div>

                    <div className="space-y-5">
                      {/* Projects Dir */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-xs font-bold text-white block">Projects Directory</span>
                            <p className="text-xxs text-white/40 mt-0.5 leading-relaxed max-w-md">
                              Default directory where JSON project overlays are saved and loaded from. Changing re-scans immediately.
                            </p>
                          </div>
                          <button 
                            onClick={() => handleOpenDir(settings.projectsDir)}
                            className="text-[var(--t-primary)] hover:underline flex items-center gap-1 text-xxs font-semibold shrink-0 ml-4"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex gap-2.5">
                          <input
                            type="text"
                            readOnly
                            value={settings.projectsDir}
                            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white/70 focus:outline-none font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-white/15 hover:bg-white/5 text-white shrink-0 text-xs px-4 h-9"
                            onClick={() => handleSelectDir('projectsDir', 'Select Projects Saving Directory')}
                          >
                            Change
                          </Button>
                        </div>
                      </div>

                      {/* Default Open Dir */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
                        <div>
                          <span className="text-xs font-bold text-white block">Default Open Directory</span>
                          <p className="text-xxs text-white/40 mt-0.5 leading-relaxed">
                            Default folder that opens when uploading raw GoPro telemetry CSV folders or video files.
                          </p>
                        </div>
                        <div className="flex gap-2.5">
                          <input
                            type="text"
                            readOnly
                            value={settings.defaultOpenDir}
                            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white/70 focus:outline-none font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-white/15 hover:bg-white/5 text-white shrink-0 text-xs px-4 h-9"
                            onClick={() => handleSelectDir('defaultOpenDir', 'Select Default Files Directory')}
                          >
                            Change
                          </Button>
                        </div>
                      </div>

                      {/* Default Export Dir */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
                        <div>
                          <span className="text-xs font-bold text-white block">Default Export Directory</span>
                          <p className="text-xxs text-white/40 mt-0.5 leading-relaxed">
                            Default destination folder that opens when exporting POV videos with telemetry overlays.
                          </p>
                        </div>
                        <div className="flex gap-2.5">
                          <input
                            type="text"
                            readOnly
                            value={settings.defaultExportDir}
                            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white/70 focus:outline-none font-mono"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-white/15 hover:bg-white/5 text-white shrink-0 text-xs px-4 h-9"
                            onClick={() => handleSelectDir('defaultExportDir', 'Select Default Export Directory')}
                          >
                            Change
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── APPEARANCE TAB ─── */}
              {activeTab === 'appearance' && (
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="max-w-3xl space-y-6 text-left">
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-white">Appearance</h3>
                      <p className="text-xs text-white/45">Customize the color theme and visual style of Coaster HUD Studio.</p>
                    </div>

                    {/* Theme Grid */}
                    <div className="space-y-3">
                      <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Color Theme</h4>
                      <div className="grid grid-cols-3 gap-2.5">
                        {THEMES.map((theme) => {
                          const isActive = themeId === theme.id;
                          return (
                            <button
                              key={theme.id}
                              onClick={() => setTheme(theme.id)}
                              className={cn(
                                'relative flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all duration-150 group',
                                isActive
                                  ? 'border-[var(--t-primary)]/50 bg-[var(--t-primary)]/8'
                                  : 'border-white/6 bg-white/3 hover:border-white/15 hover:bg-white/6'
                              )}
                            >
                              {/* Color swatch */}
                              <div
                                className="w-8 h-8 rounded-lg shrink-0 ring-1 ring-white/10 shadow-md"
                                style={{ background: theme.preview }}
                              />
                              <div className="flex-1 min-w-0">
                                <p className={cn('text-xs font-semibold leading-none', isActive ? 'text-white' : 'text-white/80')}>{theme.name}</p>
                                <p className="text-[10px] text-white/40 mt-0.5 truncate">{theme.description}</p>
                              </div>
                              {isActive && (
                                <div
                                  className="absolute top-2 right-2 w-2 h-2 rounded-full shadow-sm shadow-current"
                                  style={{ backgroundColor: theme.preview }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active theme preview badge */}
                    <div className="flex items-center gap-3 p-3.5 bg-white/3 border border-white/8 rounded-xl">
                      <div
                        className="w-5 h-5 rounded-full ring-1 ring-white/15 shrink-0"
                        style={{ background: THEMES.find(t => t.id === themeId)?.preview }}
                      />
                      <div>
                        <p className="text-xs text-white/70">
                          Active theme: <span className="font-bold text-white">{THEMES.find(t => t.id === themeId)?.name}</span>
                        </p>
                        <p className="text-[10px] text-white/35 mt-0.5">{THEMES.find(t => t.id === themeId)?.description}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── APPLICATION TAB ─── */}
              {activeTab === 'app' && (
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="max-w-2xl space-y-6 text-left">
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-white">Application</h3>
                      <p className="text-xs text-white/45">Details about your Coaster HUD Studio installation, updates, and keyboard shortcuts.</p>
                    </div>

                    <div className="space-y-4">
                      {/* App Version Info */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 flex flex-col gap-3">
                        <div className="flex justify-between items-center border-b border-white/6 pb-3">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">Software Version</span>
                            <span className="text-[10px] text-white/40 mt-0.5">Desktop Application Release</span>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[var(--t-primary)]/10 border border-[var(--t-primary)]/20 text-xxs font-bold text-[var(--t-primary)]">
                            v1.0.1
                          </span>
                        </div>

                        <div className="flex flex-col gap-2">
                          <span className="text-[10px] text-white/50 font-bold uppercase tracking-wide">Update Manager</span>
                          <div className="flex gap-3 items-center">
                            <Button
                              size="sm"
                              className="bg-white/10 hover:bg-white/20 text-white font-semibold text-xs px-4 h-8 gap-1.5 shrink-0"
                              onClick={handleCheckForUpdates}
                              disabled={updateChecking}
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                              Check for Updates
                            </Button>
                            {updateResult && (
                              <span className="text-xxs text-white/70 font-medium font-mono">{updateResult}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Keyboard Shortcuts Reference */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-2 border-b border-white/6 pb-3">
                          <Keyboard className="w-4 h-4 text-white/40" />
                          <span className="text-xs font-bold text-white">Keyboard Shortcuts</span>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          {KEYBOARD_SHORTCUTS.map((group) => (
                            <div key={group.group} className="space-y-2">
                              <h5 className="text-[10px] font-bold text-white/35 uppercase tracking-wide">{group.group}</h5>
                              <div className="space-y-1.5">
                                {group.shortcuts.map((sc) => (
                                  <div key={sc.desc} className="flex items-center justify-between gap-3">
                                    <span className="text-xxs text-white/55">{sc.desc}</span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {sc.keys.map((k, i) => (
                                        <span key={i} className="px-1.5 py-0.5 rounded bg-white/8 border border-white/12 text-[9px] font-mono font-bold text-white/70">
                                          {k}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Troubleshooting / Cache Reset */}
                      <div className="bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-white">Troubleshooting</span>
                          <p className="text-xxs text-white/40 mt-1 leading-relaxed">
                            If you run into issues with the live preview or widgets getting misplaced, resetting the browser cache can clear stale layout configurations. 
                            This will reload the application but your project files (.json) remain safe.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-500/20 hover:border-red-500/50 hover:bg-red-500/10 text-red-400 text-xs px-4 h-8"
                          onClick={handleResetLocalStorage}
                        >
                          Reset Application Cache
                        </Button>
                      </div>

                      {/* Privacy Disclaimers */}
                      <div className="text-xxs text-white/25 space-y-1.5 leading-relaxed pt-1">
                        <p className="font-bold text-white/35">Privacy & Disclaimers</p>
                        <p>
                          Coaster HUD Studio processes and stores all data locally on your system. 
                          No telemetry logs, CSV files, video tracks, or metadata are ever uploaded to remote servers.
                        </p>
                        <p>
                          WebAssembly FFmpeg encoders are bundled locally in your installation. 
                          Native encoding pipelines run directly within your local OS environment.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center gap-2 text-white/40">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--t-primary)]" />
            <span className="text-xs">Loading app settings...</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
