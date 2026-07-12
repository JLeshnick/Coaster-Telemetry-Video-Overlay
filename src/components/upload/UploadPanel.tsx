import { useCallback, useRef, useState } from 'react';
import { Upload, Film, FolderOpen, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FileDetector } from './FileDetector';
import { useProjectStore } from '@/stores/useProjectStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useUIStore } from '@/stores/useUIStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { detectFiles, getMissingRequired } from '@/lib/file-detection';
import { runPipeline } from '@/lib/data-pipeline';
import { saveProject } from '@/lib/db';
import { generateId } from '@/lib/utils';

export function UploadPanel() {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const dataInputRef = useRef<HTMLInputElement>(null);

  const { videoFile, detectedFiles, isProcessing, processingProgress, error, videoMetadata, displayTimezone,
    setVideoFile, setDetectedFiles, setProcessing, setError } = useProjectStore();
  const setTelemetryData = useTelemetryStore((s) => s.setData);
  const setStep = useUIStore((s) => s.setStep);
  const setPlaybackDuration = usePlaybackStore((s) => s.setDuration);

  const handleVideoChange = useCallback(async () => {
    try {
      const electronAPI = (window as any).electronAPI;
      
      // In Electron, use native dialog to get actual file path
      if (electronAPI?.selectLocalVideo) {
        const filePath = await electronAPI.selectLocalVideo();
        if (!filePath) return;

        // Fetch file size asynchronously without blocking
        let size = 0;
        if (electronAPI.statFile) {
          const statResult = await electronAPI.statFile(filePath);
          if (statResult.success) {
            size = statResult.size;
          }
        }

        // In Electron, we DO NOT read the entire video file over IPC!
        // It causes major performance lag and out-of-memory crashes for large POV files.
        // Instead, create a dummy File object, assign the path & size properties, and stream it via file:// url.
        const file = new File([], filePath.split('/').pop() || 'video.mp4', { type: 'video/mp4' });
        try {
          Object.defineProperty(file, 'path', { value: filePath, writable: false });
          Object.defineProperty(file, 'size', { value: size, writable: false });
        } catch {
          (file as any).path = filePath;
          (file as any).size = size;
        }
        
        setVideoFile(file);
        const pStore = useProjectStore.getState();
        pStore.setVideoFilePath(filePath);
        setError(null);

        // Probe video metadata immediately
        if (electronAPI.probeVideo) {
          try {
            const probeResult = await electronAPI.probeVideo(filePath);
            if (probeResult.success) {
              pStore.setVideoMetadata(probeResult.metadata);
            }
          } catch (e) {
            console.error('Failed to probe video metadata', e);
          }
        }
      } else if ('showOpenFilePicker' in window) {
        const [handle] = await (window as any).showOpenFilePicker({
          types: [{ description: 'Video Files', accept: { 'video/*': ['.mp4', '.mov', '.webm'] } }],
          multiple: false
        });
        const file = await handle.getFile();
        setVideoFile(file);
        useProjectStore.getState().setVideoHandle(handle);
        setError(null);

        // Web fallback metadata parsing
        const videoUrl = URL.createObjectURL(file);
        const v = document.createElement('video');
        v.onloadedmetadata = () => {
          useProjectStore.getState().setVideoMetadata({
            width: v.videoWidth,
            height: v.videoHeight,
            fps: null,
            codec: null,
            audioCodec: null,
            duration: v.duration,
            fileSizeBytes: file.size,
            cameraMake: null,
            cameraModel: null,
            recordDate: null,
            location: null,
            software: null,
            allTags: []
          });
          URL.revokeObjectURL(videoUrl);
        };
        v.src = videoUrl;
      } else {
        videoInputRef.current?.click();
      }
    } catch {
      // User cancelled
    }
  }, [setVideoFile, setError]);

  const handleDataChange = useCallback(async () => {
    try {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        const dirPath = await electronAPI.selectDirectory('Select Telemetry CSV Folder');
        if (!dirPath) return;

        const res = await electronAPI.readDirectoryCSVFiles(dirPath);
        if (res.success && res.files) {
          const files = res.files.map((f: any) => {
            const file = new File([f.buffer], f.name, { type: 'text/csv' });
            try { Object.defineProperty(file, 'path', { value: f.path, writable: true, configurable: true }); }
            catch { (file as any).path = f.path; }
            return file;
          });
          const detected = detectFiles(files);
          setDetectedFiles(detected);
          useProjectStore.getState().setDataDirHandle(dirPath);
          setError(null);
        } else {
          setError(`Failed to read telemetry folder: ${res.error}`);
        }
      } else if ('showDirectoryPicker' in window) {
        const handle = await (window as any).showDirectoryPicker();
        const files = [];
        for await (const entry of handle.values()) {
          if (entry.kind === 'file' && entry.name.endsWith('.csv')) {
            files.push(await entry.getFile());
          }
        }
        const detected = detectFiles(files);
        setDetectedFiles(detected);
        useProjectStore.getState().setDataDirHandle(handle);
      } else {
        dataInputRef.current?.click();
      }
    } catch {
      // User cancelled
    }
  }, [setDetectedFiles, setError]);

  const handleFallbackVideoChange = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    const f = files[0];
    if (f.type.startsWith('video/') || f.name.match(/\.(mov|mp4|webm)$/i)) {
      setVideoFile(f);
      setError(null);

      const filePath = (f as any).path;
      if (filePath) {
        useProjectStore.getState().setVideoFilePath(filePath);
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.probeVideo) {
          electronAPI.probeVideo(filePath).then((probeResult: any) => {
            if (probeResult.success) {
              useProjectStore.getState().setVideoMetadata(probeResult.metadata);
            }
          }).catch((e: any) => {
            console.error('Failed to probe video metadata', e);
          });
        }
      } else {
        // Web fallback: extract dimensions/duration using video element
        const videoUrl = URL.createObjectURL(f);
        const v = document.createElement('video');
        v.onloadedmetadata = () => {
          useProjectStore.getState().setVideoMetadata({
            width: v.videoWidth,
            height: v.videoHeight,
            fps: null,
            codec: null,
            audioCodec: null,
            duration: v.duration,
            fileSizeBytes: f.size,
            cameraMake: null,
            cameraModel: null,
            recordDate: null,
            location: null,
            software: null,
            allTags: []
          });
          URL.revokeObjectURL(videoUrl);
        };
        v.src = videoUrl;
      }
    } else {
      setError('Please select a video file (.mp4, .mov, .webm)');
    }
  }, [setVideoFile, setError]);

  const handleFallbackDataChange = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    const detected = detectFiles(Array.from(files));
    setDetectedFiles(detected);
  }, [setDetectedFiles]);

  const [projectName, setProjectName] = useState(() => useProjectStore.getState().projectName || '');

  const handleProcess = useCallback(async () => {
    if (!videoFile || !detectedFiles.length || !projectName.trim()) return;
    const missing = getMissingRequired(detectedFiles);
    if (missing.length) {
      setError(`Missing required files: ${missing.join(', ')}`);
      return;
    }

    setProcessing(true, 0);
    setError(null);

    try {
      // Get video duration first - use pre-probed metadata duration if available to avoid H.265/HEVC rendering failures in Electron
      let videoDuration = useProjectStore.getState().videoMetadata?.duration;
      if (!videoDuration || isNaN(videoDuration)) {
        const videoUrl = URL.createObjectURL(videoFile);
        videoDuration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.onloadedmetadata = () => { resolve(v.duration); URL.revokeObjectURL(videoUrl); };
          v.onerror = () => { resolve(300); URL.revokeObjectURL(videoUrl); };
          v.src = videoUrl;
        });
      }

      // A freshly loaded video is unrelated to any prior project, so clear any
      // stale alignment (sync offset / trim) inherited from the persisted slice.
      const playback = usePlaybackStore.getState();
      playback.setSyncOffset(0);
      playback.setTrim(0, videoDuration);
      setPlaybackDuration(videoDuration);

      const data = await runPipeline(
        detectedFiles,
        videoDuration,
        (progress) => setProcessing(true, progress),
      );

      const updatedFiles = detectedFiles.map(f => ({ ...f, rowCount: data.sensorCoverage[f.sensor] || 0 }));
      setDetectedFiles(updatedFiles);
      setTelemetryData(data);
      
      // Prefetch ffmpeg.wasm binaries in background for export speedups
      import('@/hooks/useVideoExport').then(({ preloadFFmpeg }) => {
        preloadFFmpeg().catch((err) => console.warn('Failed to prefetch ffmpeg in background:', err));
      });
      
      const pStore = useProjectStore.getState();
      pStore.setProjectName(projectName.trim());
      
      // Auto-save initial project
      const hudState = localStorage.getItem('hud-storage') || '{}';
      const playbackState = localStorage.getItem('playback-storage') || '{}';
      
      // Only store serializable data - videoHandle may contain unserializable functions
      const videoHandleToSave = pStore.videoHandle;
      const dataDirHandleToSave = pStore.dataDirHandle;
      
      const detectedFilePaths = updatedFiles.map(d => ({
        sensor: d.sensor,
        path: (d.file as any).path || '',
        name: d.file.name,
        size: d.file.size,
        rowCount: d.rowCount
      }));

      const id = generateId();
      const saveTime = Date.now();

      const projectData = {
        id,
        name: projectName.trim(),
        updatedAt: saveTime,
        hudState,
        playbackState,
        videoFilePath: pStore.videoFilePath,
        detectedFilePaths,
        telemetryData: {
          timeline: data.timeline,
          chartData: data.chartData,
          trackPoints: data.trackPoints,
          duration: data.duration,
          sensorCoverage: data.sensorCoverage
        },
        videoMetadata: pStore.videoMetadata,
        displayTimezone: pStore.displayTimezone
      };

      const electronAPI = (window as any).electronAPI;
      if (electronAPI && electronAPI.saveProjectFile) {
        const result = await electronAPI.saveProjectFile(projectName.trim(), projectData, null, true);
        if (result.success && result.filePath) {
          pStore.setProjectFilePath(result.filePath);
          pStore.setProjectName(result.name);
        }
      } else {
        await saveProject({
          ...projectData,
          videoHandle: typeof videoHandleToSave === 'object' && videoHandleToSave !== null && typeof videoHandleToSave.getPath === 'function' 
            ? { isVideoHandle: true } 
            : videoHandleToSave,
          dataDirHandle: dataDirHandleToSave
        });
      }

      pStore.setProjectId(id);
      pStore.setLastSaved(saveTime);

      setProcessing(false, 100);
      setStep('sync');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed');
      setProcessing(false, 0);
    }
  }, [videoFile, detectedFiles, projectName, setProcessing, setError, setTelemetryData, setStep, setPlaybackDuration, setDetectedFiles]);

  const canProcess = videoFile && detectedFiles.length > 0 && !isProcessing && projectName.trim().length > 0;

  return (
    <div className="flex flex-col gap-6 p-6 max-w-xl mx-auto text-[var(--t-text)]">
      <div>
        <h2 className="text-xl font-semibold text-[var(--t-text)] mb-1">Load Your Ride</h2>
        <p className="text-sm text-[var(--t-text-muted)]">Upload your POV video and Coaster Logger data folder</p>
      </div>

      {/* Video upload */}
      <div
        className="glass-panel rounded-xl p-6 border-2 border-dashed border-[var(--t-border)] hover:border-[var(--t-primary)]/50 transition-colors cursor-pointer"
        onClick={handleVideoChange}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleFallbackVideoChange(e.dataTransfer.files); }}
      >
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm"
          className="hidden"
          onChange={(e) => handleFallbackVideoChange(e.target.files)}
        />
        <div className="flex flex-col items-center gap-3 text-center">
          <Film className="w-10 h-10" style={{ color: videoFile ? 'var(--t-primary)' : 'var(--t-text-muted)' }} />
          {videoFile ? (
            <div className="w-full space-y-4">
              <div>
                <p className="text-[var(--t-text)] font-semibold truncate max-w-sm mx-auto">{videoFile.name}</p>
                <p className="text-[var(--t-text-muted)] text-xs mt-0.5">{(videoFile.size / 1e6).toFixed(1)} MB · Click or drag to change</p>
              </div>

              {/* Merged Video Properties */}
              {videoMetadata && (
                <div className="border-t border-[var(--t-border)] pt-3 mt-1 grid grid-cols-2 gap-x-4 gap-y-1.5 text-left text-[11px] max-w-sm mx-auto">
                  {videoMetadata.width && videoMetadata.height && (
                    <div className="flex justify-between">
                      <span className="text-[var(--t-text-muted)]">Resolution</span>
                      <span className="text-[var(--t-text)] font-mono">{videoMetadata.width} × {videoMetadata.height}</span>
                    </div>
                  )}
                  {videoMetadata.fps && (
                    <div className="flex justify-between">
                      <span className="text-[var(--t-text-muted)]">Frame Rate</span>
                      <span className="text-[var(--t-text)] font-mono">{videoMetadata.fps} fps</span>
                    </div>
                  )}
                  {videoMetadata.duration && (
                    <div className="flex justify-between">
                      <span className="text-[var(--t-text-muted)]">Duration</span>
                      <span className="text-[var(--t-text)]">
                        {Math.floor(videoMetadata.duration / 60) > 0 
                          ? `${Math.floor(videoMetadata.duration / 60)}m ${Math.round(videoMetadata.duration % 60)}s` 
                          : `${videoMetadata.duration.toFixed(1)}s`}
                      </span>
                    </div>
                  )}
                  {videoMetadata.codec && (
                    <div className="flex justify-between">
                      <span className="text-[var(--t-text-muted)]">Codec</span>
                      <span className="text-[var(--t-text)] font-mono">{videoMetadata.codec}</span>
                    </div>
                  )}
                  {(videoMetadata.cameraModel || videoMetadata.cameraMake) && (
                    <div className="flex justify-between col-span-2 border-t border-[var(--t-border)] pt-1.5 mt-0.5">
                      <span className="text-[var(--t-text-muted)]">Camera</span>
                      <span className="text-[var(--t-text)] truncate max-w-[200px]" title={[videoMetadata.cameraMake, videoMetadata.cameraModel].filter(Boolean).join(' ')}>
                        {[videoMetadata.cameraMake, videoMetadata.cameraModel].filter(Boolean).join(' ')}
                      </span>
                    </div>
                  )}
                  {videoMetadata.recordDate && (
                    <div className="flex justify-between col-span-2 items-start">
                      <span className="text-[var(--t-text-muted)] mt-0.5">Recorded</span>
                      <span className="text-[var(--t-text)] text-right">
                        {(() => {
                          try {
                            const date = new Date(videoMetadata.recordDate);
                            if (isNaN(date.getTime())) return videoMetadata.recordDate;
                            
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
                              } catch {
                                // ignore
                              }
                              const tzSuffix = tz ? ` ${tz}` : '';
  
                              return (
                                <span className="flex flex-col">
                                  <span>{localStr}{tzSuffix}</span>
                                  <span className="text-[10px] text-[var(--t-text-muted)]">{utcStr} UTC</span>
                                </span>
                              );
                            } catch {
                              return videoMetadata.recordDate;
                            }
                          })()}
                        </span>
                      </div>
                    )}
                    {videoMetadata.lensModel && (
                      <div className="flex justify-between col-span-2">
                        <span className="text-[var(--t-text-muted)]">Lens</span>
                        <span className="text-[var(--t-text)] truncate max-w-[200px]" title={videoMetadata.lensModel}>{videoMetadata.lensModel}</span>
                      </div>
                    )}
                    {videoMetadata.location && (
                      <div className="flex justify-between col-span-2">
                        <span className="text-[var(--t-text-muted)]">Location</span>
                        <span className="text-[var(--t-text)] font-mono truncate max-w-[200px]" title={videoMetadata.location}>{videoMetadata.location}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <p className="text-[var(--t-text)] opacity-70">Drop video file here or click to browse</p>
                <p className="text-[var(--t-text-muted)] text-sm">MP4, MOV, WebM</p>
              </>
            )}
          </div>
        </div>
  
        {/* Data folder upload */}
        <div
          className="glass-panel rounded-xl p-6 border-2 border-dashed border-[var(--t-border)] hover:border-[var(--t-secondary)]/50 transition-colors cursor-pointer"
          onClick={handleDataChange}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); handleFallbackDataChange(e.dataTransfer.files); }}
        >
          <input
            ref={dataInputRef}
            type="file"
            accept=".csv"
            multiple
            // @ts-expect-error - webkitdirectory is non-standard
            webkitdirectory=""
            className="hidden"
            onChange={(e) => handleFallbackDataChange(e.target.files)}
          />
          <div className="flex flex-col items-center gap-3 text-center">
            <FolderOpen className="w-10 h-10" style={{ color: detectedFiles.length ? 'var(--t-secondary)' : 'var(--t-text-muted)' }} />
            {detectedFiles.length ? (
              <>
                <p className="text-[var(--t-text)] font-medium">{detectedFiles.length} sensor files detected</p>
                <p className="text-[var(--t-text-muted)] text-sm">Click to change folder</p>
              </>
            ) : (
              <>
                <p className="text-[var(--t-text)] opacity-70">Drop Coaster Logger data folder</p>
                <p className="text-[var(--t-text-muted)] text-sm">Select the exported folder with all CSV files</p>
              </>
            )}
          </div>
        </div>
  
        {/* File detection status */}
        {detectedFiles.length > 0 && <FileDetector detectedFiles={detectedFiles} />}
  
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-[var(--t-text-muted)] ml-1">Project Name <span className="text-red-400">*</span></label>
          <input 
            type="text" 
            placeholder="e.g. Maverick POV" 
            className="w-full bg-[var(--t-bg-alt)] border border-[var(--t-border)] rounded-xl px-4 py-3 text-[var(--t-text)] focus:outline-none focus:border-[var(--t-primary)] transition-colors"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </div>
  
        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 text-[var(--t-danger)] bg-[var(--t-danger)]/10 rounded-lg p-3 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
  
        {/* Processing progress */}
        {isProcessing && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-[var(--t-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Processing telemetry data...
            </div>
            <div className="h-1.5 bg-[var(--t-border)] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ background: 'var(--t-process-bar)', width: `${processingProgress}%` }}
              />
            </div>
          </div>
        )}
  
        <Button
          variant="primary"
          onClick={handleProcess}
          disabled={!canProcess}
          className="w-full py-3 rounded-xl disabled:opacity-40 transition-colors"
        >
          {isProcessing ? 'Processing...' : 'Load & Process'}
          {!isProcessing && <Upload className="w-4 h-4 ml-2" />}
        </Button>
      </div>
    );
}
