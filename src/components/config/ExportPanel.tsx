import { Download, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useVideoExport } from '@/hooks/useVideoExport';
import { useState } from 'react';
import type React from 'react';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function ExportPanel({ videoRef }: Props) {
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const [fps, setFps] = useState('30');
  const [includePlot, setIncludePlot] = useState(false);
  const [includeTrackMap, setIncludeTrackMap] = useState(false);

  const { status, progress, downloadUrl, startExport, cancelExport } = useVideoExport({
    videoRef,
    syncOffset,
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">
        Export a video with HUD overlays burned in. The video will be rendered frame-by-frame
        and encoded as WebM (VP9).
      </p>

      <div className="flex items-center gap-3">
        <Label className="text-xs text-white/50 shrink-0">Frame rate:</Label>
        <Select value={fps} onValueChange={setFps}>
          <SelectTrigger className="flex-1 h-8 text-sm border-white/20 bg-white/5 text-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="24">24 fps</SelectItem>
            <SelectItem value="30">30 fps</SelectItem>
            <SelectItem value="60">60 fps</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        <p className="text-xs text-white/40 uppercase tracking-wider">Burn-in Overlays</p>
        
        <div className="flex items-center justify-between">
          <label htmlFor="includePlot" className="text-sm text-white cursor-pointer select-none">
            Include Telemetry Plot View
          </label>
          <input
            id="includePlot"
            type="checkbox"
            checked={includePlot}
            onChange={(e) => setIncludePlot(e.target.checked)}
            className="w-4 h-4 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between">
          <label htmlFor="includeTrackMap" className="text-sm text-white cursor-pointer select-none">
            Include Track Map Overlay
          </label>
          <input
            id="includeTrackMap"
            type="checkbox"
            checked={includeTrackMap}
            onChange={(e) => setIncludeTrackMap(e.target.checked)}
            className="w-4 h-4 rounded border-white/20 bg-white/5 text-purple-500 focus:ring-0 cursor-pointer"
          />
        </div>
      </div>

      {status === 'idle' || status === 'error' ? (
        <>
          {status === 'error' && (
            <p className="text-sm text-red-400 bg-red-400/10 rounded p-2">Export failed. Try again.</p>
          )}
          <Button
            onClick={() => startExport(Number(fps), { includePlot, includeTrackMap })}
            className="w-full text-black font-semibold gap-2 mt-2"
            style={{ background: 'var(--t-secondary)' }}
          >
            <Video className="w-4 h-4" />
            Start Export
          </Button>
        </>
      ) : status === 'exporting' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-white/60">Rendering frames...</span>
            <span className="text-white font-mono">{progress}%</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-500 rounded-full transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={cancelExport}
            className="w-full border-white/20 text-white/60 gap-2"
          >
            <X className="w-3 h-3" />
            Cancel
          </Button>
          <p className="text-xs text-white/30 text-center">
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
            onClick={() => startExport(Number(fps), { includePlot, includeTrackMap })}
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
