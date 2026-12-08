import type { ChainOfThoughtStepStatus, ReasoningStatus } from '@heroui-pro/react';
import { BrainIcon, Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import { traceMark } from '../../turn-trace/turn-trace-icons.ts';
import type { RunStep, RunStepsPhase } from './run-steps-model.ts';

export function stepIcon(step: RunStep) {
    const icon: IconSvgElement =
        step.kind === 'reasoning'
            ? BrainIcon
            : step.kind === 'tool'
              ? traceMark(step.tool.kind, 'completed', step.tool.image?.media ?? null).icon
              : step.toolKind === 'haus'
                ? Task01Icon
                : traceMark(step.toolKind, 'completed').icon;
    return icon;
}

export function stepChainStatus(step: RunStep, phase: RunStepsPhase) {
    const status: ChainOfThoughtStepStatus =
        step.status === 'failed'
            ? 'error'
            : step.status === 'running' ||
                (step.status === 'interrupted' && phase !== 'running' && phase !== 'completed')
              ? 'active'
              : 'complete';
    return status;
}

export function reasoningStatus(phase: RunStepsPhase) {
    const status: ReasoningStatus = reasoningStatuses[phase];
    return status;
}

const reasoningStatuses: Readonly<Record<RunStepsPhase, ReasoningStatus>> = {
    completed: 'complete',
    failed: 'error',
    interrupted: 'stopped',
    running: 'streaming',
};
