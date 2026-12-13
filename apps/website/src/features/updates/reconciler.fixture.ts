import type {
    ComputerUpdateStep,
    DesktopUpdateStep,
    HausUpdateStep,
    HausUpdateView,
} from './haus-update-model.ts';
import type { HausUpdateOperations } from './haus-update-reconciler.ts';

export function operations(
    readView: () => HausUpdateView,
    overrides: Partial<HausUpdateOperations>
) {
    return {
        downloadDesktop: async () => undefined,
        readView,
        updateComputer: async () => undefined,
        waitForChange: async () => undefined,
        ...overrides,
    } satisfies HausUpdateOperations;
}

export function computer(
    id: string,
    phase: ComputerUpdateStep['phase'],
    detail: string | null = null,
    connected = true
) {
    return {
        connected,
        currentVersion: phase === 'current' ? '1.4.9' : '1.4.8',
        detail,
        failedPhase: phase === 'failed' ? 'verifying' : null,
        id,
        kind: 'computer',
        label: id,
        name: id,
        phase,
        progress: null,
        targetVersion: '1.4.9',
    } satisfies ComputerUpdateStep;
}

export function desktop(phase: DesktopUpdateStep['phase']) {
    return {
        currentVersion: phase === 'current' ? '1.8.40' : '1.8.39',
        detail: null,
        id: 'desktop-app',
        kind: 'desktop-app',
        label: 'Haus App',
        phase,
        progress: null,
        targetVersion: '1.8.40',
    } satisfies DesktopUpdateStep;
}

export function replaceStep(current: HausUpdateView, step: HausUpdateStep) {
    return view(current.steps.map((candidate) => (candidate.id === step.id ? step : candidate)));
}

export function view(steps: HausUpdateStep[]) {
    return {
        componentFacts: [],
        detail: '',
        headline: '',
        phase: steps.every((step) => step.phase === 'current') ? 'current' : 'available',
        primaryAction: null,
        steps,
        version: '1.9.0',
    } satisfies HausUpdateView;
}
