import { and, desc, eq, gt, notInArray } from 'drizzle-orm';
import { greetingInboxSource } from '../agent-delivery/greeting.ts';
import { concreteInboxSources, isConcreteInboxSource } from '../agent-delivery/inbox-lanes.ts';
import { memoryTidySource } from '../memory-tidy/memory-tidy-queue.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, agentRunTriggersTable, agentTurnsTable } from '../postgres/schema.ts';

interface FailedTurn {
    agentId: string;
    runId: string;
    serverId: string;
}

type FailureReader = Pick<HausDatabase, 'select'>;

export async function isNewFailure(db: FailureReader, turn: FailedTurn) {
    const [trigger] = await db
        .select({ source: agentRunTriggersTable.source, workId: agentRunTriggersTable.workId })
        .from(agentRunTriggersTable)
        .where(
            and(
                eq(agentRunTriggersTable.serverId, turn.serverId),
                eq(agentRunTriggersTable.agentId, turn.agentId),
                eq(agentRunTriggersTable.runId, turn.runId)
            )
        )
        .limit(1);
    if (!trigger) {
        return true;
    }
    if (trigger.source === memoryTidySource) {
        return false;
    }
    const failures = await readFailures(db, turn, trigger.workId);
    if (!failures.some((failure) => failure.runId === turn.runId)) {
        return false;
    }
    const last = failures.find((failure) => failure.runId !== turn.runId);
    return (
        !last || (await hasNewWork(db, turn, { since: last.reportedAt, source: trigger.source }))
    );
}

async function readFailures(db: FailureReader, turn: FailedTurn, workId: string) {
    const failures = await db
        .select({
            failureKind: agentTurnsTable.failureKind,
            outputProduced: agentTurnsTable.outputProduced,
            reportedAt: agentTurnsTable.reportedAt,
            runId: agentTurnsTable.runId,
        })
        .from(agentTurnsTable)
        .innerJoin(
            agentRunTriggersTable,
            and(
                eq(agentRunTriggersTable.serverId, agentTurnsTable.serverId),
                eq(agentRunTriggersTable.agentId, agentTurnsTable.agentId),
                eq(agentRunTriggersTable.runId, agentTurnsTable.runId)
            )
        )
        .where(
            and(
                eq(agentTurnsTable.serverId, turn.serverId),
                eq(agentTurnsTable.agentId, turn.agentId),
                eq(agentRunTriggersTable.workId, workId),
                eq(agentTurnsTable.status, 'failed')
            )
        )
        .orderBy(desc(agentTurnsTable.reportedAt));
    return failures.filter(
        (failure) => failure.failureKind !== 'session-resume' || failure.outputProduced
    );
}

async function hasNewWork(
    db: FailureReader,
    turn: FailedTurn,
    { since, source }: { since: Date; source: string }
) {
    const [item] = await db
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, turn.serverId),
                eq(agentInboxTable.agentId, turn.agentId),
                gt(agentInboxTable.createdAt, since),
                isConcreteInboxSource(source)
                    ? eq(agentInboxTable.source, source)
                    : notInArray(agentInboxTable.source, otherLaneSources)
            )
        )
        .limit(1);
    return item !== undefined;
}

const otherLaneSources = [...concreteInboxSources, greetingInboxSource, 'insight'];
