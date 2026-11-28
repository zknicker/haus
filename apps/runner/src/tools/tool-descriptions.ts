import {
    type RunnerToolDescriptions,
    runnerToolDescriptions,
    taskRunnerToolDescriptions,
} from '@haus/agent-prompt';
import type { RunnerSessionPolicy } from '@haus/api';

export function toolDescriptionsFor(policy: RunnerSessionPolicy | undefined) {
    const descriptions: RunnerToolDescriptions =
        policy?.kind === 'task' ? taskRunnerToolDescriptions : runnerToolDescriptions;
    return descriptions;
}
