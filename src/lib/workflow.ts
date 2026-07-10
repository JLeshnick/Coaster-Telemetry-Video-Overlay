import type { WorkflowStep } from './types';

/**
 * Single source of truth for the wizard's ordered, navigable steps.
 * The 'start' landing screen is intentionally excluded — it is not part of
 * the linear wizard and has no sidebar/step-nav entry.
 *
 * Icons are attached in the presentation layer (WizardSidebar) so this module
 * stays free of JSX / React dependencies.
 */
export interface WorkflowStepDef {
  id: Exclude<WorkflowStep, 'start'>;
  /** Short label shown in the sidebar / step-nav. */
  label: string;
  /** One-line description shown in the sidebar. */
  description: string;
}

export const WORKFLOW_STEPS: WorkflowStepDef[] = [
  { id: 'upload', label: 'Upload', description: 'Import video and telemetry' },
  { id: 'sync', label: 'Sync', description: 'Align data timeline to video' },
  { id: 'design', label: 'Design', description: 'Customize HUD overlays' },
  { id: 'export', label: 'Export', description: 'Render final video' },
];

/** Ordered list of step ids for index math. */
export const WORKFLOW_STEP_IDS = WORKFLOW_STEPS.map((s) => s.id);

export function stepIndex(step: WorkflowStep): number {
  return WORKFLOW_STEP_IDS.indexOf(step as Exclude<WorkflowStep, 'start'>);
}

/** The step before `step`, or null if it is the first (or 'start'). */
export function prevStep(step: WorkflowStep): Exclude<WorkflowStep, 'start'> | null {
  const i = stepIndex(step);
  return i > 0 ? WORKFLOW_STEP_IDS[i - 1] : null;
}

/** The step after `step`, or null if it is the last (or 'start'). */
export function nextStep(step: WorkflowStep): Exclude<WorkflowStep, 'start'> | null {
  const i = stepIndex(step);
  return i >= 0 && i < WORKFLOW_STEP_IDS.length - 1 ? WORKFLOW_STEP_IDS[i + 1] : null;
}
