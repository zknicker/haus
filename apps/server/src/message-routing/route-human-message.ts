import type { ChatSendInput, RoutingBypassReason } from '@haus/api';
import { planAgentMessageRecipients } from '../agent-delivery/message-recipients.ts';
import { requireChatWriteAccess } from '../chats/chat-access.ts';
import { readExistingChatMessage } from '../chats/send-message-replay.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { HausUser } from '../users/haus-user.ts';
import { readChannelHumanIds, readRoutingAgents } from './context.ts';
import type { MessageRouter, RoutingDecision, RoutingState } from './jev.ts';
import type { MentionScopeDecision } from './mention-scope.ts';
import { readRoutingState } from './routing-state.ts';

export type PreparedMessageRouting =
    | { kind: 'bypass'; reason: RoutingBypassReason }
    | { kind: 'sole'; agentId: string; authorId: string }
    | {
          kind: 'judged';
          agentsFingerprint: string;
          candidateAgentIds: string[];
          decision: RoutingDecision;
          elapsedMs: number;
          sequence: number;
      }
    | {
          kind: 'mention-judged';
          agentsFingerprint: string;
          candidateAgentIds: string[];
          decision: MentionScopeDecision;
          elapsedMs: number;
          sequence: number;
      };

export async function prepareMessageRouting(
    db: HausDatabase,
    member: HausUser | null,
    input: ChatSendInput,
    router?: MessageRouter
) {
    const shape = shapeBypass(input);
    if (shape) {
        return bypass(shape);
    }
    if (!(member && 'chatId' in input)) {
        return bypass('disabled');
    }
    const chat = await requireChatWriteAccess(db, member, {
        chatId: input.chatId,
        serverId: input.serverId,
    });
    if (chat.kind !== 'channel') {
        return bypass(chat.kind === 'task' ? 'task' : 'direct-message');
    }
    if (await readExistingChatMessage(db, input.serverId, input.chatId, input.nonce)) {
        return bypass('disabled');
    }
    const recipients = await planAgentMessageRecipients(db, {
        authorAgentId: null,
        chatId: input.chatId,
        content: input.content,
        serverId: input.serverId,
    });
    const agents = await readRoutingAgents(
        db,
        input.serverId,
        input.chatId,
        mentionedRecipientIds(recipients)
    );
    if (agents.length > 32) {
        return bypass('context-limit');
    }
    const scope = { agents, chat, member, recipients, router };
    if (recipients.some((row) => row.mentioned)) {
        return await prepareMentionScope(db, input, scope);
    }
    const [sole] = recipients;
    if (!sole) {
        return bypass('recipient-count');
    }
    const memberHumanIds =
        recipients.length === 1
            ? await readChannelHumanIds(db, input.serverId, input.chatId)
            : undefined;
    if (memberHumanIds?.length === 1 && memberHumanIds[0] === member.id) {
        return {
            kind: 'sole',
            agentId: sole.agentId,
            authorId: member.id,
        } satisfies PreparedMessageRouting;
    }
    if (!router) {
        return bypass('disabled');
    }
    const candidateAgentIds = recipients.map((row) => row.agentId).sort();
    const state = await readRoutingState(db, {
        serverId: input.serverId,
        chatId: input.chatId,
        sequence: chat.lastMessageSequence,
        authorId: member.id,
        content: input.content,
        agents,
        eligibleAgentIds: candidateAgentIds,
        memberHumanIds,
    });
    if (!state) {
        return bypass(chat.lastMessageSequence === 0 ? 'no-context' : 'context-limit');
    }
    const started = performance.now();
    return {
        kind: 'judged',
        sequence: chat.lastMessageSequence,
        agentsFingerprint: JSON.stringify(agents),
        candidateAgentIds,
        decision: await judgeSafely(router, state),
        elapsedMs: Math.round(performance.now() - started),
    } satisfies PreparedMessageRouting;
}

async function prepareMentionScope(
    db: HausDatabase,
    input: Extract<ChatSendInput, { chatId: string }>,
    scope: {
        agents: Awaited<ReturnType<typeof readRoutingAgents>>;
        chat: { lastMessageSequence: number };
        member: HausUser;
        recipients: Awaited<ReturnType<typeof planAgentMessageRecipients>>;
        router: MessageRouter | undefined;
    }
) {
    const { agents, chat, recipients, router } = scope;
    if (!(router && recipients.some((row) => !row.mentioned))) {
        return bypass('mention');
    }
    const candidateAgentIds = recipients.map((row) => row.agentId).sort();
    const state = await readRoutingState(db, {
        serverId: input.serverId,
        chatId: input.chatId,
        sequence: chat.lastMessageSequence,
        authorId: scope.member.id,
        content: input.content,
        agents,
        eligibleAgentIds: candidateAgentIds,
        explicitAgentIds: mentionedRecipientIds(recipients),
        allowEmptyHistory: true,
    });
    if (!state) {
        return bypass('context-limit');
    }
    const started = performance.now();
    return {
        kind: 'mention-judged',
        sequence: chat.lastMessageSequence,
        agentsFingerprint: JSON.stringify(agents),
        candidateAgentIds,
        decision: await judgeMentionScopeSafely(router, state),
        elapsedMs: Math.round(performance.now() - started),
    } satisfies PreparedMessageRouting;
}

export function mentionedRecipientIds(
    recipients: readonly { agentId: string; mentioned: boolean }[]
) {
    return recipients.flatMap((row) => (row.mentioned ? [row.agentId] : []));
}

function shapeBypass(input: ChatSendInput) {
    if (input.replyToMessageId) {
        return 'reply' satisfies RoutingBypassReason | null;
    }
    if (input.attachmentIds.length) {
        return 'attachments' satisfies RoutingBypassReason | null;
    }
    return (
        input.content.length > 8000 ? 'context-limit' : null
    ) satisfies RoutingBypassReason | null;
}

async function judgeSafely(router: MessageRouter, state: RoutingState) {
    try {
        return await router.judge(state);
    } catch {
        return { kind: 'broadcast', reason: 'failure' } satisfies RoutingDecision;
    }
}

async function judgeMentionScopeSafely(router: MessageRouter, state: RoutingState) {
    try {
        return await router.judgeMentionScope(state);
    } catch {
        return { kind: 'broadcast', reason: 'failure' } satisfies MentionScopeDecision;
    }
}

function bypass(reason: RoutingBypassReason) {
    return { kind: 'bypass', reason } satisfies PreparedMessageRouting;
}
