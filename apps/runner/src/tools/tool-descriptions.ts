import { type RunnerToolDescriptions, runnerToolDescriptions } from '@haus/agent-prompt';
import type { RunnerSessionPolicy } from '@haus/api';

export function toolDescriptionsFor(_policy: RunnerSessionPolicy | undefined) {
    const descriptions: RunnerToolDescriptions = runnerToolDescriptions;
    return descriptions;
}
