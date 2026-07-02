import React, { useState } from 'react';
import { Download, AlertCircle, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useVideoExport } from '@/hooks/useVideoExport';
import { useHUDStore } from '@/stores/useHUDStore';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function ExportPanel({ videoRef }: Props) {
  const [fps, setFps] = useState('30');
  const { status, progress, downloadUrl, startExport, cancelExport } = useVideoExport({ videoRef, syncOffset: 0 });
  
  const showPlotOverlay = useHUDStore((s) => s.showPlotOverlay);
  const showTrackOverlay = useHUDStore((s) => s.showTrackOverlay);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h3 className="text-sm font-medium text-white/80">Export Settings</h3>
        
        <div className="space-y-2">
          <Label className="text-xs text-white/60">Target Framerate</Label>
          <Select value={fps} onValueChange={setFps} disabled={status === 'exporting'}>
            <SelectTrigger className="w-full h-8 bg-black/40 border-white/10 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
              <SelectItem value="30">30 FPS</SelectItem>
              <SelectItem value="60">60 FPS</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-black/20 border border-white/5 rounded-lg p-3">
        <h4 className="text-xs font-medium text-white/80 mb-2">Export Info</h4>
        <ul className="text-[11px] text-white/50 space-y-1.5 list-disc pl-4">
          <li>Exports as WebM format (VP9 codec)</li>
          <li>Resolution matches your video</li>
          <li>Telemetry data is perfectly synced</li>
          <li>Hardware acceleration used if available</li>
        </ul>
      </div>

      {status === 'idle' || status === 'error' ? (
        <div className="space-y-3">
          {status === 'error' && (
            <div className="flex items-start gap-2 text-red-400 text-xs bg-red-400/10 p-2 rounded">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>Export failed. Try closing other tabs or exporting a shorter segment.</p>
            </div>
          )}
          <Button 
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-lg shadow-blue-500/20"
            onClick={() => startExport(Number(fps), { includePlot: showPlotOverlay, includeTrackMap: showTrackOverlay })}
          >
            <Video className="w-4 h-4 mr-2" />
            Start Export
          </Button>
          <p className="text-[10px] text-white/40 text-center px-4">
            This will render the video directly to your disk.
          </p>
        </div>
      ) : status === 'exporting' ? (
        <div className="space-y-3">
          <div className="flex justify-between text-xs text-white/80 mb-1">
            <span>Rendering Video...</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/10">
            <div 
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <Button 
            variant="destructive" 
            size="sm"
            onClick={cancelExport}
            className="w-full mt-2"
          >
            <X className="w-3 h-3 mr-2" />
            Cancel Export
          </Button>
          <p className="text-[10px] text-yellow-500/80 text-center px-4 mt-2">
            Do not close or switch tabs during export.
            This may take several minutes for longer rides.
          </p>
        </div>
      ) : status === 'done' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-green-400 text-sm">
            <Download className="w-4 h-4" />
            Export complete!
          </div>
          {downloadUrl ? (
            <a
              href={downloadUrl}
              download="coaster-overlay.webm"
              className="block w-full"
            >
              <Button className="w-full bg-green-600 hover:bg-green-500 text-white font-semibold gap-2">
                <Download className="w-4 h-4" />
                Download Video
              </Button>
            </a>
          ) : (
            <p className="text-xs text-white/60 bg-green-400/10 p-2 rounded">
              Video was successfully saved directly to your disk!
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => startExport(Number(fps), { includePlot: showPlotOverlay, includeTrackMap: showTrackOverlay })}
            className="w-full border-white/20 text-white/60"
          >
            Export Again
          </Button>
        </div>
      ) : null}

      <div className="border-t border-white/10 pt-4">
        <p className="text-xs text-white/30 leading-relaxed">
          <strong className="text-white/50">Alt: Screen Recording</strong><br />
          Use OBS Studio or your OS screen recorder to capture this window during playback
          for the highest quality output.
        </p>
      </div>
    </div>
  );
}
