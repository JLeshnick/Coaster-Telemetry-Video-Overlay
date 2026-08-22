import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, AlertCircle, Video, X, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useVideoExport, ExportFormat } from '@/hooks/useVideoExport';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useUIStore } from '@/stores/useUIStore';

import coasterAnimationUrl from '@/assets/coaster_animation.png';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function ExportPanel({ videoRef }: Props) {
  const [fps, setFps] = useState('30');
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState('18'); // CRF 18 or 12 Mbps
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const { status, progress, downloadUrl, startExport, cancelExport, errorMessage, exportedFilePath, resetExport } = useVideoExport({ videoRef, syncOffset });
  const setExportCompleted = useUIStore((s) => s.setExportCompleted);

  // Time and Stats tracking
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [finalSizeStr, setFinalSizeStr] = useState<string>('');

  useEffect(() => {
    if (status === 'done') setExportCompleted(true);
  }, [status, setExportCompleted]);

  useEffect(() => {
    let timer: any;
    if (status === 'exporting') {
      if (!startTime) {
        setStartTime(Date.now());
        setElapsedTime(0);
      }
      timer = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - (startTime ?? Date.now())) / 1000));
      }, 1000);
    } else if (status !== 'done') {
      setStartTime(null);
      setElapsedTime(0);
    }
    return () => clearInterval(timer);
  }, [status, startTime]);

  useEffect(() => {
    if (status === 'done' && exportedFilePath && (window as any).electronAPI) {
      (window as any).electronAPI.statFile(exportedFilePath).then((res: any) => {
        if (res.success && res.size) {
          const sizeMB = Math.round((res.size / (1024 * 1024)) * 10) / 10;
          setFinalSizeStr(sizeMB > 1024 ? `${(sizeMB / 1024).toFixed(1)} GB` : `${sizeMB} MB`);
        }
      });
    } else {
      setFinalSizeStr('');
    }
  }, [status, exportedFilePath]);

  const { trimStart, trimEnd, duration: videoDuration } = usePlaybackStore();
  const exportDuration = (trimEnd || videoDuration) - trimStart;

  // File size calculation:
  let estimatedBitrateMbps = 6;
  if (format === 'mp4') {
    if (quality === '18') estimatedBitrateMbps = 15;
    else if (quality === '23') estimatedBitrateMbps = 6;
    else if (quality === '28') estimatedBitrateMbps = 2.5;
  } else {
    estimatedBitrateMbps = Number(quality) || 12;
  }
  const estimatedSizeBytes = (exportDuration * estimatedBitrateMbps * 1000000) / 8;
  const estimatedSizeMB = Math.round((estimatedSizeBytes / (1024 * 1024)) * 10) / 10;

  // Render duration estimation:
  let speedFactor = 1.0;
  if (format === 'webm') {
    speedFactor = 1.0; // WebM is real-time capture
  } else {
    speedFactor = fps === '60' ? 3.0 : 1.5;
  }
  const estimatedTimeSec = Math.round(exportDuration * speedFactor);
  const estimatedTimeStr = estimatedTimeSec > 60 
    ? `${Math.floor(estimatedTimeSec / 60)}m ${estimatedTimeSec % 60}s`
    : `${estimatedTimeSec}s`;

  const remainingTime = progress > 5 ? Math.round((elapsedTime / progress) * (100 - progress)) : null;

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  return (
    <div className="space-y-5 text-left">
      <div className="space-y-4">
        <label className="block mb-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--t-text-muted)]">
          Render & Output Settings
        </label>
        
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-semibold text-[var(--t-text-muted)]">Target Framerate</Label>
            <Select value={fps} onValueChange={setFps} disabled={status === 'exporting'}>
              <SelectTrigger className="w-full h-8 bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
                <SelectItem value="30">30 FPS</SelectItem>
                <SelectItem value="60">60 FPS</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-semibold text-[var(--t-text-muted)]">Container Format</Label>
            <Select value={format} onValueChange={(v: ExportFormat) => setFormat(v)} disabled={status === 'exporting'}>
              <SelectTrigger className="w-full h-8 bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
                <SelectItem value="mp4">MP4 (H.264 Audio/Video)</SelectItem>
                <SelectItem value="webm">WebM (VP9 Fast)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-1.5 col-span-2">
            <Label className="text-[11px] font-semibold text-[var(--t-text-muted)]">Encoding Quality</Label>
            <Select value={quality} onValueChange={setQuality} disabled={status === 'exporting'}>
              <SelectTrigger className="w-full h-8 bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--t-card)] border-[var(--t-border)] text-[var(--t-text)]">
                {format === 'mp4' ? (
                  <>
                    <SelectItem value="18">Ultra High Quality (CRF 18)</SelectItem>
                    <SelectItem value="23">Standard Quality (CRF 23)</SelectItem>
                    <SelectItem value="28">Compact Size (CRF 28)</SelectItem>
                  </>
                ) : (
                  <>
                    <SelectItem value="24">24 Mbps (Ultra High)</SelectItem>
                    <SelectItem value="12">12 Mbps (Standard)</SelectItem>
                    <SelectItem value="6">6 Mbps (Compact)</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Estimation Card */}
      <div className="p-3.5 rounded-xl border space-y-2.5 text-left bg-[var(--t-card)]" style={{ borderColor: 'var(--t-border)' }}>
        <h4 className="text-[11px] font-bold text-[var(--t-text)] uppercase tracking-wider">Estimated Resource Usage</h4>
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="space-y-0.5">
            <span className="text-[var(--t-text-muted)] text-[10.5px] block">Output File Size</span>
            <span className="text-sm font-semibold text-[var(--t-text)] font-mono">
              ~{estimatedSizeMB > 1000 ? `${(estimatedSizeMB / 1024).toFixed(1)} GB` : `${estimatedSizeMB} MB`}
            </span>
          </div>
          <div className="space-y-0.5">
            <span className="text-[var(--t-text-muted)] text-[10.5px] block">Render Duration</span>
            <span className="text-sm font-semibold text-[var(--t-text)] font-mono">
              ~{estimatedTimeStr}
            </span>
          </div>
        </div>
        <p className="text-[10px] text-[var(--t-text-muted)] italic">
          * Estimates are approximations. Render speed varies with device performance.
        </p>
      </div>

      <div className="p-3 rounded-lg border bg-[var(--t-bg-alt)]" style={{ borderColor: 'var(--t-border)' }}>
        <h4 className="text-xs font-semibold text-[var(--t-text)] mb-2">Export Info</h4>
        <ul className="text-[11px] text-[var(--t-text-muted)] space-y-1.5 list-disc pl-4">
          {format === 'mp4' ? (
            <>
              <li>Exports as MP4 (H.264) via client-side ffmpeg engine</li>
              <li>Includes original audio track from source video</li>
              <li>Frame-accurate offline rendering</li>
            </>
          ) : (
            <>
              <li>Exports as WebM format (VP9 codec)</li>
              <li>Real-time canvas stream capture</li>
              <li>Lightweight in-browser encoding</li>
            </>
          )}
          <li>Output dimensions match configured aspect ratio</li>
        </ul>
      </div>

      <div className="space-y-3">
        <Button
          variant="primary"
          className="w-full font-semibold"
          onClick={() => startExport(Number(fps), format, Number(quality))}
        >
          <Video className="w-4 h-4 mr-2" />
          Start Export
        </Button>
        <p className="text-[10px] text-white/40 text-center px-4">
          {('showSaveFilePicker' in window) 
            ? 'This will render the video directly to your disk.' 
            : 'File API not supported; file will be generated in memory.'}
        </p>
      </div>

      {/* Full-Screen Blurring Exporting Overlay */}
      {status !== 'idle' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center export-backdrop backdrop-blur-xl animate-in fade-in duration-300">
          <div className="w-full max-w-lg glass rounded-2xl p-6 border border-white/10 shadow-2xl mx-4 space-y-6 text-center relative overflow-hidden">
            
            {/* Header / Icon */}
            <div className="flex flex-col items-center gap-3">
              {status === 'exporting' ? (
                <div 
                  className="w-full h-28 relative flex items-center justify-center overflow-hidden"
                  style={{ 
                    maskImage: 'linear-gradient(to right, transparent, black 35%, black 65%, transparent)',
                    WebkitMaskImage: 'linear-gradient(to right, transparent, black 35%, black 65%, transparent)' 
                  }}
                >
                  <img src={coasterAnimationUrl} alt="Rendering..." className="w-full h-full object-contain" />
                </div>
              ) : status === 'done' ? (
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Download className="w-8 h-8" />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
                  <AlertCircle className="w-8 h-8" />
                </div>
              )}

              <h2 className="text-xl font-semibold text-white">
                {status === 'exporting' ? 'Exporting Video...' : status === 'done' ? 'Export Successful!' : 'Export Failed'}
              </h2>
              <p className="text-xs text-white/50 px-4">
                {status === 'exporting' 
                  ? 'Rendering overlays frame-by-frame and encoding final video file. Please keep this window open.' 
                  : status === 'done' 
                    ? 'Your custom telemetry video is ready!' 
                    : errorMessage || 'An error occurred during video rendering.'}
              </p>
            </div>

            {/* Progress Section */}
            {status === 'exporting' && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-white/80">
                  <span className="font-medium">Total Completion</span>
                  <span className="font-mono font-bold">{progress}%</span>
                </div>
                <div className="h-3 bg-black/40 rounded-full overflow-hidden border border-white/5 p-0.5">
                  <div
                    className="h-full rounded-full transition-[width] duration-75 ease-out"
                    style={{ width: `${progress}%`, background: 'var(--t-primary)' }}
                  />
                </div>
              </div>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3 bg-white/5 border border-white/5 rounded-xl p-4 text-left text-xs font-sans">
              <div className="space-y-0.5">
                <span className="text-white/40 block uppercase tracking-wider font-semibold text-[10px]">Format & FPS</span>
                <span className="text-sm font-semibold text-white font-mono">{format.toUpperCase()} @ {fps} FPS</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-white/40 block uppercase tracking-wider font-semibold text-[10px]">Clip Duration</span>
                <span className="text-sm font-semibold text-white font-mono">{exportDuration.toFixed(1)}s</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-white/40 block uppercase tracking-wider font-semibold text-[10px]">Elapsed Time</span>
                <span className="text-sm font-semibold text-white font-mono">{formatSeconds(elapsedTime)}</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-white/40 block uppercase tracking-wider font-semibold text-[10px]">
                  {status === 'exporting' ? 'Time Remaining' : 'File Size'}
                </span>
                <span className="text-sm font-semibold text-white font-mono">
                  {status === 'exporting' 
                    ? (remainingTime !== null ? formatSeconds(remainingTime) : 'Calculating...') 
                    : (finalSizeStr || `~${estimatedSizeMB} MB`)}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5 pt-2">
              {status === 'exporting' && (
                <Button 
                  variant="destructive" 
                  onClick={cancelExport}
                  className="w-full font-semibold cursor-pointer"
                >
                  <X className="w-4 h-4 mr-2" />
                  Cancel Export
                </Button>
              )}

              {status === 'done' && (
                <>
                  {exportedFilePath && (
                    <div className="grid grid-cols-2 gap-3">
                      <Button 
                        variant="primary" 
                        onClick={() => (window as any).electronAPI.playFile(exportedFilePath)}
                        className="w-full gap-2 font-semibold cursor-pointer"
                      >
                        <Video className="w-4 h-4" />
                        Play Video
                      </Button>
                      <Button 
                        variant="outline" 
                        onClick={() => (window as any).electronAPI.revealFile(exportedFilePath)}
                        className="w-full gap-2 font-semibold border-white/20 hover:bg-white/5 text-white cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Open Folder
                      </Button>
                    </div>
                  )}
                  {!exportedFilePath && downloadUrl && (
                    <a href={downloadUrl} download={`coaster-overlay.${format}`} className="block w-full">
                      <Button variant="primary" className="w-full gap-2 font-semibold cursor-pointer">
                        <Download className="w-4 h-4" />
                        Download Video
                      </Button>
                    </a>
                  )}
                  <Button 
                    variant="outline" 
                    onClick={resetExport}
                    className="w-full font-semibold border-white/10 hover:bg-white/5 text-white cursor-pointer"
                  >
                    Close
                  </Button>
                </>
              )}

              {status === 'error' && (
                <Button 
                  variant="outline" 
                  onClick={resetExport}
                  className="w-full font-semibold border-white/10 hover:bg-white/5 text-white cursor-pointer"
                >
                  Close
                </Button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
