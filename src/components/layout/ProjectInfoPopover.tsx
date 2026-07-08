import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Info, X, Film, Calendar, FileJson, FolderOpen, Layers, ExternalLink, ChevronDown, ChevronUp, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { cn } from '@/lib/utils';

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(dateStr: string | null): React.ReactNode {
  if (!dateStr) return '—';
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    
    const displayTimezone = useProjectStore.getState().displayTimezone;
    
    const localStr = date.toLocaleString([], {
      timeZone: displayTimezone,
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    
    const utcStr = date.toLocaleString([], {
      timeZone: 'UTC',
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    
    let tz = '';
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: displayTimezone, timeZoneName: 'short' }).formatToParts(date);
      tz = parts.find(p => p.type === 'timeZoneName')?.value || '';
    } catch (_) {
      // ignore
    }
    const tzSuffix = tz ? ` (${tz})` : '';

    return (
      <span className="flex flex-col items-end text-right">
        <span>{localStr}{tzSuffix}</span>
        <span className="text-[10px] text-white/40 mt-0.5">{utcStr} UTC</span>
      </span>
    );
  } catch {
    return dateStr;
  }
}

interface InfoRowProps {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}

function InfoRow({ label, value, mono = false }: InfoRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-white/5 last:border-0">
      <span className="text-[10px] text-white/40 shrink-0 uppercase tracking-wide font-semibold">{label}</span>
      <span className={cn('text-xs text-white/85 text-right break-all leading-snug', mono && 'font-mono')}>{value || '—'}</span>
    </div>
  );
}

export function ProjectInfoPopover() {
  const [open, setOpen] = useState(false);
  const [showRawTags, setShowRawTags] = useState(false);
  const { projectName, projectId, lastSaved, videoFilePath, videoMetadata, detectedFiles, projectFilePath } = useProjectStore();
  const duration = useTelemetryStore((s) => s.duration);
  const sensorCoverage = useTelemetryStore((s) => s.sensorCoverage);
  const electronAPI = (window as any).electronAPI;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState<{ top: number; right: number }>({ top: 0, right: 0 });

  const updatePosition = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + window.scrollY,
        right: window.innerWidth - rect.right,
      });
    }
  };

  useEffect(() => {
    if (open) {
      updatePosition();
      window.addEventListener('resize', updatePosition);
      return () => window.removeEventListener('resize', updatePosition);
    }
  }, [open]);

  const hasProject = !!projectName;

  const handleReveal = async (path: string) => {
    if (electronAPI?.revealFile) await electronAPI.revealFile(path);
  };

  if (!hasProject) return null;

  const meta = videoMetadata;

  // Format resolution
  const resolution = meta?.width && meta?.height ? `${meta.width} × ${meta.height}` : null;
  const fpsLabel = meta?.fps ? `${meta.fps} fps` : null;
  const cameraLabel = [meta?.cameraMake, meta?.cameraModel].filter(Boolean).join(' ') || null;
  const fileSizeLabel = formatBytes(meta?.fileSizeBytes ?? null);

  // Sensor count
  const activeSensors = Object.values(sensorCoverage || {}).filter(v => (v ?? 0) > 0).length;

  return (
    <div className="relative">
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        className={cn(
          'gap-1.5 h-8 px-2 transition-colors',
          open ? 'text-[var(--t-primary)] bg-[var(--t-primary)]/10' : 'text-white/40 hover:text-white'
        )}
        onClick={() => setOpen((o) => !o)}
        title="Project Info"
      >
        <Info className="w-3.5 h-3.5" />
        <span className="text-xs hidden sm:inline">Info</span>
      </Button>

      {open && createPortal(
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-[9999]" onClick={() => setOpen(false)} />

          {/* Popover panel */}
          <div 
            style={{ 
              position: 'fixed',
              top: `${coords.top + 8}px`,
              right: `${coords.right}px`,
            }}
            className="z-[10000] w-80 bg-[#0c0b18] border border-white/12 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8 bg-gradient-to-r from-[var(--t-primary)]/8 to-transparent">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[var(--t-primary)]/15 border border-[var(--t-primary)]/25 flex items-center justify-center shrink-0">
                  <FileJson className="w-3.5 h-3.5 text-[var(--t-primary)]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white leading-none">{projectName}</p>
                  <p className="text-[9px] text-white/35 mt-0.5 font-mono">{projectId?.slice(0, 12)}…</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="text-white/30 hover:text-white/80 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">


              {/* Project file */}
              {projectFilePath && (
                <div className="space-y-1">
                  <p className="text-[9px] text-white/30 uppercase tracking-widest font-semibold">Project File</p>
                  <div className="bg-white/3 border border-white/6 rounded-xl p-3 flex items-start justify-between gap-2">
                    <p className="text-[10px] text-white/60 font-mono break-all leading-relaxed flex-1">{projectFilePath}</p>
                    <button
                      onClick={() => handleReveal(projectFilePath)}
                      className="shrink-0 text-white/30 hover:text-[var(--t-primary)] transition-colors mt-0.5"
                      title="Reveal in Finder"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Telemetry summary */}
              <div className="space-y-1">
                <p className="text-[9px] text-white/30 uppercase tracking-widest font-semibold flex items-center gap-1.5">
                  <Layers className="w-3 h-3" /> Telemetry
                </p>
                <div className="bg-white/3 border border-white/6 rounded-xl p-3 space-y-0">
                  <InfoRow label="Duration" value={duration ? `${duration.toFixed(1)} s` : '—'} />
                  <InfoRow label="Active Sensors" value={activeSensors > 0 ? `${activeSensors} sensors` : '—'} />
                  {detectedFiles.length > 0 && (
                    <InfoRow
                      label="CSV Files"
                      value={`${detectedFiles.length} file${detectedFiles.length > 1 ? 's' : ''}`}
                    />
                  )}
                  {/* Folder reveal for CSV files */}
                  {detectedFiles.length > 0 && (() => {
                    const firstPath = (detectedFiles[0].file as any).path as string | undefined;
                    if (!firstPath) return null;
                    // Get the directory
                    const dirPath = firstPath.includes('/') 
                      ? firstPath.substring(0, firstPath.lastIndexOf('/')) 
                      : firstPath.substring(0, firstPath.lastIndexOf('\\'));
                    return (
                      <div className="pt-1.5 border-t border-white/5 mt-1">
                        <button
                          onClick={() => electronAPI?.revealFile?.(firstPath)}
                          className="flex items-center gap-1.5 text-[10px] text-white/35 hover:text-[var(--t-tertiary)] transition-colors group"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[200px]" title={dirPath}>{dirPath.split('/').pop() || dirPath}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Video Info */}
              {videoFilePath && (
                <div className="space-y-1">
                  <p className="text-[9px] text-white/30 uppercase tracking-widest font-semibold flex items-center gap-1.5">
                    <Film className="w-3 h-3" /> Video
                  </p>
                  <div className="bg-white/3 border border-white/6 rounded-xl p-3 space-y-0">
                    <div className="flex items-start justify-between gap-2 mb-2 pb-2 border-b border-white/5">
                      <p className="text-[10px] text-white/70 font-mono break-all leading-relaxed flex-1">{videoFilePath}</p>
                      <button
                        onClick={() => handleReveal(videoFilePath)}
                        className="shrink-0 text-white/30 hover:text-[var(--t-primary)] transition-colors mt-0.5"
                        title="Reveal in Finder"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <InfoRow label="Size" value={fileSizeLabel} mono />
                    <InfoRow label="Resolution" value={resolution} mono />
                    <InfoRow label="Frame Rate" value={fpsLabel} mono />
                    <InfoRow label="Codec" value={meta?.codec} mono />
                    {cameraLabel && <InfoRow label="Camera" value={cameraLabel} />}
                    {meta?.lensModel && <InfoRow label="Lens" value={meta.lensModel} />}
                    {meta?.recordDate && <InfoRow label="Recorded" value={formatDate(meta.recordDate)} />}
                    {meta?.software && <InfoRow label="Software" value={meta.software} />}
                    {meta?.location && <InfoRow label="Location" value={meta.location} mono />}
                    
                    {/* EXIF details */}
                    {(meta?.exposureTime || meta?.fNumber || meta?.isoSpeed || meta?.focalLength) && (
                      <div className="pt-1.5 border-t border-white/5 mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
                        {meta.exposureTime && (
                          <div className="flex flex-col">
                            <span className="text-[8px] text-white/30 uppercase font-semibold">Shutter</span>
                            <span className="text-[10px] text-white/70 font-mono">{meta.exposureTime}s</span>
                          </div>
                        )}
                        {meta.fNumber && (
                          <div className="flex flex-col">
                            <span className="text-[8px] text-white/30 uppercase font-semibold">Aperture</span>
                            <span className="text-[10px] text-white/70 font-mono">{meta.fNumber}</span>
                          </div>
                        )}
                        {meta.isoSpeed && (
                          <div className="flex flex-col">
                            <span className="text-[8px] text-white/30 uppercase font-semibold">ISO</span>
                            <span className="text-[10px] text-white/70 font-mono">{meta.isoSpeed}</span>
                          </div>
                        )}
                        {meta.focalLength && (
                          <div className="flex flex-col">
                            <span className="text-[8px] text-white/30 uppercase font-semibold">Focal Length</span>
                            <span className="text-[10px] text-white/70 font-mono">{meta.focalLength}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Raw metadata tags — shown when camera model isn't detected OR as expandable debug panel */}
              {meta?.allTags && meta.allTags.length > 0 && (
                <div className="space-y-1">
                  <button
                    onClick={() => setShowRawTags(!showRawTags)}
                    className="flex items-center gap-1.5 text-[9px] text-white/25 hover:text-white/50 transition-colors w-full"
                  >
                    <Tag className="w-3 h-3" />
                    <span className="uppercase tracking-widest font-semibold">Raw Metadata Tags</span>
                    <span className="ml-auto text-white/20 font-mono">{meta.allTags.length} tags</span>
                    {showRawTags ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {showRawTags && (
                    <div className="bg-white/2 border border-white/5 rounded-xl p-3 space-y-1 max-h-48 overflow-y-auto">
                      {meta.allTags.map((t, i) => (
                        <div key={i} className="flex items-baseline gap-2 py-0.5">
                          <span className="text-[9px] font-mono text-[var(--t-primary)]/70 shrink-0 max-w-[120px] truncate" title={t.key}>{t.key}</span>
                          <span className="text-[9px] text-white/50 font-mono break-all leading-snug">{t.value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Last saved */}
              {lastSaved && (
                <div className="flex items-center gap-1.5 text-[9px] text-white/25 pt-1">
                  <Calendar className="w-3 h-3" />
                  Last saved: {new Date(lastSaved).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              )}
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
