import type { ChannelDeleteReceipt } from '@haus/api';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import { prepareLifecycleEvent } from '../chats/lifecycle-events.ts';
import { closeOpenDecisions } from '../decisions/close-open-decisions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, attachmentsTable, chatsTable } from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { removeAnchoredWork } from '../reminders/remove-anchored-work.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ChannelDeniedError } from './channel-errors.ts';
import { lockChannel } from './find-channel.ts';

interface ChannelTarget {
    chatId: string;
    serverId: string;
}

export async function deleteChannel(
    db: HausDatabase,
    attachmentRoot: AttachmentRoot,
    member: HausUser | null,
    input: ChannelTarget & { confirmation: string }
) {
    const target = { chatId: input.chatId, serverId: input.serverId };
    const events = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const operator = await requireOperator(tx, member, input.serverId);
        const channel = await lockChannel(tx, input);
        if (input.confirmation !== channel.name) {
            throw new ChannelDeniedError('Type the channel name exactly to delete it.');
        }
        await tx
            .update(chatsTable)
            .set({ deletedAt: new Date(), deletedByUserId: operator.id })
            .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)));
        await tx
            .delete(agentInboxTable)
            .where(
                and(
                    eq(agentInboxTable.serverId, input.serverId),
                    eq(agentInboxTable.chatId, input.chatId),
                    isNull(agentInboxTable.runId),
                    eq(agentInboxTable.state, 'queued')
                )
            );
        const workEvents = await removeAnchoredWork(tx, {
            chatIds: [input.chatId],
            serverId: input.serverId,
        });
        const decisionEvents = await closeOpenDecisions(tx, input.serverId, {
            chatIds: [input.chatId],
            reason: 'source_closed',
        });
        return [prepareLifecycleEvent(target, 'deleted'), ...workEvents, ...decisionEvents];
    });
    try {
        await purgeDeletedChannel(db, attachmentRoot, target);
    } catch (error) {
        console.error('[haus] channel purge failed; boot sweep will retry', {
            chatId: input.chatId,
            error: error instanceof Error ? error.message : String(error),
            serverId: input.serverId,
        });
    }
    return { events, receipt: target satisfies ChannelDeleteReceipt };
}

export async function purgeDeletedChannels(db: HausDatabase, root: AttachmentRoot) {
    const channels = await db
        .select({ chatId: chatsTable.id, serverId: chatsTable.serverId })
        .from(chatsTable)
        .where(and(eq(chatsTable.kind, 'channel'), isNotNull(chatsTable.deletedAt)));
    for (const channel of channels) {
        await purgeDeletedChannel(db, root, channel);
    }
}

async function purgeDeletedChannel(db: HausDatabase, root: AttachmentRoot, input: ChannelTarget) {
    await root.discardAttachments(
        input.serverId,
        async () =>
            await db
                .select({
                    attachmentId: attachmentsTable.id,
                    stagingKey: attachmentsTable.stagingKey,
                })
                .from(attachmentsTable)
                .where(
                    and(
                        eq(attachmentsTable.serverId, input.serverId),
                        eq(attachmentsTable.chatId, input.chatId)
                    )
                )
    );
    const events = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const workEvents = await removeAnchoredWork(tx, {
            chatIds: [input.chatId],
            serverId: input.serverId,
        });
        await tx
            .delete(chatsTable)
            .where(
                and(
                    eq(chatsTable.serverId, input.serverId),
                    eq(chatsTable.id, input.chatId),
                    eq(chatsTable.kind, 'channel'),
                    isNotNull(chatsTable.deletedAt)
                )
            );
        return workEvents;
    });
    publishRealtime(events);
}

async function requireOperator(
    db: Pick<HausDatabase, 'select'>,
    member: HausUser | null,
    serverId: string
) {
    const server = await requireServerMembership(db, member, serverId);
    if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
        throw new ChannelDeniedError('Only a Server Owner or Admin can delete a channel.');
    }
    return member;
}
