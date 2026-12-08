import { and, desc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentDeliveryTable, agentsTable, agentTurnsTable } from '../postgres/schema.ts';
import { agentUpdatedTopic } from '../realtime/topics.ts';
import { isBackedOff } from './retry-policy.ts';
import { readDeliveryState, setAgentChainTurns } from './store.ts';
import {
    nextWakeState,
    releasedWakeState,
    type TurnFailure,
    type WakeState,
} from './wake-pause.ts';

const rateLimitStreakWindow = 8;

export const wakePauseColumns = {
    consecutiveFailures: agentDeliveryTable.consecutiveFailures,
    lastFailureAt: agentDeliveryTable.lastFailureAt,
    lastFailureCode: agentDeliveryTable.lastFailureCode,
    lastFailureKind: agentDeliveryTable.lastFailureKind,
    pausedAt: agentDeliveryTable.pausedAt,
    retryAfter: agentDeliveryTable.retryAfter,
} as const;

export class WakePauseLifts {
    private readonly pending = new Map<string, string>();

    mark(input: { agentId: string; serverId: string }): void {
        this.pending.set(input.agentId, input.serverId);
    }

    announce(agentId: string): void {
        const serverId = this.pending.get(agentId);
        if (serverId) {
            this.pending.delete(agentId);
            agentUpdatedTopic.announce({ agentId, serverId });
        }
    }
}

export async function releaseHoldsForHuman(
    db: HausDatabase,
    input: { agentId: string; serverId: string },
    lifts: WakePauseLifts
): Promise<void> {
    const state = await readDeliveryState(db, input.agentId);
    if (state?.pausedAt) {
        await clearDeliveryFailures(db, input.agentId);
        lifts.mark(input);
    } else if (state && !isBackedOff(state)) {
        await clearDeliveryFailures(db, input.agentId);
    }
    await setAgentChainTurns(db, { agentId: input.agentId, turns: 0 });
}

export async function clearDeliveryFailures(db: HausDatabase, agentId: string): Promise<void> {
    await writeWakeState(db, agentId, releasedWakeState);
}

export async function clearStartRejectedHolds(db: HausDatabase, computerId: string): Promise<void> {
    const held = await db
        .select({ agentId: agentDeliveryTable.agentId })
        .from(agentDeliveryTable)
        .innerJoin(agentsTable, eq(agentsTable.id, agentDeliveryTable.agentId))
        .where(
            and(
                eq(agentsTable.computerId, computerId),
                eq(agentDeliveryTable.lastFailureCode, 'start-rejected')
            )
        );
    for (const { agentId } of held) {
        await clearDeliveryFailures(db, agentId);
    }
}

export async function recordTurnFailure(
    db: HausDatabase,
    scope: { agentId: string; serverId: string },
    state: WakeState,
    failure: Omit<TurnFailure, 'rateLimitStreak'>
): Promise<void> {
    const rateLimitStreak =
        failure.failureKind === 'rate-limit' ? await countTrailingRateLimitFailures(db, scope) : 0;
    const next = nextWakeState(state, { ...failure, rateLimitStreak }, new Date());
    await writeWakeState(db, scope.agentId, next);
}

async function writeWakeState(db: HausDatabase, agentId: string, state: WakeState) {
    await db
        .update(agentDeliveryTable)
        .set({
            consecutiveFailures: state.consecutiveFailures,
            failureFingerprint: state.failureFingerprint,
            lastFailureAt: state.lastFailureAt,
            lastFailureCode: state.lastFailureCode,
            lastFailureKind: state.lastFailureKind,
            pausedAt: state.pausedAt,
            pauseStep: state.pauseStep,
            retryAfter: state.retryAfter,
            sameFailureStreak: state.sameFailureStreak,
            updatedAt: new Date(),
        })
        .where(eq(agentDeliveryTable.agentId, agentId));
}

async function countTrailingRateLimitFailures(
    db: HausDatabase,
    input: { agentId: string; serverId: string }
): Promise<number> {
    const turns = await db
        .select({ failureKind: agentTurnsTable.failureKind, status: agentTurnsTable.status })
        .from(agentTurnsTable)
        .where(
            and(
                eq(agentTurnsTable.serverId, input.serverId),
                eq(agentTurnsTable.agentId, input.agentId)
            )
        )
        .orderBy(desc(agentTurnsTable.reportedAt), desc(agentTurnsTable.endedAt))
        .limit(rateLimitStreakWindow);
    const streakEnd = turns.findIndex(
        (turn) => turn.status !== 'failed' || turn.failureKind !== 'rate-limit'
    );
    return streakEnd === -1 ? turns.length : streakEnd;
}
