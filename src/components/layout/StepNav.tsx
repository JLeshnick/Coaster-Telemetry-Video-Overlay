import { useUIStore } from '@/stores/useUIStore';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { Import, Clock, Edit3, Download } from 'lucide-react';
import type { WorkflowStep } from '@/lib/types';

const STEPS: { id: WorkflowStep; label: string; icon: React.ReactNode; reqData?: boolean }[] = [
  { id: 'upload', label: 'Upload', icon: <Import className="w-3.5 h-3.5" /> },
  { id: 'sync', label: 'Sync', icon: <Clock className="w-3.5 h-3.5" />, reqData: true },
  { id: 'design', label: 'Design', icon: <Edit3 className="w-3.5 h-3.5" />, reqData: true },
  { id: 'export', label: 'Export', icon: <Download className="w-3.5 h-3.5" />, reqData: true },
];

export function StepNav() {
  const step = useUIStore((s) => s.step);
  const setStep = useUIStore((s) => s.setStep);
  const isReady = useTelemetryStore((s) => s.isReady);

  return (
    <div
      className="flex items-center rounded-lg p-0.5 border"
      style={{
        backgroundColor: 'var(--t-bg-alt)',
        borderColor: 'var(--t-border)',
      }}
    >
      {STEPS.map((s) => {
        const disabled = s.reqData && !isReady;
        const active = step === s.id;
        return (
          <button
            key={s.id}
            disabled={disabled}
            onClick={() => !disabled && setStep(s.id)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold tracking-wide transition-all border cursor-pointer ${
              active 
                ? 'bg-[var(--t-card)] text-[var(--t-text)] border-[var(--t-border)] shadow-xs font-bold' 
                : disabled
                ? 'text-[var(--t-text-muted)] opacity-30 cursor-not-allowed border-transparent'
                : 'text-[var(--t-text-muted)] border-transparent hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
            }`}
          >
            <span style={{ color: active ? 'var(--t-primary)' : undefined }}>
              {s.icon}
            </span>
            <span>{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
