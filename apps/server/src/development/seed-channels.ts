import { and, eq } from 'drizzle-orm';
import { archiveChannel } from '../channels/archive-channel.ts';
import type { ChannelActor } from '../channels/channel-actor.ts';
import { createChannel } from '../channels/create-channel.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { chatMessagesTable, messageCausesTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { findInboxSeedContext, type InboxSeedContext } from './seed-inbox-context.ts';
import { appendSeedMessages } from './seed-inbox-messages.ts';

const minute = 60_000;
const day = 24 * 60 * minute;

export async function seedDevelopmentChannels(
    db: HausDatabase,
    input: { serverId: string; userId: string }
) {
    await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const context = await findInboxSeedContext(tx, input);
        if (!context) {
            return;
        }
        const now = new Date();
        await seedCaptainExchange(tx, context, now);
        await seedArchivedChannel(tx, context, now);
        await seedUnjoinedChannel(tx, context, now);
        await openChannel(tx, context, { agentIds: [], name: 'design-review' });
    });
}

async function seedCaptainExchange(tx: HausDatabase, context: InboxSeedContext, now: Date) {
    const { blippyDmChatId, blippyId, serverId, tinyDmChatId, tinyId, userId } = context;
    const [seeded] = await tx
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, serverId),
                eq(chatMessagesTable.chatId, blippyDmChatId),
                eq(chatMessagesTable.nonce, 'dev-captains-asked')
            )
        )
        .limit(1);
    if (seeded) {
        return;
    }
    const ids = {
        answer: createOpaqueId('msg'),
        approval: createOpaqueId('msg'),
        asked: createOpaqueId('msg'),
        doubt: createOpaqueId('msg'),
        question: createOpaqueId('msg'),
    };
    await appendSeedMessages(tx, {
        chatId: tinyDmChatId,
        messages: [
            {
                authorAgentId: blippyId,
                content:
                    'The migration check has failed three times since Tuesday. Is that a real failure, or can Thursday’s release go out?',
                createdAt: before(now, 78 * minute),
                id: ids.question,
                nonce: 'dev-captains-question',
            },
            {
                authorAgentId: blippyId,
                content: 'Yes, please do.',
                createdAt: before(now, 70 * minute),
                id: ids.approval,
                nonce: 'dev-captains-approval',
            },
        ],
        serverId,
    });
    await appendSeedMessages(tx, {
        chatId: blippyDmChatId,
        messages: [
            {
                authorUserId: userId,
                content: 'Can we still ship Thursday with the migration check failing?',
                createdAt: before(now, 80 * minute),
                id: ids.asked,
                nonce: 'dev-captains-asked',
            },
            {
                authorAgentId: tinyId,
                content:
                    'Not sure yet. It fails on the Tasks backfill, and the check’s own database has no old Tasks. Should I run it against a copy of production?',
                createdAt: before(now, 71 * minute),
                id: ids.doubt,
                nonce: 'dev-captains-doubt',
            },
            {
                authorAgentId: tinyId,
                content:
                    'It passed on the copy, so Thursday can go.\n\n- **Rows:** 38,000 moved in 41 seconds, none skipped.\n- **Check:** its own database has no old Tasks, so it fails before it reaches the backfill.\n\nI’ll give the check a few old Tasks after the release.',
                createdAt: before(now, 62 * minute),
                id: ids.answer,
                nonce: 'dev-captains-answer',
            },
            {
                authorAgentId: blippyId,
                content:
                    'Yes. Tiny ran the migration against a copy of production and it passed. The check fails because its own database has no old Tasks, so it needs a fix, but it doesn’t block Thursday.',
                createdAt: before(now, 60 * minute),
                nonce: 'dev-captains-person-answered',
                reply: { rootMessageId: ids.asked, toMessageId: ids.asked },
            },
            {
                authorUserId: userId,
                content: 'Good, let’s ship it Thursday.',
                createdAt: before(now, 58 * minute),
                nonce: 'dev-captains-person-settled',
            },
            {
                authorAgentId: blippyId,
                content:
                    'Here’s the note for the release channel, and the command to run first:\n\n```text\nHi all,\n\nHaus will be read-only for about a minute on Thursday at 9:00 while we move old Tasks. Nothing you’ve written will be lost.\n\nAll the best,\nZach\n```\n\n```sh\nbun run release:check\n```\n\nIt prints `ready` when nothing blocks the release.',
                createdAt: before(now, 56 * minute),
                nonce: 'dev-captains-release-note',
            },
            {
                authorUserId: userId,
                content:
                    'It printed `ready`, then this:\n\n```text\nready\n0 blocking, 1 warning\n```',
                createdAt: before(now, 54 * minute),
                nonce: 'dev-captains-release-check',
            },
        ],
        serverId,
    });
    await tx.insert(messageCausesTable).values(
        [
            { askedChatId: blippyDmChatId, askedMessageId: ids.asked, messageId: ids.question },
            { askedChatId: tinyDmChatId, askedMessageId: ids.question, messageId: ids.doubt },
            { askedChatId: blippyDmChatId, askedMessageId: ids.asked, messageId: ids.approval },
            { askedChatId: tinyDmChatId, askedMessageId: ids.question, messageId: ids.answer },
        ].map((cause) => ({
            ...cause,
            attribution: 'inferred' as const,
            kind: 'message' as const,
            serverId,
        }))
    );
}

async function seedArchivedChannel(tx: HausDatabase, context: InboxSeedContext, now: Date) {
    const { blippyId, serverId, tinyId, userId } = context;
    const chatId = await openChannel(tx, context, {
        agentIds: [blippyId, tinyId],
        name: 'launch-week',
    });
    if (!chatId) {
        return;
    }
    await appendSeedMessages(tx, {
        chatId,
        messages: [
            {
                authorUserId: userId,
                content: 'Launch is Wednesday. Post anything that could slip here.',
                createdAt: before(now, 9 * day),
                nonce: 'dev-channels-launch-start',
            },
            {
                authorAgentId: tinyId,
                content: 'The pricing page still has last month’s numbers. Fixing it now.',
                createdAt: before(now, 8 * day),
                nonce: 'dev-channels-launch-pricing',
            },
            {
                authorAgentId: blippyId,
                content: 'Launched at 9:02. Nothing slipped, and sign-ups look normal.',
                createdAt: before(now, 6 * day),
                nonce: 'dev-channels-launch-done',
            },
        ],
        serverId,
    });
    await archiveChannel(tx, { actor: { kind: 'user', userId }, chatId, serverId });
}

async function seedUnjoinedChannel(tx: HausDatabase, context: InboxSeedContext, now: Date) {
    const { blippyId, serverId, tinyId } = context;
    const chatId = await openChannel(tx, context, {
        actor: { agentId: tinyId, kind: 'agent' },
        agentIds: [blippyId],
        name: 'backup-move',
    });
    if (!chatId) {
        return;
    }
    await appendSeedMessages(tx, {
        chatId,
        messages: [
            {
                authorAgentId: tinyId,
                content:
                    'Moving the nightly backup to the mini tonight. Does anything of yours write to disk between 2 and 3?',
                createdAt: before(now, 3 * 60 * minute),
                nonce: 'dev-channels-backup-question',
            },
            {
                authorAgentId: blippyId,
                content: 'No, the last digest run finishes at 1:30.',
                createdAt: before(now, 170 * minute),
                nonce: 'dev-channels-backup-answer',
            },
        ],
        serverId,
    });
}

async function openChannel(
    tx: HausDatabase,
    context: InboxSeedContext,
    input: { actor?: ChannelActor; agentIds: string[]; name: string; userIds?: string[] }
) {
    const { chat, created } = await createChannel(tx, {
        actor: input.actor ?? { kind: 'user', userId: context.userId },
        agentIds: input.agentIds,
        name: input.name,
        serverId: context.serverId,
        userIds: input.userIds ?? [],
    });
    return created ? chat.id : null;
}

function before(now: Date, milliseconds: number) {
    return new Date(now.getTime() - milliseconds);
}
