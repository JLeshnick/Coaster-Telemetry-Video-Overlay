import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { UploadCloud, Clock, Edit3, Download } from 'lucide-react';
import type { WorkflowStep } from '@/lib/types';

const STEPS: { id: WorkflowStep; label: string; icon: React.ReactNode; reqData?: boolean }[] = [
  { id: 'upload', label: 'Upload', icon: <UploadCloud className="w-3.5 h-3.5" /> },
  { id: 'sync', label: 'Sync', icon: <Clock className="w-3.5 h-3.5" />, reqData: true },
  { id: 'design', label: 'Design', icon: <Edit3 className="w-3.5 h-3.5" />, reqData: true },
  { id: 'export', label: 'Export', icon: <Download className="w-3.5 h-3.5" />, reqData: true },
];

export function StepNav() {
  const step = useUIStore((s) => s.step);
  const setStep = useUIStore((s) => s.setStep);
  const isReady = useTelemetryStore((s) => s.isReady);

  return (
    <div className="flex items-center bg-black/40 rounded-full p-1 border border-white/5">
      {STEPS.map((s) => {
        const disabled = s.reqData && !isReady;
        const active = step === s.id;
        return (
          <button
            key={s.id}
            disabled={disabled}
            onClick={() => !disabled && setStep(s.id)}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              active 
                ? 'bg-white/10 text-white shadow-sm' 
                : disabled
                ? 'text-white/20 cursor-not-allowed'
                : 'text-white/50 hover:text-white/80 hover:bg-white/5'
            }`}
          >
            {s.icon}
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
