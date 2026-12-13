import {
    type AgentReasoningEffort,
    type ComputerInventory,
    modelReasoningEfforts,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';

interface AssignedComputer {
    health: 'degraded' | 'healthy' | 'offline' | 'update-required';
    inventory: ComputerInventory | null;
}

export async function resolveAssignedComputer(
    db: Pick<HausDatabase, 'select'>,
    input: { computerId: string; serverId: string }
) {
    const [computer] = await db
        .select({
            health: computersTable.health,
            inventory: computersTable.reportedInventory,
        })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.id, input.computerId)
            )
        )
        .limit(1);

    if (!computer) {
        throw new AgentConfigDeniedError('That Computer is not attached to this Server.');
    }

    return {
        health: computer.health,
        inventory: computer.inventory ?? null,
    } satisfies AssignedComputer;
}

export function assertRuntimeModelReported(
    inventory: ComputerInventory | null,
    runtimeId: string,
    modelId: string,
    reasoningEffort?: AgentReasoningEffort
) {
    if (!inventory) {
        throw new AgentConfigDeniedError(
            'This Computer has not reported its runtimes yet. Wait for it to connect.'
        );
    }

    const runtime = inventory.runtimes.find((candidate) => candidate.id === runtimeId);

    if (!runtime) {
        throw new AgentConfigDeniedError(
            `This Computer does not report the runtime "${runtimeId}".`
        );
    }

    const model = runtime.models.find((candidate) => candidate.id === modelId);
    if (!model) {
        throw new AgentConfigDeniedError(
            `The runtime "${runtimeId}" does not report the model "${modelId}" on this Computer.`
        );
    }
    if (reasoningEffort && !modelReasoningEfforts(model).includes(reasoningEffort)) {
        throw new AgentConfigDeniedError(
            `The model "${modelId}" on "${runtimeId}" does not support reasoning effort "${reasoningEffort}".`
        );
    }
}
