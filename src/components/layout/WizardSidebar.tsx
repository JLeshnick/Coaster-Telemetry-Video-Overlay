import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { Upload, Clock, LayoutTemplate, Film, ChevronRight, Check } from 'lucide-react';
import type { WorkflowStep } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';

interface Step {
  id: WorkflowStep;
  label: string;
  icon: React.ElementType;
  description: string;
}

const STEPS: Step[] = [
  { id: 'upload', label: 'Media', icon: Upload, description: 'Import video and telemetry' },
  { id: 'sync', label: 'Sync', icon: Clock, description: 'Align data timeline to video' },
  { id: 'design', label: 'Design', icon: LayoutTemplate, description: 'Customize HUD overlays' },
  { id: 'export', label: 'Export', icon: Film, description: 'Render final video' },
];

export function WizardSidebar() {
  const { step, setStep } = useUIStore();
  const isReady = useTelemetryStore((s) => s.isReady);
  const isVideoLoaded = useProjectStore((s) => s.videoFile !== null);
  const syncOffset = usePlaybackStore((s) => s.syncOffset);
  const syncPoint = usePlaybackStore((s) => s.syncPoint);

  const isUploadDone = isReady && isVideoLoaded;
  const isSyncDone = isReady && (syncOffset !== 0 || syncPoint !== null);

  return (
    <div className="w-64 shrink-0 bg-black/40 border-r border-white/10 flex flex-col backdrop-blur-sm z-20">
      <div className="px-4 py-6 pb-2">
        <h2 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-4">Workflow</h2>
        <TooltipProvider>
          <div className="space-y-2">
            {STEPS.map((s, idx) => {
              if (s.id === 'start') return null;
              const active = step === s.id;
              
              // Steps after upload require data to be loaded (isReady)
              const disabled = idx > 0 && !isReady;
              const past = STEPS.findIndex(x => x.id === step) > idx;

              const isDone = s.id === 'upload' ? isUploadDone : s.id === 'sync' ? isSyncDone : false;

              const buttonEl = (
                <button
                  disabled={disabled}
                  onClick={() => setStep(s.id)}
                  className={cn(
                    "w-full flex items-start text-left gap-3 p-3 rounded-xl transition-all relative overflow-hidden",
                    active 
                      ? "bg-[var(--t-btn-bg)] border border-[var(--t-primary)]/50 shadow-[0_0_15px_var(--t-glow)]" 
                      : "bg-white/5 border border-transparent hover:bg-white/10",
                    disabled && "opacity-40 cursor-not-allowed hover:bg-white/5",
                    !disabled && "cursor-pointer"
                  )}
                >
                  {active && (
                     <div className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--t-primary)] shadow-[0_0_10px_var(--t-glow)]" />
                  )}
                  
                  <div className={cn(
                    "mt-0.5 shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                    active ? "bg-[var(--t-btn-hover)] text-[var(--t-primary)]" : (past ? "bg-white/10 text-white/80" : "bg-black/30 text-white/40")
                  )}>
                    <s.icon className="w-4 h-4" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className={cn(
                      "text-sm font-semibold truncate transition-colors flex items-center gap-1.5",
                      active ? "text-white" : "text-white/50"
                    )}>
                      {s.label}
                      {isDone && (
                        <Check className="w-3.5 h-3.5 text-green-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-xs text-white/40 leading-snug mt-0.5">
                      {s.description}
                    </div>
                  </div>

                  {past && !active && (
                    <ChevronRight className="w-4 h-4 mt-2 opacity-30 text-white" />
                  )}
                </button>
              );

              if (disabled) {
                return (
                  <Tooltip key={s.id}>
                    <TooltipTrigger asChild>
                      <div className="w-full">{buttonEl}</div>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="bg-black/90 text-white border border-white/10 text-[11px] p-2.5 rounded-lg shadow-lg">
                      Import video & telemetry data first to unlock
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return <div key={s.id}>{buttonEl}</div>;
            })}
          </div>
        </TooltipProvider>
      </div>
    </div>
  );
}
