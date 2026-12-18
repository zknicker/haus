import type { AgentDelivery } from './delivery.ts';
import type { DispatchOptions } from './dispatch-plan.ts';

export interface DispatchFailure {
    agentId: string;
    failureKind: string;
}

export class DeliverySweepError extends Error {
    override readonly name = 'DeliverySweepError';

    constructor(readonly failures: DispatchFailure[]) {
        super(`${failures.length} Agent dispatches failed.`);
    }
}

export async function dispatchEach(
    delivery: Pick<AgentDelivery, 'dispatchAgent'>,
    candidates: { agentId: string; serverId: string }[],
    options?: DispatchOptions
) {
    const failures: DispatchFailure[] = [];
    for (const candidate of candidates) {
        try {
            await delivery.dispatchAgent(candidate.agentId, candidate.serverId, options);
        } catch (cause) {
            failures.push({
                agentId: candidate.agentId,
                failureKind: cause instanceof Error ? cause.name : typeof cause,
            });
        }
    }
    if (failures.length > 0) {
        throw new DeliverySweepError(failures);
    }
}
