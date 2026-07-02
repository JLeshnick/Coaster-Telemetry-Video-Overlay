import fs from 'fs';

const panelContent = `
import React, { useState } from 'react';
import { Download, AlertCircle, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useVideoExport, ExportFormat } from '@/hooks/useVideoExport';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function ExportPanel({ videoRef }: Props) {
  const [fps, setFps] = useState('30');
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState('18'); // CRF 18 or 12 Mbps
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const { status, progress, downloadUrl, startExport, cancelExport } = useVideoExport({ videoRef, syncOffset });

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h3 className="text-sm font-medium text-white/80">Export Settings</h3>
        
        <div className="grid grid-cols-2 gap-4">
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

          <div className="space-y-2">
            <Label className="text-xs text-white/60">Format</Label>
            <Select value={format} onValueChange={(v: ExportFormat) => setFormat(v)} disabled={status === 'exporting'}>
              <SelectTrigger className="w-full h-8 bg-black/40 border-white/10 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
                <SelectItem value="mp4">MP4 (H.264)</SelectItem>
                <SelectItem value="webm">WebM (Fast)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2 col-span-2">
            <Label className="text-xs text-white/60">Quality</Label>
            <Select value={quality} onValueChange={setQuality} disabled={status === 'exporting'}>
              <SelectTrigger className="w-full h-8 bg-black/40 border-white/10 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
                {format === 'mp4' ? (
                  <>
                    <SelectItem value="18">High Quality (CRF 18)</SelectItem>
                    <SelectItem value="23">Standard (CRF 23)</SelectItem>
                    <SelectItem value="28">Low Size (CRF 28)</SelectItem>
                  </>
                ) : (
                  <>
                    <SelectItem value="24">24 Mbps (High)</SelectItem>
                    <SelectItem value="12">12 Mbps (Standard)</SelectItem>
                    <SelectItem value="6">6 Mbps (Low)</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="bg-black/20 border border-white/5 rounded-lg p-3">
        <h4 className="text-xs font-medium text-white/80 mb-2">Export Info</h4>
        <ul className="text-[11px] text-white/50 space-y-1.5 list-disc pl-4">
          {format === 'mp4' ? (
            <>
              <li>Exports as MP4 (H.264) via ffmpeg</li>
              <li>Includes original audio track</li>
              <li>Frame-accurate offline rendering</li>
            </>
          ) : (
            <>
              <li>Exports as WebM format (VP9 codec)</li>
              <li>Real-time screen capture (fastest)</li>
              <li>No audio track included</li>
            </>
          )}
          <li>Resolution matches your video</li>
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
      ) : status === 'exporting' ? (
        <div className="space-y-3">
          <div className="flex justify-between text-xs text-white/80 mb-1">
            <span>Rendering Video...</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/10">
            <div 
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: \`\${progress}%\` }}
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
              download={\`coaster-overlay.\${format}\`}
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
            onClick={() => startExport(Number(fps), format, Number(quality))}
            className="w-full border-white/20 text-white/60"
          >
            Export Again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
`;

fs.writeFileSync('src/components/config/ExportPanel.tsx', panelContent);
console.log('Done rewriting ExportPanel.tsx');
