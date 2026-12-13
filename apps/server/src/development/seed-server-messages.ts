import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { chatMessagesTable } from '../postgres/schema.ts';

export async function insertSeedServerMessages(
    tx: Pick<HausDatabase, 'insert'>,
    input: {
        blippyDmId: string;
        blippyId: string;
        channelId: string;
        demoChannelId: string;
        serverId: string;
        tinyDmId: string;
        tinyId: string;
        userId: string;
    }
) {
    const { blippyDmId, blippyId, channelId, demoChannelId, serverId, tinyDmId, tinyId, userId } =
        input;
    const planMessageId = createOpaqueId('msg');
    const shipTaskMessageId = createOpaqueId('msg');
    const auditTaskMessageId = createOpaqueId('msg');
    const sizeCapMessageId = createOpaqueId('msg');
    const polishMessageId = createOpaqueId('msg');
    await tx.insert(chatMessagesTable).values([
        demoMessage(serverId, channelId, 1, {
            authorUserId: userId,
            content: 'Morning team — what should we focus on today?',
        }),
        demoMessage(serverId, channelId, 2, {
            authorAgentId: blippyId,
            content: 'I’ll keep the plan tight and surface decisions early.',
        }),
        demoMessage(serverId, channelId, 3, {
            authorAgentId: tinyId,
            content: 'I’ll pressure-test the details and keep the work grounded.',
        }),
        demoMessage(
            serverId,
            channelId,
            4,
            {
                authorUserId: userId,
                content: 'Here’s the plan for the week — shout if anything looks wrong.',
            },
            planMessageId
        ),
        demoMessage(
            serverId,
            channelId,
            5,
            {
                authorUserId: userId,
                content: 'Ship the avatar upload flow end to end.',
            },
            shipTaskMessageId
        ),
        demoMessage(
            serverId,
            channelId,
            6,
            {
                authorAgentId: tinyId,
                content: 'Audit the member directory for stale copy.',
            },
            auditTaskMessageId
        ),
        demoMessage(serverId, demoChannelId, 1, {
            authorUserId: userId,
            content: 'What should we polish next?',
        }),
        demoMessage(
            serverId,
            demoChannelId,
            2,
            {
                authorAgentId: blippyId,
                content: 'The core flow first. GEN-4 tracks it, so everything else can wait.',
            },
            polishMessageId
        ),
        demoMessage(serverId, blippyDmId, 1, {
            authorAgentId: blippyId,
            content: 'Blippy online. What are we building?',
        }),
        demoMessage(serverId, tinyDmId, 1, {
            authorAgentId: tinyId,
            content: 'Tiny here. Send me the sharp edges.',
        }),
    ]);

    const planReply = { replyRootMessageId: planMessageId, replyToMessageId: planMessageId };
    await tx.insert(chatMessagesTable).values([
        {
            ...demoMessage(serverId, channelId, 7, {
                authorAgentId: blippyId,
                content: 'Reading it now — the sequencing looks right to me.',
            }),
            ...planReply,
        },
        {
            ...demoMessage(
                serverId,
                channelId,
                8,
                {
                    authorAgentId: tinyId,
                    content: 'One risk: the upload path needs a size cap. Filed it as GEN-3.',
                },
                sizeCapMessageId
            ),
            ...planReply,
        },
        {
            ...demoMessage(serverId, channelId, 9, {
                authorUserId: userId,
                content: 'Good catch — folding that in.',
            }),
            replyRootMessageId: planMessageId,
            replyToMessageId: sizeCapMessageId,
        },
    ]);
    return {
        auditTaskMessageId,
        planMessageId,
        polishMessageId,
        shipTaskMessageId,
        sizeCapMessageId,
    };
}

function demoMessage(
    serverId: string,
    chatId: string,
    sequence: number,
    author: { authorAgentId: string; content: string } | { authorUserId: string; content: string },
    id = createOpaqueId('msg')
) {
    return {
        ...author,
        chatId,
        id,
        nonce: `dev-${chatId}-${sequence}`,
        replyRootMessageId: id,
        sequence,
        serverId,
    };
}
