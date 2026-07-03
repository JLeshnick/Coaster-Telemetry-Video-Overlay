import { useState, useEffect, useMemo } from 'react';
import { Settings, Folder, ExternalLink, FileJson, Loader2, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import {
  ComposedChart, Line, XAxis, YAxis, ReferenceLine, ResponsiveContainer,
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

const PREVIEW_METRICS: MetricKey[] = ['speed', 'gForce', 'altitude', 'leanAngle'];

function CustomPreviewTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#0f0e1d] border border-white/15 rounded-lg p-2 text-xxs pointer-events-none space-y-0.5">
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

export function SettingsModal({ isOpen, onClose }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [selectedProject, setSelectedProject] = useState<LocalProject | null>(null);
  const [previewContent, setPreviewContent] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [visiblePreviewMetrics, setVisiblePreviewMetrics] = useState<Set<MetricKey>>(new Set(['speed', 'gForce']));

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

  const togglePreviewMetric = (metric: MetricKey) => {
    setVisiblePreviewMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(metric)) next.delete(metric);
      else next.add(metric);
      return next;
    });
  };

  const chartData = useMemo(() => {
    return previewContent?.telemetryData?.chartData || [];
  }, [previewContent]);

  const maxValues = useMemo(() => {
    if (chartData.length === 0) return {};
    const res: Partial<Record<MetricKey, number>> = {};
    for (const key of PREVIEW_METRICS) {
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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[#08070f] border-white/10 text-white max-w-5xl w-[95vw] h-[85vh] flex flex-col p-6">
        <DialogHeader className="flex flex-row items-center gap-2 border-b border-white/10 pb-4">
          <Settings className="w-5 h-5 text-[var(--t-primary)]" />
          <DialogTitle className="text-lg font-bold text-white">App Settings & Projects Manager</DialogTitle>
        </DialogHeader>

        {settings ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-5 gap-6 pt-4">
            
            {/* LEFT COLUMN: Storage settings & Projects list */}
            <div className="md:col-span-2 flex flex-col min-h-0 gap-5">
              
              {/* Directories Config Area */}
              <div className="space-y-3 shrink-0">
                <h3 className="text-xs font-semibold text-white/50 uppercase tracking-wider">Storage Directories</h3>
                
                {/* Projects Folder */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-xxs">
                    <span className="text-white/60 font-medium">Projects Directory</span>
                    <button 
                      onClick={() => handleOpenDir(settings.projectsDir)}
                      className="text-[var(--t-primary)] hover:underline flex items-center gap-0.5"
                    >
                      Open Folder <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={settings.projectsDir}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-xxs text-white/80 focus:outline-none truncate"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xxs px-2 h-7"
                      onClick={() => handleSelectDir('projectsDir', 'Select Projects saving folder')}
                    >
                      Change
                    </Button>
                  </div>
                </div>

                {/* Open Folder */}
                <div className="space-y-1">
                  <span className="text-xxs text-white/60 font-medium block">Default Open Directory</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={settings.defaultOpenDir}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-xxs text-white/80 focus:outline-none truncate"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xxs px-2 h-7"
                      onClick={() => handleSelectDir('defaultOpenDir', 'Select Default Files Directory')}
                    >
                      Change
                    </Button>
                  </div>
                </div>

                {/* Export Folder */}
                <div className="space-y-1">
                  <span className="text-xxs text-white/60 font-medium block">Default Export Directory</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={settings.defaultExportDir}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-xxs text-white/80 focus:outline-none truncate"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-white/10 hover:bg-white/5 text-white shrink-0 text-xxs px-2 h-7"
                      onClick={() => handleSelectDir('defaultExportDir', 'Select Default Export Directory')}
                    >
                      Change
                    </Button>
                  </div>
                </div>
              </div>

              {/* Projects List Area */}
              <div className="flex-1 flex flex-col min-h-0 border-t border-white/10 pt-4 gap-2">
                <div className="flex justify-between items-center shrink-0">
                  <h3 className="text-xs font-semibold text-white/50 uppercase tracking-wider">Available Projects</h3>
                  <span className="text-xxs text-white/40">{projects.length} found</span>
                </div>

                <ScrollArea className="flex-1 border border-white/10 rounded-xl bg-white/5 p-1.5">
                  {loadingProjects ? (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-white/40 py-12">
                      <Loader2 className="w-5 h-5 animate-spin text-[var(--t-primary)]" />
                      <span className="text-xxs">Scanning projects folder...</span>
                    </div>
                  ) : projects.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-white/40 p-4 py-12">
                      <FileJson className="w-8 h-8 mb-2 text-white/20" />
                      <span className="text-xs font-semibold">No Projects Found</span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {projects.map((proj) => (
                        <div 
                          key={proj.id}
                          onClick={() => handleSelectProject(proj)}
                          className={`group flex flex-col p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                            selectedProject?.id === proj.id 
                              ? 'border-[var(--t-primary)] bg-[var(--t-primary)]/10' 
                              : 'border-white/5 hover:border-white/15 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <span className="text-xs font-semibold text-white group-hover:text-[var(--t-primary)] transition-colors truncate">{proj.name}</span>
                          <span className="text-xxs text-white/40 mt-0.5 truncate">{proj.filePath.split('/').pop()}</span>
                          <span className="text-[10px] text-white/30 mt-1">{formatLastSaved(proj.updatedAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </div>
            </div>

            {/* RIGHT COLUMN: Project Telemetry Preview Panel */}
            <div className="md:col-span-3 border-l border-white/10 pl-6 flex flex-col min-h-0">
              {loadingPreview ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-white/40">
                  <Loader2 className="w-8 h-8 animate-spin text-[var(--t-primary)]" />
                  <span className="text-xs">Parsing telemetry data...</span>
                </div>
              ) : selectedProject && previewContent ? (
                <div className="flex-1 flex flex-col min-h-0 gap-4">
                  {/* Selected Project Header */}
                  <div className="flex justify-between items-start shrink-0">
                    <div className="space-y-0.5 text-left">
                      <span className="text-xxs text-white/40 uppercase tracking-widest">Selected Project Preview</span>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        {previewContent.name}
                      </h4>
                      <p className="text-xxs text-white/30 max-w-md truncate">{selectedProject.filePath}</p>
                    </div>
                    <Button
                      size="sm"
                      className="bg-[var(--t-primary)] hover:bg-[var(--t-primary)]/80 text-black font-semibold text-xs px-4 gap-1.5 h-9 shrink-0 shadow-lg"
                      onClick={() => handleLoadProject(selectedProject, previewContent)}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Load Project
                    </Button>
                  </div>

                  {/* Metadata Stats Row */}
                  <div className="grid grid-cols-3 gap-2.5 shrink-0">
                    <div className="bg-white/5 border border-white/5 rounded-lg p-2 flex flex-col text-left">
                      <span className="text-xxs text-white/40">Telemetry Duration</span>
                      <span className="text-sm font-bold font-mono text-white/95 mt-0.5">
                        {previewContent.telemetryData?.duration ? `${previewContent.telemetryData.duration.toFixed(1)}s` : 'N/A'}
                      </span>
                    </div>
                    <div className="bg-white/5 border border-white/5 rounded-lg p-2 flex flex-col text-left">
                      <span className="text-xxs text-white/40">Data Sample Count</span>
                      <span className="text-sm font-bold font-mono text-white/95 mt-0.5">
                        {chartData.length ? `${chartData.length.toLocaleString()} pts` : 'N/A'}
                      </span>
                    </div>
                    <div className="bg-white/5 border border-white/5 rounded-lg p-2 flex flex-col text-left">
                      <span className="text-xxs text-white/40">Source Video</span>
                      <span className="text-xs font-bold text-white/95 mt-1 truncate" title={previewContent.videoFilePath || 'No video file linked'}>
                        {previewContent.videoFilePath ? previewContent.videoFilePath.split('/').pop() : 'None'}
                      </span>
                    </div>
                  </div>

                  {/* Telemetry Trace Plot Container */}
                  <div className="flex-1 flex flex-col min-h-0 border border-white/10 rounded-xl bg-white/5 p-4 gap-3">
                    
                    {/* Trace Selector Check-Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-white/5 pb-2.5">
                      <span className="text-xxs font-semibold text-white/40 uppercase tracking-wider">Peek Telemetry Traces</span>
                      <div className="flex gap-1.5">
                        {PREVIEW_METRICS.map((key) => {
                          const def = METRICS[key];
                          const maxVal = maxValues[key];
                          if (!def || maxVal === undefined) return null;
                          const active = visiblePreviewMetrics.has(key);
                          return (
                            <button
                              key={key}
                              onClick={() => togglePreviewMetric(key)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xxs font-semibold border transition-all ${
                                active
                                  ? 'bg-white/10 text-white'
                                  : 'bg-transparent text-white/40 border-white/5 hover:border-white/10 hover:text-white/60'
                              }`}
                              style={active ? { borderColor: def.defaultColor } : {}}
                            >
                              <span 
                                className="w-1.5 h-1.5 rounded-full" 
                                style={{ backgroundColor: active ? def.defaultColor : 'rgba(255,255,255,0.2)' }}
                              />
                              {def.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Chart Plot Area */}
                    <div className="flex-1 min-h-0 cursor-crosshair">
                      {chartData.length > 0 && visiblePreviewMetrics.size > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart
                            data={chartData}
                            margin={{ top: 5, right: 10, bottom: 5, left: -25 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                            <XAxis
                              dataKey="t"
                              tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 9 }}
                              tickLine={false}
                              axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                              tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
                            />
                            <YAxis
                              tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 9 }}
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
                        <div className="h-full flex items-center justify-center text-white/30 text-xs">
                          Enable one or more telemetry traces above to view the plot.
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center text-white/30 text-xs">
                          No telemetry timeline data saved in this project file.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-white/40 p-4">
                  <FileJson className="w-12 h-12 mb-2 text-white/10" />
                  <span className="text-sm font-semibold">Select a Project to Inspect</span>
                  <span className="text-xs mt-1 max-w-sm">
                    Click any project from the available list on the left to peek at its telemetry timeline, metadata, and traces.
                  </span>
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
