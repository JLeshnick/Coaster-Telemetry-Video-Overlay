import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore } from '@/stores/useUIStore';
import { prevStep, nextStep } from '@/lib/workflow';

/**
 * Shared Back / Next(-or-Export) navigation for the wizard panel headers.
 * Replaces the ad-hoc one-off ghost links that previously lived in AppShell
 * (sync had only a "Next", design had only "Export", export had nothing).
 */
export function StepNav() {
  const step = useUIStore((s) => s.step);
  const setStep = useUIStore((s) => s.setStep);

  const back = prevStep(step);
  const next = nextStep(step);
  // Don't offer a "Next" out of upload here — the Upload panel's own
  // "Load & Process" button is what advances past it once data is ready.
  const showNext = next !== null && step !== 'upload';
  const nextLabel = next === 'export' ? 'Export' : 'Next';

  return (
    <div className="flex items-center gap-1">
      {back && (
        <Button
          size="sm"
          variant="ghost"
          className="gap-1 text-xs text-white/60 hover:text-white"
          onClick={() => setStep(back)}
        >
          <ChevronLeft className="w-3 h-3" /> Back
        </Button>
      )}
      {showNext && next && (
        <Button
          size="sm"
          variant="ghost"
          className="gap-1 text-xs hover:opacity-80"
          style={{ color: 'var(--t-primary)' }}
          onClick={() => setStep(next)}
        >
          {nextLabel} <ChevronRight className="w-3 h-3" />
        </Button>
      )}
    </div>
  );
}
