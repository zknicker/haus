import type { IssueActor } from '@haus/api';
import { and, asc, eq, isNull, like, sql } from 'drizzle-orm';
import { agentInboxTable, issueWaitsTable, remindersTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { actorColumns, actorFromColumns } from './issue-actor.ts';
import { IssueInvariantError } from './issue-errors.ts';
import { prepareIssueUpdatedEvent } from './issue-events.ts';
import type { IssueAgentWake } from './issue-inbox.ts';
import { readIssue } from './issue-read.ts';
import { archiveIssueWait, waitHistoryColumns } from './issue-wait-history.ts';
import {
    cancelIssueWaitReminder,
    createIssueWaitReminder,
    issueWaitWakePrefix,
} from './issue-wait-reminders.ts';
import type { IssueWaitDb, IssueWaitWriter } from './issue-wait-reminders.ts';
import { queueIssueWaitWake } from './issue-wait-wake.ts';
import type { IssueTx } from './issue-write.ts';

export async function setIssueWait(
    db: IssueWaitWriter,
    input: {
        decisionId?: string | null;
        dependencyIssueId?: string | null;
        issueId: string;
        nextCheckAt: Date;
        owner: IssueActor;
        reason: string;
        serverId: string;
    }
) {
    const now = new Date();
    validateWaitInput(input, now);
    const issue = await readIssue(db, input.serverId, input.issueId);
    await requireDependency(db, input);
    const columns = actorColumns(input.owner);
    const existing = await readIssueWait(db, input.serverId, input.issueId);
    if (existing?.decisionId && existing.decisionId !== input.decisionId) {
        throw new IssueInvariantError(
            'This Issue already awaits an answer. Withdraw the existing Decision before replacing it.'
        );
    }
    const existingReminder = await readWaitReminder(db, input.serverId, existing?.reminderId);
    if (sameWait(existing, existingReminder, columns, input)) {
        return { decisionLinkChanged: false, reminderId: existing?.reminderId ?? null };
    }
    if (existing?.reminderId) {
        await archiveIssueWait(db, existing);
        await cancelIssueWaitReminder(db, input.serverId, existing.reminderId);
    }
    await retireIssueWaitWakes(db, input.serverId, input.issueId);
    const reminderId = await createIssueWaitReminder(db, {
        decisionId: input.decisionId,
        issue,
        nextCheckAt: input.nextCheckAt,
        owner: input.owner,
        reason: input.reason,
        serverId: input.serverId,
    });
    await db
        .insert(issueWaitsTable)
        .values({
            decisionId: input.decisionId ?? null,
            dependencyIssueId: input.dependencyIssueId ?? null,
            issueId: input.issueId,
            nextCheckAt: input.nextCheckAt,
            ownerAgentId: columns.agentId,
            ownerTaskId: columns.taskId,
            ownerUserId: columns.userId,
            reminderId,
            reason: input.reason,
            serverId: input.serverId,
            updatedAt: sql`clock_timestamp()`,
        })
        .onConflictDoUpdate({
            set: {
                decisionId: input.decisionId ?? null,
                dependencyIssueId: input.dependencyIssueId ?? null,
                nextCheckAt: input.nextCheckAt,
                ownerAgentId: columns.agentId,
                ownerTaskId: columns.taskId,
                ownerUserId: columns.userId,
                reminderId: reminderId ?? null,
                reason: input.reason,
                updatedAt: sql`clock_timestamp()`,
            },
            target: [issueWaitsTable.serverId, issueWaitsTable.issueId],
        });
    return {
        decisionLinkChanged: (existing?.decisionId ?? null) !== (input.decisionId ?? null),
        reminderId,
    };
}

function validateWaitInput(
    input: { dependencyIssueId?: string | null; issueId: string; nextCheckAt: Date },
    now: Date
) {
    if (input.nextCheckAt.getTime() <= now.getTime()) {
        throw new IssueInvariantError('An Issue wait needs a future next check.');
    }
    if (input.dependencyIssueId === input.issueId) {
        throw new IssueInvariantError('An Issue cannot wait on itself.');
    }
}

async function requireDependency(
    db: IssueWaitDb,
    input: { dependencyIssueId?: string | null; serverId: string }
) {
    if (input.dependencyIssueId) {
        await readIssue(db, input.serverId, input.dependencyIssueId);
    }
}

async function readIssueWait(db: IssueWaitDb, serverId: string, issueId: string) {
    const [wait] = await db
        .select(waitHistoryColumns)
        .from(issueWaitsTable)
        .where(and(eq(issueWaitsTable.serverId, serverId), eq(issueWaitsTable.issueId, issueId)))
        .limit(1);
    return wait;
}

async function readWaitReminder(
    db: IssueWaitDb,
    serverId: string,
    reminderId: string | null | undefined
) {
    if (!reminderId) {
        return null;
    }
    const [reminder] = await db
        .select({ status: remindersTable.status })
        .from(remindersTable)
        .where(and(eq(remindersTable.serverId, serverId), eq(remindersTable.id, reminderId)))
        .limit(1);
    return reminder ?? null;
}

function sameWait(
    existing: Awaited<ReturnType<typeof readIssueWait>>,
    existingReminder: Awaited<ReturnType<typeof readWaitReminder>>,
    columns: ReturnType<typeof actorColumns>,
    input: {
        decisionId?: string | null;
        dependencyIssueId?: string | null;
        nextCheckAt: Date;
        reason: string;
    }
) {
    return Boolean(
        existing &&
        existing.decisionId === (input.decisionId ?? null) &&
        existing.dependencyIssueId === (input.dependencyIssueId ?? null) &&
        existing.nextCheckAt.getTime() === input.nextCheckAt.getTime() &&
        existing.ownerAgentId === columns.agentId &&
        existing.ownerTaskId === columns.taskId &&
        existing.ownerUserId === columns.userId &&
        existing.reason === input.reason &&
        existing.reminderId !== null &&
        existingReminder?.status === 'scheduled'
    );
}

export async function clearIssueWait(
    db: IssueWaitWriter,
    input: { answerMessageId?: string; issueId: string; serverId: string }
) {
    const [wait] = await db
        .delete(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, input.serverId),
                eq(issueWaitsTable.issueId, input.issueId)
            )
        )
        .returning(waitHistoryColumns);
    if (wait?.reminderId) {
        await archiveIssueWait(db, wait, input.answerMessageId);
        await cancelIssueWaitReminder(db, input.serverId, wait.reminderId);
    }
    await retireIssueWaitWakes(db, input.serverId, input.issueId);
    return Boolean(wait?.decisionId);
}

export async function clearIssueWaitForDecision(
    db: IssueWaitWriter,
    input: { answerMessageId?: string; decisionId: string; serverId: string }
) {
    const rows = await db
        .select({ issueId: issueWaitsTable.issueId })
        .from(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, input.serverId),
                eq(issueWaitsTable.decisionId, input.decisionId)
            )
        );
    const events: PreparedRealtimeEvent[] = [];
    for (const row of rows) {
        await clearIssueWait(db, {
            answerMessageId: input.answerMessageId,
            issueId: row.issueId,
            serverId: input.serverId,
        });
        events.push(
            prepareIssueUpdatedEvent(await readIssue(db, input.serverId, row.issueId), true)
        );
    }
    return events;
}

export async function resolveIssueWaitsForDependency(
    db: IssueTx,
    input: {
        actor: IssueActor;
        dependencyCode: string;
        dependencyIssueId: string;
        dependencyVersion: number;
        serverId: string;
    }
) {
    const rows = await db
        .select()
        .from(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, input.serverId),
                eq(issueWaitsTable.dependencyIssueId, input.dependencyIssueId)
            )
        )
        .orderBy(asc(issueWaitsTable.issueId));
    const events: PreparedRealtimeEvent[] = [];
    const agentWakes: IssueAgentWake[] = [];
    for (const row of rows) {
        const owner = actorFromColumns({
            agentId: row.ownerAgentId,
            taskId: row.ownerTaskId,
            userId: row.ownerUserId,
        });
        if (!owner) {
            throw new Error(`Issue wait ${row.issueId} has no owner.`);
        }
        await clearIssueWait(db, { issueId: row.issueId, serverId: input.serverId });
        const issue = await readIssue(db, input.serverId, row.issueId);
        events.push(prepareIssueUpdatedEvent(issue, Boolean(row.decisionId)));
        agentWakes.push(
            ...(await queueIssueWaitWake(db, {
                actor: input.actor,
                dependencyCode: input.dependencyCode,
                dependencyIssueId: input.dependencyIssueId,
                dependencyVersion: input.dependencyVersion,
                issue,
                owner,
                serverId: input.serverId,
            }))
        );
    }
    return { agentWakes, events };
}

async function retireIssueWaitWakes(db: IssueWaitDb, serverId: string, issueId: string) {
    await db
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, serverId),
                eq(agentInboxTable.source, 'issue_event'),
                eq(agentInboxTable.state, 'queued'),
                isNull(agentInboxTable.runId),
                like(agentInboxTable.dedupeKey, `${issueWaitWakePrefix}${issueId}:%`)
            )
        );
}
