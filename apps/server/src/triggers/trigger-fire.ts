import type { TriggerFireErrorCode } from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import { tracePromise } from '@haus/effect';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { ChatArchivedError, ChatNotFoundError, requireChatWritable } from '../chats/chat-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { triggerFiresTable, triggersTable } from '../postgres/schema.ts';
import {
    ReminderAgentInactiveError,
    ReminderAnchorAccessError,
    requireActiveAgent,
    requireAgentAnchor,
} from '../reminders/reminder-model.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { parseInsight, insightEnvelope, grantsMatch } from './background-insight.ts';
import { type TriggerSourceLines, triggerEnvelope } from './trigger-envelope.ts';
import { hashTriggerSecret, type TriggerClock } from './trigger-model.ts';
import { findChannelWithoutTriggerOwner } from './trigger-owner-channel.ts';

export interface AuthenticatedTrigger {
    id: string;
    serverId: string;
    status: 'armed' | 'disabled';
}

export interface TriggerFireRequest {
    contentType: string | null;
    dedupeKey: string | null;
    github?: TriggerSourceLines;
    payload: string;
    trigger: AuthenticatedTrigger;
}

export type TriggerFireOutcome =
    | { fireId: string; status: 'accepted'; triggerId: string }
    | { fireId: string; status: 'duplicate'; triggerId: string }
    | { code: TriggerFireErrorCode; status: 'refused' };

export interface TriggerFireCommit {
    dispatch?: { agentId: string; serverId: string };
    outcome: TriggerFireOutcome;
}

export interface TriggerFireDependencies {
    delivery: AgentDelivery;
    postCommitWork: ServerPostCommitWork;
    runtime: EffectRuntime<never>;
}

export async function authenticateTrigger(
    db: Pick<HausDatabase, 'select'>,
    input: { secret: string; triggerId: string }
) {
    const [trigger] = await db
        .select({
            id: triggersTable.id,
            serverId: triggersTable.serverId,
            status: triggersTable.status,
        })
        .from(triggersTable)
        .where(
            and(
                eq(triggersTable.id, input.triggerId),
                eq(triggersTable.secretHash, hashTriggerSecret(input.secret)),
                isNull(triggersTable.deletedAt)
            )
        )
        .limit(1);
    return trigger ?? null;
}

export async function fireTrigger(
    db: HausDatabase,
    dependencies: TriggerFireDependencies,
    request: TriggerFireRequest,
    clock: TriggerClock
) {
    return tracePromise(
        dependencies.runtime,
        'haus.trigger.fire',
        { 'haus.operation': 'trigger.fire' },
        async () => fireTriggerTransaction(db, dependencies, request, clock),
        undefined,
        (outcome) => ({ 'haus.outcome': outcome.status }),
        (outcome) => (outcome.status === 'refused' ? 'failure' : 'success')
    );
}

async function fireTriggerTransaction(
    db: HausDatabase,
    dependencies: TriggerFireDependencies,
    request: TriggerFireRequest,
    clock: TriggerClock
) {
    const committed = await db.transaction(async (tx) => {
        await lockServerRow(tx, request.trigger.serverId);
        return await recordTriggerFire(tx, dependencies.delivery, request, clock.now());
    });

    if (committed.dispatch) {
        void dependencies.postCommitWork.wakeAgents(dependencies.delivery, [committed.dispatch]);
    }
    return committed.outcome;
}

export async function recordTriggerFire(
    tx: HausDatabase,
    delivery: Pick<AgentDelivery, 'enqueue'>,
    request: Omit<TriggerFireRequest, 'trigger'> & {
        trigger: Pick<AuthenticatedTrigger, 'id' | 'serverId'>;
    },
    now: Date
) {
    const insight = request.trigger.id.startsWith('trg_insight_');
    const fireId = createOpaqueId(insight ? 'trf_insight' : 'trf');
    const [locked] = await tx
        .select()
        .from(triggersTable)
        .where(
            and(
                eq(triggersTable.serverId, request.trigger.serverId),
                eq(triggersTable.id, request.trigger.id),
                isNull(triggersTable.deletedAt)
            )
        )
        .for('update');
    if (!locked) {
        return {
            outcome: { code: 'unauthorized', status: 'refused' } as const,
        } satisfies TriggerFireCommit;
    }
    if (locked.status === 'disabled') {
        return {
            outcome: { code: 'trigger_disabled', status: 'refused' } as const,
        } satisfies TriggerFireCommit;
    }
    const duplicate = await findTriggerFireByDedupeKey(tx, {
        dedupeKey: request.dedupeKey,
        serverId: locked.serverId,
        triggerId: locked.id,
    });
    if (duplicate) {
        return {
            outcome: { fireId: duplicate, status: 'duplicate', triggerId: locked.id } as const,
        } satisfies TriggerFireCommit;
    }
    if (!(await anchorIsLive(tx, locked))) {
        await disableTrigger(tx, locked, now);
        return {
            outcome: { code: 'trigger_unavailable', status: 'refused' } as const,
        } satisfies TriggerFireCommit;
    }

    const batch = insight ? parseInsight(request.payload, now, locked.createdAt) : null;
    if (
        insight &&
        !(
            batch &&
            (await grantsMatch(
                tx,
                { agentId: locked.ownerAgentId, serverId: locked.serverId },
                batch.binding
            ))
        )
    ) {
        return { outcome: { code: 'trigger_unavailable', status: 'refused' } as const };
    }
    const deferred = batch?.timing === 'next';
    const payloadBytes = Buffer.byteLength(request.payload);
    await tx.insert(triggerFiresTable).values({
        contentType: request.contentType,
        dedupeKey: request.dedupeKey,
        id: fireId,
        payload: request.payload,
        payloadBytes,
        receivedAt: now,
        serverId: locked.serverId,
        triggerId: locked.id,
    });
    await delivery.enqueue(tx, {
        agentId: locked.ownerAgentId,
        chatId: locked.anchorChatId,
        content: batch
            ? insightEnvelope(batch, fireId)
            : triggerEnvelope({
                  contentType: request.contentType,
                  fireId,
                  github: request.github,
                  instruction: locked.instruction,
                  payload: request.payload,
                  payloadBytes,
                  title: locked.title,
                  triggerId: locked.id,
              }),
        createdAt: now,
        dedupeKey: fireId,
        serverId: locked.serverId,
        source: deferred ? 'insight' : 'trigger',
    });
    await tx
        .update(triggersTable)
        .set({
            fireCount: sql`${triggersTable.fireCount} + 1`,
            lastFiredAt: now,
            updatedAt: now,
            version: locked.version + 1,
        })
        .where(and(eq(triggersTable.serverId, locked.serverId), eq(triggersTable.id, locked.id)));
    return {
        dispatch: deferred
            ? undefined
            : { agentId: locked.ownerAgentId, serverId: locked.serverId },
        outcome: { fireId, status: 'accepted', triggerId: locked.id } as const,
    } satisfies TriggerFireCommit;
}

export async function findTriggerFireByDedupeKey(
    db: Pick<HausDatabase, 'select'>,
    input: { dedupeKey: string | null; serverId: string; triggerId: string }
) {
    if (input.dedupeKey === null) {
        return null;
    }
    const [existing] = await db
        .select({ id: triggerFiresTable.id })
        .from(triggerFiresTable)
        .where(
            and(
                eq(triggerFiresTable.serverId, input.serverId),
                eq(triggerFiresTable.triggerId, input.triggerId),
                isNotNull(triggerFiresTable.dedupeKey),
                eq(triggerFiresTable.dedupeKey, input.dedupeKey)
            )
        )
        .limit(1);
    return existing?.id ?? null;
}

async function anchorIsLive(db: HausDatabase, trigger: typeof triggersTable.$inferSelect) {
    try {
        await requireActiveAgent(db, trigger.serverId, trigger.ownerAgentId);
        await requireAgentAnchor(db, {
            agentId: trigger.ownerAgentId,
            anchorChatId: trigger.anchorChatId,
            anchorMessageId: trigger.anchorMessageId,
            serverId: trigger.serverId,
        });
        await requireChatWritable(db, {
            chatId: trigger.anchorChatId,
            serverId: trigger.serverId,
        });
        return (await findChannelWithoutTriggerOwner(db, trigger)) === null;
    } catch (cause) {
        if (
            cause instanceof ReminderAgentInactiveError ||
            cause instanceof ReminderAnchorAccessError ||
            cause instanceof ChatNotFoundError ||
            cause instanceof ChatArchivedError
        ) {
            return false;
        }
        throw cause;
    }
}

async function disableTrigger(
    db: HausDatabase,
    trigger: typeof triggersTable.$inferSelect,
    now: Date
) {
    await db
        .update(triggersTable)
        .set({
            disabledAt: now,
            status: 'disabled',
            updatedAt: now,
            version: trigger.version + 1,
        })
        .where(and(eq(triggersTable.serverId, trigger.serverId), eq(triggersTable.id, trigger.id)));
}
