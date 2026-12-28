import type { HausAgentMessage, MessageBodyKind, MessageClaim } from '@haus/api';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { readMessageAttachments } from '../attachments/message-attachments.ts';
import { readInlineReplyContexts } from '../chats/reply-context.ts';
import { listMessageClaimMap } from '../claims/claim-shape.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    chatMessagesTable,
    chatsTable,
    serverMembershipsTable,
    usersTable,
} from '../postgres/schema.ts';
import { readCreatedAgentsForMessages } from '../server-agents/agent-created-shape.ts';
import { taskTargetForChat } from '../tasks/task-chat.ts';
import { readMessageTaskLinks } from '../tasks/task-reference-links.ts';
import { readMessageReactions } from './message-reactions.ts';
import { agentMessageBodies, readAgentMessageDecisions } from './message-view-bodies.ts';
import { formatCaptainTarget } from './resolve-target.ts';

export interface MessageRow {
    authorAgentId: string | null;
    authorUserId: string | null;
    bodyKind: MessageBodyKind;
    chatId: string;
    content: string;
    createdAt: Date;
    id: string;
    nonce: string;
    replyRootMessageId: string | null;
    replyToMessageId: string | null;
    sequence: number;
}

export const messageSelection = {
    authorAgentId: chatMessagesTable.authorAgentId,
    authorUserId: chatMessagesTable.authorUserId,
    bodyKind: chatMessagesTable.bodyKind,
    chatId: chatMessagesTable.chatId,
    content: chatMessagesTable.content,
    createdAt: chatMessagesTable.createdAt,
    id: chatMessagesTable.id,
    nonce: chatMessagesTable.nonce,
    replyRootMessageId: chatMessagesTable.replyRootMessageId,
    replyToMessageId: chatMessagesTable.replyToMessageId,
    sequence: chatMessagesTable.sequence,
};

export async function toAgentMessages(db: HausDatabase, serverId: string, rows: MessageRow[]) {
    const messageIds = rows.map(({ id }) => id);
    // WARNING: Keep these reads sequential; overlapping reads on a transaction connection deadlock against its own Server row lock.
    const claimsByMessage = await listMessageClaimMap(db, serverId, messageIds);
    const createdAgentByMessage = await readCreatedAgentsForMessages(db, serverId, messageIds);
    const decisionByMessage = await readAgentMessageDecisions(db, serverId, messageIds);
    const agentIds = [
        ...new Set(
            rows
                .flatMap((row) => row.authorAgentId ?? [])
                .concat(
                    [...claimsByMessage.values()].flatMap((claim) => claim.assigneeAgentId ?? [])
                )
        ),
    ];
    const agents =
        agentIds.length === 0
            ? []
            : await db
                  .select({
                      description: agentsTable.description,
                      displayName: agentsTable.displayName,
                      handle: agentsTable.handle,
                      id: agentsTable.id,
                      retiredAt: agentsTable.retiredAt,
                  })
                  .from(agentsTable)
                  .where(
                      and(eq(agentsTable.serverId, serverId), inArray(agentsTable.id, agentIds))
                  );
    const agentById = new Map(agents.map((agent) => [agent.id, agent]));
    const humanIds = [...new Set(rows.flatMap((row) => row.authorUserId ?? []))];
    const humans =
        humanIds.length === 0
            ? []
            : await db
                  .select({
                      description: usersTable.description,
                      displayName: usersTable.displayName,
                      handle: serverMembershipsTable.handle,
                      id: usersTable.id,
                      timezone: usersTable.timezone,
                  })
                  .from(serverMembershipsTable)
                  .innerJoin(usersTable, eq(usersTable.id, serverMembershipsTable.userId))
                  .where(
                      and(
                          eq(serverMembershipsTable.serverId, serverId),
                          inArray(serverMembershipsTable.userId, humanIds)
                      )
                  );
    const humanById = new Map(humans.map((human) => [human.id, human]));
    const attachmentsByMessage = await readMessageAttachments(db, serverId, messageIds);
    const reactionsByMessage = await readMessageReactions(db, serverId, messageIds);
    const repliesByMessage = await readInlineReplyContexts(db, serverId, rows);
    const taskLinksByMessage = await readMessageTaskLinks(db, serverId, messageIds);
    const captainByChat = await readCaptains(db, serverId, rows);
    return rows.map((row) => {
        const agent = row.authorAgentId ? agentById.get(row.authorAgentId) : undefined;
        const human = row.authorUserId ? humanById.get(row.authorUserId) : undefined;
        const label = agent?.displayName ?? human?.displayName ?? 'Human';
        const claim = claimsByMessage.get(row.id);
        const createdAgent = createdAgentByMessage.get(row.id);
        const message: HausAgentMessage = {
            attachments: attachmentsByMessage.get(row.id) ?? [],
            author: {
                id: row.authorAgentId ?? row.authorUserId ?? '',
                kind: agent ? 'agent' : 'user',
                label,
                metadata: {},
            },
            body_kind: row.bodyKind,
            chat_id: row.chatId,
            content: row.content,
            created_at: row.createdAt.toISOString(),
            deleted_at: null,
            delivery_id: null,
            id: row.id,
            metadata: {},
            nonce: row.nonce,
            role: agent ? 'assistant' : 'user',
            reactions: reactionsByMessage.get(row.id) ?? [],
            reply: repliesByMessage.get(row.id) ?? null,
            sender: agentMessageSender(agent, human),
            sequence: row.sequence,
            task_links: (taskLinksByMessage.get(row.id) ?? []).map((link) => ({
                short_id: link.shortId,
                task_id: link.taskId,
                text: link.text,
            })),
            ...agentMessageBodies({ createdAgent, decision: decisionByMessage.get(row.id) }),
        };
        const captainId = captainByChat.get(row.chatId);
        if (captainId && agent && !agent.retiredAt && agent.id !== captainId) {
            message.reply_target = formatCaptainTarget(agent.handle);
        }
        if (claim) {
            message.claim = agentMessageClaim(claim, agentById);
        }
        return message;
    });
}

async function readCaptains(db: HausDatabase, serverId: string, rows: MessageRow[]) {
    const chatIds = [...new Set(rows.flatMap((row) => (row.authorAgentId ? row.chatId : [])))];
    if (chatIds.length === 0) {
        return new Map<string, string | null>();
    }
    const chats = await db
        .select({ captainId: chatsTable.captainAgentId, id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, serverId),
                inArray(chatsTable.id, chatIds),
                isNotNull(chatsTable.captainAgentId)
            )
        );
    return new Map(chats.map((chat) => [chat.id, chat.captainId]));
}

function agentMessageSender(
    agent: { description: string | null; handle: string | null } | undefined,
    human:
        | { description: string | null; handle: string | null; timezone: string | null }
        | undefined
) {
    const sender: HausAgentMessage['sender'] = {
        description: agent?.description ?? human?.description ?? null,
        handle: agent?.handle ?? human?.handle ?? null,
        type: agent ? 'agent' : 'human',
    };
    if (!agent && human?.timezone) {
        sender.timezone = human.timezone;
    }
    return sender;
}

function agentMessageClaim(
    claim: MessageClaim,
    agentById: ReadonlyMap<string, { handle: string | null }>
) {
    return {
        assignee: claim.assigneeAgentId
            ? {
                  handle: agentById.get(claim.assigneeAgentId)?.handle ?? null,
                  id: claim.assigneeAgentId,
              }
            : null,
        claimed_at: claim.claimedAt,
        created_at: claim.createdAt,
        number: claim.number,
        origin: claim.origin,
        status: claim.status,
        updated_at: claim.updatedAt,
    } satisfies HausAgentMessage['claim'];
}

export async function targetForChat(db: HausDatabase, serverId: string, chatId: string) {
    const [chat] = await db
        .select({
            kind: chatsTable.kind,
            captainAgentId: chatsTable.captainAgentId,
            name: chatsTable.name,
        })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (!chat) {
        return '#unknown';
    }
    if (chat.kind === 'captain') {
        const [captain] = chat.captainAgentId
            ? await db
                  .select({ handle: agentsTable.handle })
                  .from(agentsTable)
                  .where(
                      and(
                          eq(agentsTable.serverId, serverId),
                          eq(agentsTable.id, chat.captainAgentId)
                      )
                  )
                  .limit(1)
            : [];
        return captain ? formatCaptainTarget(captain.handle) : '#unknown';
    }
    if (chat.kind === 'channel') {
        return `#${chat.name}`;
    }
    return (await taskTargetForChat(db, { chatId, serverId })) ?? '#unknown';
}

export function visibleChatSql(runner: Pick<ResolvedRunner, 'agentId' | 'serverId'>) {
    return sql`(
        ${chatsTable.serverId} = ${runner.serverId}
        and ${chatsTable.deletedAt} is null
        and ${chatsTable.kind} <> 'dm'
        and (${chatsTable.kind} <> 'captain' or ${chatsTable.captainAgentId} = ${runner.agentId})
    )`;
}
