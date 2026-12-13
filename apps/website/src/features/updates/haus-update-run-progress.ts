import type { HausUpdateStep, HausUpdateView } from './haus-update-model.ts';
import { isActiveUpdateStep } from './haus-update-model.ts';
import type { HausUpdateSequence } from './haus-update-reconciler.ts';

export interface HausUpdateRunProgress {
    activeStep: HausUpdateStep | null;
    fraction: number;
    position: number | null;
    steps: readonly HausUpdateStep[];
}

export function hausUpdateRunProgress(view: HausUpdateView, sequence: HausUpdateSequence | null) {
    if (sequence && sequence.stepIds.length > 0) {
        const steps = sequence.stepIds.flatMap((id) => {
            const step = view.steps.find((candidate) => candidate.id === id);
            return step ? [step] : [];
        });
        const activeIndex =
            sequence.activeStepId === null
                ? sequence.stepIds.length
                : sequence.stepIds.indexOf(sequence.activeStepId);
        const activeStep = view.steps.find((step) => step.id === sequence.activeStepId) ?? null;
        const filled = activeIndex + (activeStep ? stepFraction(activeStep) : 0);
        return {
            activeStep,
            fraction: clamp(filled / sequence.stepIds.length),
            position: activeStep ? activeIndex + 1 : null,
            steps,
        } satisfies HausUpdateRunProgress;
    }
    const steps = view.steps.filter(isActiveUpdateStep);
    const filled = steps.reduce((total, step) => total + stepFraction(step), 0);
    return {
        activeStep: steps[0] ?? null,
        fraction: steps.length > 0 ? clamp(filled / steps.length) : 0,
        position: null,
        steps,
    } satisfies HausUpdateRunProgress;
}

export function stepFraction(step: HausUpdateStep) {
    if (step.kind === 'desktop-app') {
        switch (step.phase) {
            case 'downloading':
                return clamp(step.progress ?? 0);
            case 'restart-required':
            case 'restarting':
            case 'current':
                return 1;
            default:
                return 0;
        }
    }
    switch (step.phase) {
        case 'checking':
        case 'requested':
            return 0.02;
        case 'downloading':
            return 0.05 + 0.55 * clamp(step.progress ?? 0);
        case 'verifying':
            return 0.65;
        case 'installing':
            return 0.75;
        case 'waiting-for-agents':
            return 0.8;
        case 'restarting':
            return 0.9;
        case 'complete':
        case 'current':
            return 1;
        default:
            return 0;
    }
}

export interface HausUpdatePeak {
    key: string;
    value: number;
}

export function holdPeak(peak: HausUpdatePeak | null, key: string, value: number) {
    return (
        peak?.key === key ? { key, value: Math.max(peak.value, value) } : { key, value }
    ) satisfies HausUpdatePeak;
}

function clamp(value: number) {
    return Math.min(1, Math.max(0, value));
}
