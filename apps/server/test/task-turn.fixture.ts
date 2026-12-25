import type { AgentTurnSummary } from '@haus/api';
import { eq } from 'drizzle-orm';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import type { HausDatabase } from '../src/postgres/connection.ts';
import { agentDeliveryTable } from '../src/postgres/schema.ts';
import { RecordingRunner } from './recording-runner.ts';

export function taskTurns(
    db: HausDatabase,
    task: { agentId: string; computerId: string; serverId: string }
) {
    const { agentId, computerId, serverId } = task;
    const runner = new RecordingRunner();
    runner.attach(agentId);
    const transport = { isOnline: () => true, send: () => true };
    const delivery = new AgentDelivery(db, transport, undefined, runner);

    async function start() {
        const before = runner.starts().length;
        await db
            .update(agentDeliveryTable)
            .set({ retryAfter: new Date(Date.now() - 1) })
            .where(eq(agentDeliveryTable.agentId, agentId));
        await delivery.dispatchAgent(agentId, serverId);
        const started = runner.starts().at(before);
        if (!started) {
            throw new Error('The Task had no turn to start.');
        }
        await delivery.onAck({ agentId, runId: started.runId });
        return started.runId;
    }

    async function fail(
        runId: string,
        turn: Partial<Pick<AgentTurnSummary, 'failureKind' | 'outputProduced'>> = {}
    ) {
        await end(runId, {
            failureCode: 'compaction-failed',
            failureFingerprint: '0123456789abcdef',
            failureKind: turn.failureKind ?? 'unknown',
            outputProduced: turn.outputProduced ?? false,
            status: 'failed',
            summary: 'failed',
        });
    }

    async function end(runId: string, turn: Partial<AgentTurnSummary> = {}) {
        const at = new Date().toISOString();
        await delivery.onTurnSettled(computerId, {
            activity: { operations: [] },
            agentId,
            endedAt: at,
            messageCount: 0,
            modelId: 'gpt-5.6-sol',
            outputProduced: true,
            runId,
            runtimeId: 'codex',
            startedAt: at,
            status: 'completed',
            summary: 'Done.',
            tokenUsage: null,
            type: 'turn',
            visibleMessages: [],
            ...turn,
        } satisfies AgentTurnSummary);
    }

    return { delivery, end, fail, runner, start };
}
