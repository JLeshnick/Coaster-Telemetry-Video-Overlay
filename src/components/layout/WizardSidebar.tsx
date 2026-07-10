import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { Upload, Clock, LayoutTemplate, Film, ChevronRight, Check } from 'lucide-react';
import type { WorkflowStep } from '@/lib/types';
import { WORKFLOW_STEPS } from '@/lib/workflow';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';

const STEP_ICONS: Record<Exclude<WorkflowStep, 'start'>, React.ElementType> = {
  upload: Upload,
  sync: Clock,
  design: LayoutTemplate,
  export: Film,
};

export function WizardSidebar() {
  const { step, setStep, exportCompleted } = useUIStore();
  const isReady = useTelemetryStore((s) => s.isReady);
  const isVideoLoaded = useProjectStore((s) => s.videoFile !== null);
  const syncPoint = usePlaybackStore((s) => s.syncPoint);
  const syncConfirmed = usePlaybackStore((s) => s.syncConfirmed);
  const hasVisibleWidgets = useHUDStore((s) => s.widgets.some((w) => w.visible));

  const isUploadDone = isReady && isVideoLoaded;
  // A confirmed alignment counts as done even when the offset is a legitimate 0.0s.
  // Fall back to syncPoint for older projects saved before syncConfirmed existed.
  const isSyncDone = isReady && (syncConfirmed || syncPoint !== null);
  const isDesignDone = isReady && hasVisibleWidgets;
  const isExportDone = isReady && exportCompleted;

  return (
    <div className="w-64 shrink-0 bg-black/40 border-r border-white/10 flex flex-col backdrop-blur-sm z-20">
      <div className="px-4 py-6 pb-2">
        <h2 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-4">Workflow</h2>
        <TooltipProvider>
          <div className="space-y-2">
            {WORKFLOW_STEPS.map((s, idx) => {
              const active = step === s.id;
              const Icon = STEP_ICONS[s.id];

              // Steps after upload require data to be loaded (isReady)
              const disabled = idx > 0 && !isReady;
              const past = WORKFLOW_STEPS.findIndex(x => x.id === step) > idx;

              const isDone =
                s.id === 'upload' ? isUploadDone
                : s.id === 'sync' ? isSyncDone
                : s.id === 'design' ? isDesignDone
                : isExportDone;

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
                    <Icon className="w-4 h-4" />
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
