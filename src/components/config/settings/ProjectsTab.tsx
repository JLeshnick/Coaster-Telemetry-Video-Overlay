import { useState, useMemo } from 'react';
import { Loader2, FileJson, Trash2, Play, AlertTriangle, Film, FolderOpen, ExternalLink, Database, ChevronUp, ChevronDown, Eye, EyeOff, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { METRICS } from '@/lib/constants';
import type { MetricKey } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  ComposedChart, Line, XAxis, YAxis, ResponsiveContainer,
  CartesianGrid, Tooltip as RechartsTooltip,
} from 'recharts';

interface LocalProject {
  id: string;
  name: string;
  filePath: string;
  updatedAt: number;
  videoFilePath?: string;
}

interface ProjectsTabProps {
  projects: LocalProject[];
  loadingProjects: boolean;
  setProjects: (projects: LocalProject[]) => void;
  onCloseSettings: () => void;
}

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

export function ProjectsTab({ projects, loadingProjects, setProjects, onCloseSettings }: ProjectsTabProps) {
  const [selectedProject, setSelectedProject] = useState<LocalProject | null>(null);
  const [previewContent, setPreviewContent] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [metricGroupExpanded, setMetricGroupExpanded] = useState(true);
  const [visiblePreviewMetrics, setVisiblePreviewMetrics] = useState<Set<MetricKey>>(DEFAULT_VISIBLE_METRICS);

  const pStore = useProjectStore();
  const electronAPI = (window as any).electronAPI;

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
        // In Electron, bypass reading video file content into memory and stream it via local file:// url.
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

      if (rawData.videoMetadata) {
        pStore.setVideoMetadata(rawData.videoMetadata);
      }
      if (rawData.displayTimezone) {
        pStore.setDisplayTimezone(rawData.displayTimezone);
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
      onCloseSettings();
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

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* LEFT: Project List */}
      <div className="w-[350px] shrink-0 border-r border-[var(--t-border)] flex flex-col p-4 gap-3 bg-[var(--t-bg-alt)]">
        <div className="flex justify-between items-center shrink-0">
          <h3 className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Projects</h3>
          <span className="text-[10px] text-[var(--t-text-muted)]/50 font-mono">{projects.length} saved</span>
        </div>

        <ScrollArea className="flex-1 -mx-1">
          <div className="px-1 font-sans">
            {loadingProjects ? (
              <div className="flex flex-col items-center justify-center gap-2 text-[var(--t-text-muted)]/60 py-16">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--t-primary)]" />
                <span className="text-xxs">Scanning projects folder...</span>
              </div>
            ) : projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center text-[var(--t-text-muted)]/60 p-4 py-16">
                <FileJson className="w-8 h-8 mb-2 text-[var(--t-text-muted)]/20" />
                <span className="text-xs font-semibold text-[var(--t-text)] opacity-85">No Projects Found</span>
                <span className="text-xxs text-[var(--t-text-muted)]/50 max-w-[200px] mt-1 text-center font-normal">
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
                        ? 'border-[var(--t-primary)]/40 bg-[var(--t-primary)]/8 text-[var(--t-text)]' 
                        : 'border-[var(--t-border)] hover:border-[var(--t-text-muted)]/20 bg-[var(--t-panel)] hover:bg-[var(--t-panel)]/80 text-[var(--t-text-muted)]'
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <div className={cn(
                        'w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 transition-colors',
                        selectedProject?.id === proj.id ? 'bg-[var(--t-primary)]' : 'bg-[var(--t-text-muted)]/30 group-hover:bg-[var(--t-text-muted)]/60'
                      )} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className={cn(
                            'text-xs font-semibold transition-colors block truncate flex-1',
                            selectedProject?.id === proj.id ? 'text-[var(--t-primary)]' : 'text-[var(--t-text)] group-hover:text-[var(--t-primary)]/70'
                          )}>{proj.name}</span>
                          <span className="text-[9px] text-[var(--t-text-muted)]/50 font-mono shrink-0">{proj.id}</span>
                        </div>
                        <span className="text-[9px] text-[var(--t-text-muted)] mt-0.5 truncate block font-normal">{proj.filePath.split('/').pop()}</span>
                        <span className="text-[9px] text-[var(--t-text-muted)]/80 mt-0.5 block font-normal">{formatLastSaved(proj.updatedAt)}</span>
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
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden font-sans">
        {loadingPreview ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-[var(--t-text-muted)]">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--t-primary)]" />
            <span className="text-xs">Parsing telemetry data...</span>
          </div>
        ) : selectedProject && previewContent ? (
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-5 gap-4">
            
            {/* Inspector Header */}
            <div className="flex justify-between items-start gap-4 shrink-0">
              <div className="space-y-0.5 text-left min-w-0 flex-1">
                <span className="text-[10px] text-[var(--t-text-muted)] uppercase tracking-widest font-semibold">Project Inspector</span>
                <h4 className="text-xl font-bold text-[var(--t-text)] truncate">{previewContent.name}</h4>
                <div className="flex items-center gap-2 mt-0.5 min-w-0">
                  <span className="text-[9px] text-[var(--t-text-muted)] font-mono bg-[var(--t-panel)] border border-[var(--t-border)] px-1.5 py-0.5 rounded shrink-0">ID: {previewContent.id || selectedProject.id}</span>
                  <p className="text-[10px] text-[var(--t-text-muted)]/50 truncate font-mono flex-1" title={selectedProject.filePath}>{selectedProject.filePath}</p>
                </div>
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
                  variant="primary"
                  className="text-xs px-4 gap-1.5 h-8 shadow-lg"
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
                    <h5 className="text-xs font-bold text-[var(--t-text)]">Delete Project File?</h5>
                    <p className="text-xxs text-[var(--t-text-muted)] leading-relaxed font-normal">
                      Are you sure you want to delete <span className="font-semibold text-[var(--t-text)]">"{selectedProject.name}"</span>? 
                      This only deletes the project configuration (.json). Your original POV video and raw CSV telemetry files will <span className="underline font-semibold text-[var(--t-text)]">NOT</span> be modified.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 shrink-0">
                  <Button size="xs" variant="ghost" className="text-[var(--t-text-muted)] hover:text-[var(--t-text)] text-xxs h-7" onClick={() => setShowDeleteConfirm(false)} disabled={deleting}>
                    Cancel
                  </Button>
                  <Button size="xs" className="bg-red-600 hover:bg-red-500 text-white font-semibold text-xxs px-3 h-7" onClick={handleDeleteProject} disabled={deleting}>
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </Button>
                </div>
              </div>
            )}

            {/* Telemetry Chart Preview */}
            <div className="flex flex-col border border-[var(--t-border)] rounded-xl bg-[var(--t-panel)] overflow-hidden hover:shadow-lg transition-shadow shrink-0" style={{ height: '360px', minHeight: '320px' }}>
              <div className="flex items-start justify-between gap-3 p-3.5 border-b border-[var(--t-border)] shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Telemetry Traces</span>
                  {availableChartMetrics.length > 0 && (
                    <span className="text-[9px] text-[var(--t-text-muted)]/50 font-mono font-normal">
                      {visiblePreviewMetrics.size}/{availableChartMetrics.length} visible
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 font-normal">
                  <button
                    onClick={() => setMetricGroupExpanded(!metricGroupExpanded)}
                    className="flex items-center gap-1 text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-text)] transition-colors"
                  >
                    {metricGroupExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    {metricGroupExpanded ? 'Collapse' : 'Expand'} traces
                  </button>
                  {availableChartMetrics.length > 0 && (
                    <button
                      onClick={toggleAllMetrics}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)] transition-all border border-[var(--t-border)] hover:border-[var(--t-text-muted)]/30"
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

              {metricGroupExpanded && (
                <div className="flex flex-wrap gap-1.5 px-3.5 py-2.5 border-b border-[var(--t-border)] shrink-0 bg-[var(--t-bg-alt)] justify-start font-normal">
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
                            ? 'bg-[var(--t-primary)]/10 text-[var(--t-text)]'
                            : 'bg-transparent text-[var(--t-text-muted)] border-[var(--t-border)] hover:border-[var(--t-text-muted)]/40 hover:text-[var(--t-text)]'
                        )}
                        style={active ? { borderColor: def.defaultColor, backgroundColor: `${def.defaultColor}18` } : {}}
                        title={maxVal !== undefined ? `Peak: ${maxVal.toFixed(2)} ${def.unit}` : undefined}
                      >
                        <span 
                          className="w-1.5 h-1.5 rounded-full shrink-0" 
                          style={{ backgroundColor: active ? def.defaultColor : 'rgba(150,150,150,0.3)' }}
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
                    <span className="text-xxs text-[var(--t-text-muted)] px-2 font-normal">No chartable traces in this project.</span>
                  )}
                </div>
              )}

              <div className="flex-1 min-h-0 cursor-crosshair p-2 font-normal">
                {chartData.length > 0 && visiblePreviewMetrics.size > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartData}
                      margin={{ top: 8, right: 12, bottom: 4, left: -20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(150,150,150,0.05)" />
                      <XAxis
                        dataKey="t"
                        tick={{ fill: 'var(--t-text-muted)', fontSize: 9 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--t-border)' }}
                        tickFormatter={(v) => `${Number(v).toFixed(0)}s`}
                      />
                      <YAxis
                        tick={{ fill: 'var(--t-text-muted)', fontSize: 9 }}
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
                  <div className="h-full flex items-center justify-center text-[var(--t-text-muted)] text-xs">
                    Enable one or more telemetry traces above to view the plot.
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-[var(--t-text-muted)] text-xs">
                    No telemetry timeline data saved in this project file.
                  </div>
                )}
              </div>
            </div>

            {/* Metadata Stat Cards */}
            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-3 flex flex-col text-left">
                <span className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide font-semibold">Duration</span>
                <span className="text-lg font-bold font-mono text-[var(--t-text)] mt-1 leading-none">
                  {previewContent.telemetryData?.duration ? `${previewContent.telemetryData.duration.toFixed(1)}s` : '—'}
                </span>
              </div>
              <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-3 flex flex-col text-left">
                <span className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide font-semibold">Data Points</span>
                <span className="text-lg font-bold font-mono text-[var(--t-text)] mt-1 leading-none">
                  {chartData.length ? chartData.length.toLocaleString() : '—'}
                </span>
              </div>
              <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-3 flex flex-col text-left">
                <span className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide font-semibold">Sensors Active</span>
                <span className="text-lg font-bold font-mono text-[var(--t-text)] mt-1 leading-none">
                  {availableChartMetrics.length}
                </span>
              </div>
            </div>

            {/* Linked Video Card */}
            {previewContent.videoFilePath && (
              <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 shrink-0">
                <div className="flex items-center gap-2 mb-2">
                  <Film className="w-3.5 h-3.5 text-[var(--t-secondary)]" />
                  <span className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Linked Video</span>
                </div>
                <p className="text-sm font-bold text-[var(--t-text)] mb-0.5">{previewContent.videoFilePath.split('/').pop()}</p>
                <p className="text-[10px] text-[var(--t-text-muted)] font-mono break-all leading-relaxed text-left font-normal">{previewContent.videoFilePath}</p>
                {previewContent.videoMetadata && (
                  <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-[var(--t-border)] text-left font-normal">
                    {previewContent.videoMetadata.width && previewContent.videoMetadata.height && (
                      <div>
                        <p className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide">Resolution</p>
                        <p className="text-xs font-mono font-bold text-[var(--t-text)] opacity-90">{previewContent.videoMetadata.width}×{previewContent.videoMetadata.height}</p>
                      </div>
                    )}
                    {previewContent.videoMetadata.fps && (
                      <div>
                        <p className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide">FPS</p>
                        <p className="text-xs font-mono font-bold text-[var(--t-text)] opacity-90">{previewContent.videoMetadata.fps}</p>
                      </div>
                    )}
                    {previewContent.videoMetadata.codec && (
                      <div>
                        <p className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide">Codec</p>
                        <p className="text-xs font-mono font-bold text-[var(--t-text)] opacity-90">{previewContent.videoMetadata.codec}</p>
                      </div>
                    )}
                    {previewContent.videoMetadata.fileSizeBytes && (
                      <div>
                        <p className="text-[9px] text-[var(--t-text-muted)] uppercase tracking-wide">Size</p>
                        <p className="text-xs font-mono font-bold text-[var(--t-text)] opacity-90">
                          {(previewContent.videoMetadata.fileSizeBytes / (1024 * 1024)).toFixed(0)} MB
                        </p>
                      </div>
                    )}
                  </div>
                )}
                {previewContent.videoMetadata && (
                  previewContent.videoMetadata.cameraModel || 
                  previewContent.videoMetadata.cameraMake || 
                  previewContent.videoMetadata.lensModel ||
                  previewContent.videoMetadata.recordDate ||
                  previewContent.videoMetadata.location
                ) && (
                  <div className="mt-2 pt-2 border-t border-[var(--t-border)] space-y-1.5 text-left font-normal text-[10px]">
                    {(previewContent.videoMetadata.cameraMake || previewContent.videoMetadata.cameraModel) && (
                      <div className="flex items-center gap-1.5 text-[var(--t-text-muted)]">
                        <Cpu className="w-3.5 h-3.5 text-[var(--t-text-muted)]/50" />
                        <span>
                          {[previewContent.videoMetadata.cameraMake, previewContent.videoMetadata.cameraModel].filter(Boolean).join(' ')}
                        </span>
                      </div>
                    )}
                    {previewContent.videoMetadata.recordDate && (
                      <div className="flex items-start gap-1.5 text-[var(--t-text-muted)] pl-5">
                        <span className="text-[9px] text-[var(--t-text-muted)]/60 uppercase font-semibold mt-0.5">Recorded:</span>
                        <div className="flex flex-col gap-0.5 text-[9.5px]">
                          <span>
                            {(() => {
                              try {
                                const d = new Date(previewContent.videoMetadata.recordDate);
                                if (isNaN(d.getTime())) return previewContent.videoMetadata.recordDate;
                                
                                const displayTimezone = previewContent.displayTimezone || pStore.displayTimezone;
                                
                                const local = d.toLocaleString([], {
                                  timeZone: displayTimezone,
                                  year: 'numeric', month: 'short', day: 'numeric',
                                  hour: '2-digit', minute: '2-digit'
                                });
                                let tz = '';
                                try {
                                  const parts = new Intl.DateTimeFormat('en-US', { timeZone: displayTimezone, timeZoneName: 'short' }).formatToParts(d);
                                  tz = parts.find(p => p.type === 'timeZoneName')?.value || '';
                                } catch {
                                  // ignore
                                }
                                return `${local}${tz ? ` ${tz}` : ''}`;
                              } catch {
                                  return previewContent.videoMetadata.recordDate;
                              }
                            })()}
                          </span>
                          <span className="text-[var(--t-text-muted)]/40 text-[9px]">
                            {(() => {
                              try {
                                const d = new Date(previewContent.videoMetadata.recordDate);
                                if (isNaN(d.getTime())) return '';
                                const utc = d.toLocaleString([], { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                                return `${utc} UTC`;
                              } catch {
                                return '';
                              }
                            })()}
                          </span>
                        </div>
                      </div>
                    )}
                    {previewContent.videoMetadata.lensModel && (
                      <div className="flex items-center gap-1.5 text-[var(--t-text-muted)] pl-5">
                        <span className="text-[9px] text-[var(--t-text-muted)]/60 uppercase font-semibold">Lens:</span>
                        <span>{previewContent.videoMetadata.lensModel}</span>
                      </div>
                    )}
                    {previewContent.videoMetadata.location && (
                      <div className="flex items-center gap-1.5 text-[var(--t-text-muted)] pl-5">
                        <span className="text-[9px] text-[var(--t-text-muted)]/60 uppercase font-semibold">Location:</span>
                        <span className="font-mono">{previewContent.videoMetadata.location}</span>
                      </div>
                    )}
                    
                    {/* EXIF details */}
                    {(previewContent.videoMetadata.exposureTime || 
                      previewContent.videoMetadata.fNumber || 
                      previewContent.videoMetadata.isoSpeed || 
                      previewContent.videoMetadata.focalLength
                    ) && (
                      <div className="grid grid-cols-4 gap-2 pt-1.5 border-t border-[var(--t-border)] mt-1.5 pl-5">
                        {previewContent.videoMetadata.exposureTime && (
                          <div>
                            <p className="text-[8px] text-[var(--t-text-muted)]/60 uppercase font-semibold">Shutter</p>
                            <p className="text-[10px] font-mono font-bold text-[var(--t-text-muted)]">{previewContent.videoMetadata.exposureTime}s</p>
                          </div>
                        )}
                        {previewContent.videoMetadata.fNumber && (
                          <div>
                            <p className="text-[8px] text-[var(--t-text-muted)]/60 uppercase font-semibold">Aperture</p>
                            <p className="text-[10px] font-mono font-bold text-[var(--t-text-muted)]">{previewContent.videoMetadata.fNumber}</p>
                          </div>
                        )}
                        {previewContent.videoMetadata.isoSpeed && (
                          <div>
                            <p className="text-[8px] text-[var(--t-text-muted)]/60 uppercase font-semibold">ISO</p>
                            <p className="text-[10px] font-mono font-bold text-[var(--t-text-muted)]">{previewContent.videoMetadata.isoSpeed}</p>
                          </div>
                        )}
                        {previewContent.videoMetadata.focalLength && (
                          <div>
                            <p className="text-[8px] text-[var(--t-text-muted)]/60 uppercase font-semibold">Focal</p>
                            <p className="text-[10px] font-mono font-bold text-[var(--t-text-muted)]">{previewContent.videoMetadata.focalLength}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {electronAPI?.revealFile && (
                  <button
                    onClick={() => electronAPI.revealFile(previewContent.videoFilePath)}
                    className="mt-3 flex items-center gap-1.5 text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-primary)] transition-colors group font-normal"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Show in Finder</span>
                    <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                )}
                {previewContent.videoMetadata?.allTags && previewContent.videoMetadata.allTags.length > 0 && (
                  <details className="mt-3 pt-3 border-t border-[var(--t-border)] group/details text-left font-normal">
                    <summary className="cursor-pointer flex items-center gap-1.5 text-[10px] text-[var(--t-text-muted)] hover:text-[var(--t-text)] transition-colors list-none">
                      <span className="text-[10px]">▶</span>
                      <span>All Metadata Tags ({previewContent.videoMetadata.allTags.length})</span>
                    </summary>
                    <div className="mt-2 space-y-0.5 max-h-40 overflow-y-auto pr-1">
                      {previewContent.videoMetadata.allTags.map((t: { key: string; value: string }, i: number) => (
                        <div key={i} className="flex gap-2 items-baseline">
                          <span className="text-[9px] font-mono text-[var(--t-primary)]/60 shrink-0 w-44 truncate" title={t.key}>{t.key}</span>
                          <span className="text-[9px] text-[var(--t-text-muted)] font-mono break-all">{t.value}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}

            {/* Raw Telemetry Files Card */}
            {previewContent.detectedFilePaths && previewContent.detectedFilePaths.length > 0 && (
              <div className="bg-[var(--t-panel)] border border-[var(--t-border)] rounded-xl p-4 shrink-0">
                <div className="flex items-center gap-2 mb-3">
                  <Database className="w-3.5 h-3.5 text-[var(--t-tertiary)]" />
                  <span className="text-[10px] font-bold text-[var(--t-text-muted)] uppercase tracking-widest">Raw Telemetry Files</span>
                  <span className="ml-auto text-[9px] text-[var(--t-text-muted)]/50 font-mono font-normal">{previewContent.detectedFilePaths.length} file{previewContent.detectedFilePaths.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-2 font-normal">
                  {previewContent.detectedFilePaths.map((df: any, idx: number) => (
                    <div key={idx} className="flex items-start justify-between gap-3 p-2.5 bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded-lg group text-left">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-[var(--t-text)] truncate">{df.name}</p>
                          {df.sensor && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[var(--t-tertiary)]/10 text-[var(--t-tertiary)] border border-[var(--t-tertiary)]/20 shrink-0">
                              {df.sensor}
                            </span>
                          )}
                        </div>
                        <p className="text-[9px] text-[var(--t-text-muted)] font-mono break-all leading-relaxed mt-1">{df.path}</p>
                      </div>
                      {electronAPI?.revealFile && df.path && (
                        <button
                          onClick={() => electronAPI.revealFile(df.path)}
                          className="shrink-0 text-[var(--t-text-muted)]/40 hover:text-[var(--t-tertiary)] transition-colors mt-0.5"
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
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[var(--t-text-muted)] p-6">
            <div className="w-14 h-14 rounded-2xl bg-[var(--t-panel)] border border-[var(--t-border)] flex items-center justify-center mb-4">
              <FileJson className="w-7 h-7 text-[var(--t-text-muted)]/20" />
            </div>
            <span className="text-sm font-semibold text-[var(--t-text)] opacity-70">Select a Project to Inspect</span>
            <span className="text-xxs mt-2 max-w-[260px] leading-relaxed font-normal">
              Click any project from the list on the left to peek at its telemetry traces, metadata, and linked video.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
