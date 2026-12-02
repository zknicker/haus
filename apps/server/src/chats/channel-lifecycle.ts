import type { ChannelDeleteReceipt, ChannelLifecycleReceipt } from '@haus/api';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import { closeOpenDecisions } from '../decisions/close-open-decisions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatsTable } from '../postgres/schema.ts';
import { refuseProjectWithHomeAgents } from '../projects/project-homes.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { memberTaskActor } from '../tasks/task-actor.ts';
import { archiveProjectTasks } from '../tasks/task-bulk-archive.ts';
import type { HausUser } from '../users/haus-user.ts';
import { purgeDeletedChannel } from './channel-deletion.ts';
import { prepareLifecycleEvent } from './lifecycle-events.ts';

export { purgeDeletedChannels } from './channel-deletion.ts';

export class ChannelLifecycleDeniedError extends Error {
    constructor(message = 'Only a Server Owner or Admin can manage channel lifecycle.') {
        super(message);
        this.name = 'ChannelLifecycleDeniedError';
    }
}

export class ChannelLifecycleConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ChannelLifecycleConflictError';
    }
}

interface LifecycleResult<Receipt> {
    event: PreparedRealtimeEvent | null;
    receipt: Receipt;
}

export async function archiveChannel(
    db: HausDatabase,
    member: HausUser | null,
    input: { chatId: string; serverId: string }
): Promise<LifecycleResult<ChannelLifecycleReceipt> & { decisionEvents: PreparedRealtimeEvent[] }> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireOperator(tx, member, input.serverId);
        const channel = await requireRegularChannel(tx, input);
        await refuseProjectWithHomeAgents(tx, input);
        if (channel.archivedAt) {
            return {
                event: null,
                decisionEvents: [],
                receipt: {
                    archivedAt: channel.archivedAt.toISOString(),
                    chatId: channel.id,
                    serverId: input.serverId,
                },
            };
        }

        const archivedAt = new Date();
        await tx
            .update(chatsTable)
            .set({ archivedAt, archivedByUserId: member?.id ?? null })
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
        await discardQueuedChannelWork(tx, input);
        const decisionEvents = await closeOpenDecisions(tx, input.serverId, {
            chatIds: [channel.id],
            reason: 'source_closed',
        });
        const event = prepareLifecycleEvent(input, 'archived');
        return {
            decisionEvents,
            event,
            receipt: {
                archivedAt: archivedAt.toISOString(),
                chatId: channel.id,
                serverId: input.serverId,
            },
        };
    });
}

export async function unarchiveChannel(
    db: HausDatabase,
    member: HausUser | null,
    input: { chatId: string; serverId: string }
): Promise<LifecycleResult<ChannelLifecycleReceipt>> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireOperator(tx, member, input.serverId);
        const channel = await requireRegularChannel(tx, input);
        if (!channel.archivedAt) {
            return {
                event: null,
                receipt: { archivedAt: null, chatId: channel.id, serverId: input.serverId },
            };
        }

        await tx
            .update(chatsTable)
            .set({ archivedAt: null, archivedByUserId: null })
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
        const event = prepareLifecycleEvent(input, 'unarchived');
        return {
            event,
            receipt: { archivedAt: null, chatId: channel.id, serverId: input.serverId },
        };
    });
}

export async function deleteChannel(
    db: HausDatabase,
    attachmentRoot: AttachmentRoot,
    member: HausUser | null,
    input: { chatId: string; confirmation: string; serverId: string },
    agentDelivery: AgentDelivery
) {
    const { events, tasks } = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireOperator(tx, member, input.serverId);
        const channel = await requireRegularChannel(tx, input);
        if (input.confirmation !== channel.name) {
            throw new ChannelLifecycleDeniedError('Type the channel name exactly to delete it.');
        }
        await refuseProjectWithHomeAgents(tx, input);
        if (channel.deletedAt) {
            return { events: [], tasks: null };
        }
        const archived = await archiveProjectTasks(tx, agentDelivery, {
            actor: memberTaskActor(member),
            projectId: input.chatId,
            serverId: input.serverId,
        });
        const deletedAt = new Date();
        await tx
            .update(chatsTable)
            .set({ deletedAt, deletedByUserId: member?.id ?? null })
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
        await discardQueuedChannelWork(tx, input);
        const decisionEvents = await closeOpenDecisions(tx, input.serverId, {
            chatIds: await readChannelChatIds(tx, input),
            reason: 'source_closed',
        });
        return {
            events: [
                prepareLifecycleEvent(input, 'deleted'),
                ...archived.events,
                ...decisionEvents,
            ],
            tasks: archived,
        };
    });

    // The committed tombstone is the deletion. A failed purge must not report
    // failure for it; the boot sweep retries every tombstoned channel.
    try {
        await purgeDeletedChannel(db, attachmentRoot, input);
    } catch (error) {
        console.error('[haus] channel purge failed; boot sweep will retry', {
            chatId: input.chatId,
            error: error instanceof Error ? error.message : String(error),
            serverId: input.serverId,
        });
    }
    return {
        events,
        receipt: { chatId: input.chatId, serverId: input.serverId } satisfies ChannelDeleteReceipt,
        taskSessions: tasks?.sessions ?? [],
        taskWakes: tasks?.wakes ?? [],
    };
}

async function requireOperator(db: HausDatabase, member: HausUser | null, serverId: string) {
    const server = await requireServerMembership(db, member, serverId);
    if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
        throw new ChannelLifecycleDeniedError();
    }
}

async function requireRegularChannel(
    db: HausDatabase,
    input: { chatId: string; serverId: string }
) {
    const [channel] = await db
        .select({
            archivedAt: chatsTable.archivedAt,
            deletedAt: chatsTable.deletedAt,
            id: chatsTable.id,
            isAll: chatsTable.isAll,
            kind: chatsTable.kind,
            name: chatsTable.name,
        })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .for('update');
    if (!channel || channel.kind !== 'channel') {
        throw new ChannelLifecycleConflictError('Only a regular channel can use this action.');
    }
    if (channel.isAll) {
        throw new ChannelLifecycleConflictError('#all cannot be archived or deleted.');
    }
    if (!channel.name) {
        throw new Error('A regular channel must have a name.');
    }
    return { ...channel, name: channel.name };
}

async function discardQueuedChannelWork(
    db: HausDatabase,
    input: { chatId: string; serverId: string }
) {
    await db
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                inArray(agentInboxTable.chatId, await readChannelChatIds(db, input)),
                isNull(agentInboxTable.runId),
                eq(agentInboxTable.state, 'queued')
            )
        );
}

async function readChannelChatIds(
    db: HausDatabase,
    input: { chatId: string; serverId: string }
): Promise<string[]> {
    const chats = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                or(eq(chatsTable.id, input.chatId), eq(chatsTable.parentChatId, input.chatId))
            )
        );
    return chats.map(({ id }) => id);
}
