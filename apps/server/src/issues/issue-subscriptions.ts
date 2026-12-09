import type { IssueActor, IssueSetSubscriptionInput } from '@haus/api';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { issueSubscriptionsTable, tasksTable } from '../postgres/schema.ts';
import { issueSubscriptionUpdatedTopic } from '../realtime/topics.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { requireIssueActor } from './issue-actor.ts';
import { subscribeToIssue } from './issue-fields.ts';
import { findIssueByCode, readIssue } from './issue-read.ts';
import type { IssueWakeRecipient } from './issue-wakes.ts';

type Reader = Pick<HausDatabase, 'select'>;
type Writer = Pick<HausDatabase, 'insert' | 'select'>;

export async function setIssueSubscription(
    db: HausDatabase,
    actor: Extract<IssueActor, { kind: 'user' }>,
    input: IssueSetSubscriptionInput
) {
    return await db.transaction(async (tx) => {
        const { serverId } = input;
        await lockServerRow(tx, serverId);
        await requireIssueActor(tx, serverId, actor);
        const issue = await readIssue(tx, serverId, input.issueId);
        if (input.subscribed) {
            await subscribeToIssue(tx, { issueId: issue.id, serverId, userId: actor.userId });
        } else {
            await tx
                .delete(issueSubscriptionsTable)
                .where(
                    and(
                        eq(issueSubscriptionsTable.issueId, issue.id),
                        eq(issueSubscriptionsTable.userId, actor.userId)
                    )
                );
        }
        const receipt = { issueId: issue.id, serverId, subscribed: input.subscribed };
        return {
            events: [
                issueSubscriptionUpdatedTopic.prepare(receipt, { audienceUserId: actor.userId }),
            ],
            receipt,
        };
    });
}

export async function setAgentIssueSubscription(
    db: HausDatabase,
    input: { agentId: string; code: string; serverId: string; subscribed: boolean }
) {
    const { agentId, serverId } = input;
    const issue = await findIssueByCode(db, serverId, input.code);
    if (input.subscribed) {
        await db
            .insert(issueSubscriptionsTable)
            .values({ agentId, issueId: issue.id, serverId })
            .onConflictDoNothing();
    } else {
        await db
            .delete(issueSubscriptionsTable)
            .where(
                and(
                    eq(issueSubscriptionsTable.issueId, issue.id),
                    eq(issueSubscriptionsTable.agentId, agentId)
                )
            );
    }
    return { code: issue.code, subscribed: input.subscribed };
}

export async function subscribeActorToIssue(
    tx: Writer,
    input: { actor: IssueActor; issueId: string; serverId: string }
) {
    const { actor, issueId, serverId } = input;
    if (actor.kind === 'user') {
        await subscribeToIssue(tx, { issueId, serverId, userId: actor.userId });
        return;
    }
    const agentId =
        actor.kind === 'captain' ? actor.agentId : await taskAgent(tx, serverId, actor.taskId);
    if (agentId) {
        await tx
            .insert(issueSubscriptionsTable)
            .values({ agentId, issueId, serverId })
            .onConflictDoNothing();
    }
}

export async function readAgentSubscribers(db: Reader, serverId: string, issueId: string) {
    const rows = await db
        .select({ agentId: issueSubscriptionsTable.agentId, taskId: tasksTable.id })
        .from(issueSubscriptionsTable)
        .leftJoin(
            tasksTable,
            and(
                eq(tasksTable.serverId, issueSubscriptionsTable.serverId),
                eq(tasksTable.agentId, issueSubscriptionsTable.agentId)
            )
        )
        .where(
            and(
                eq(issueSubscriptionsTable.serverId, serverId),
                eq(issueSubscriptionsTable.issueId, issueId),
                isNotNull(issueSubscriptionsTable.agentId)
            )
        );
    const recipients: IssueWakeRecipient[] = [];
    for (const { agentId, taskId } of rows) {
        if (taskId) {
            recipients.push({ kind: 'task', taskId });
        } else if (agentId) {
            recipients.push({ agentId, kind: 'captain' });
        }
    }
    return recipients;
}

export async function isSubscribed(db: Reader, input: { actor: IssueActor; issueId: string }) {
    if (input.actor.kind !== 'user') {
        return false;
    }
    const rows = await db
        .select({ userId: issueSubscriptionsTable.userId })
        .from(issueSubscriptionsTable)
        .where(
            and(
                eq(issueSubscriptionsTable.issueId, input.issueId),
                eq(issueSubscriptionsTable.userId, input.actor.userId)
            )
        )
        .limit(1);
    return rows.length > 0;
}

async function taskAgent(db: Reader, serverId: string, taskId: string) {
    const [task] = await db
        .select({ agentId: tasksTable.agentId })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .limit(1);
    return task?.agentId ?? null;
}
