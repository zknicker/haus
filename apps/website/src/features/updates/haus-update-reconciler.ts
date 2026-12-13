import {
    type ComputerUpdateStep,
    type DesktopUpdateStep,
    type HausUpdateStep,
    type HausUpdateView,
    isCompleteUpdateStep,
} from './haus-update-model.ts';

export interface HausUpdateFailure {
    detail: string;
    stepId: string;
}

export type HausUpdateRunResult =
    | { appReady: boolean; kind: 'complete' }
    | { appReady: boolean; failures: readonly HausUpdateFailure[]; kind: 'failed' };

export interface HausUpdateSequence {
    activeStepId: string | null;
    stepIds: readonly string[];
}

export interface HausUpdateOperations {
    downloadDesktop: (targetVersion: string) => Promise<void>;
    onSequence?: (sequence: HausUpdateSequence) => void;
    readView: () => HausUpdateView | Promise<HausUpdateView>;
    updateComputer: (input: { computerId: string; targetVersion: string }) => Promise<void>;
    waitForChange: (step: HausUpdateStep) => Promise<void>;
}

export function createHausUpdateController(operations: HausUpdateOperations) {
    let activeRun: Promise<HausUpdateRunResult> | null = null;

    return {
        run() {
            if (activeRun) {
                return activeRun;
            }
            const run = runHausUpdateSequence(operations).finally(() => {
                activeRun = null;
            });
            activeRun = run;
            return run;
        },
    };
}

export async function runHausUpdateSequence(operations: HausUpdateOperations) {
    const plan = planHausUpdateSequence((await operations.readView()).steps);
    const stepIds = [...(plan.desktop ? [plan.desktop.id] : []), ...plan.computerIds];
    const report = (activeStepId: string | null) =>
        operations.onSequence?.({ activeStepId, stepIds });

    const failures: HausUpdateFailure[] = [];
    if (plan.desktop) {
        report(plan.desktop.id);
        const failure = await downloadDesktop(plan.desktop, operations);
        if (failure) {
            failures.push(failure);
        }
    }

    for (const computerId of plan.computerIds) {
        const step = findStep(await operations.readView(), computerId);
        if (step?.kind !== 'computer' || isCompleteUpdateStep(step) || !step.connected) {
            continue;
        }
        report(computerId);
        const failure = await updateComputer(step, operations);
        if (failure) {
            failures.push(failure);
        }
    }
    report(null);

    const finalView = await operations.readView();
    const finalFailures = finalView.steps
        .filter((step) => stepIds.includes(step.id) && step.phase === 'failed')
        .map(failureFromStep);
    const settledFailures = deduplicateFailures([...failures, ...finalFailures]).filter(
        (failure) => {
            const step = findStep(finalView, failure.stepId);
            return !(
                step &&
                (isCompleteUpdateStep(step) ||
                    step.phase === 'restart-required' ||
                    isDisconnectedComputer(step))
            );
        }
    );
    const appReady = finalView.steps.some(
        (step) => step.kind === 'desktop-app' && step.phase === 'restart-required'
    );
    const result: HausUpdateRunResult =
        settledFailures.length > 0
            ? { appReady, failures: settledFailures, kind: 'failed' }
            : { appReady, kind: 'complete' };
    return result;
}

export function planHausUpdateSequence(steps: readonly HausUpdateStep[]) {
    const computers = steps.filter(
        (step): step is ComputerUpdateStep =>
            step.kind === 'computer' && !isCompleteUpdateStep(step) && step.connected
    );
    const desktop = steps.find(
        (step): step is DesktopUpdateStep =>
            step.kind === 'desktop-app' &&
            ['available', 'downloading', 'failed'].includes(step.phase)
    );
    return { computerIds: computers.map((step) => step.id), desktop: desktop ?? null } satisfies {
        computerIds: string[];
        desktop: DesktopUpdateStep | null;
    };
}

async function downloadDesktop(initialStep: DesktopUpdateStep, operations: HausUpdateOperations) {
    try {
        if (initialStep.phase === 'available' || initialStep.phase === 'failed') {
            await operations.downloadDesktop(initialStep.targetVersion);
        }
        const step = await observeUntilSettled(initialStep, operations);
        return isCompleteUpdateStep(step) || step.phase === 'restart-required'
            ? null
            : failureFromStep(step);
    } catch (error) {
        return failureForStep(initialStep, error);
    }
}

async function updateComputer(initialStep: ComputerUpdateStep, operations: HausUpdateOperations) {
    try {
        if (['available', 'failed', 'idle'].includes(initialStep.phase)) {
            await operations.updateComputer({
                computerId: initialStep.id,
                targetVersion: initialStep.targetVersion,
            });
        }
        await observeUntilSettled(initialStep, operations);
        return null;
    } catch (error) {
        return failureForStep(initialStep, error);
    }
}

async function observeUntilSettled(initialStep: HausUpdateStep, operations: HausUpdateOperations) {
    let step = findStep(await operations.readView(), initialStep.id) ?? initialStep;
    while (!isSettled(step)) {
        await operations.waitForChange(step);
        const next = findStep(await operations.readView(), step.id);
        if (!next) {
            return step;
        }
        step = next;
    }
    return step;
}

function isSettled(step: HausUpdateStep) {
    return (
        isCompleteUpdateStep(step) ||
        isDisconnectedComputer(step) ||
        step.phase === 'failed' ||
        step.phase === 'restart-required'
    );
}

function isDisconnectedComputer(step: HausUpdateStep) {
    return step.kind === 'computer' && !step.connected;
}

function findStep(view: HausUpdateView, stepId: string) {
    return view.steps.find((step) => step.id === stepId);
}

function deduplicateFailures(failures: readonly HausUpdateFailure[]) {
    return [...new Map(failures.map((failure) => [failure.stepId, failure])).values()];
}

function failureFromStep(step: HausUpdateStep) {
    return {
        detail: step.detail ?? `${step.label} could not update.`,
        stepId: step.id,
    } satisfies HausUpdateFailure;
}

function failureForStep(step: HausUpdateStep, error: unknown) {
    return {
        detail: error instanceof Error ? error.message : `${step.label} could not update.`,
        stepId: step.id,
    } satisfies HausUpdateFailure;
}
