import type { AgentTurnSummary } from '@haus/api';

type FailureKind = NonNullable<AgentTurnSummary['failureKind']>;

export function shouldRetryFailure(kind: FailureKind | undefined) {
    return !(kind && ['authentication', 'configuration', 'input'].includes(kind));
}
