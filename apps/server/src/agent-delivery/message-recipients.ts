import type { AddressedReason } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import { mentionedAgentIds } from '../chats/reply-subscriptions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable } from '../postgres/schema.ts';
import { chatTaskJoin, chatTasksTable } from '../tasks/task-chat-project.ts';
import {
    type HearingPlace,
    hearersOf,
    hears,
    listHearingCandidates,
    readHearingPlace,
} from './hearing.ts';
import { readInlineReplyChain } from './inline-reply-recipients.ts';
import { openMentionedReads, readOpenTask, readTaskFollows } from './task-recipients.ts';

export interface AgentMessageRecipientPlan {
    addressedReason: AddressedReason | null;
    agentId: string;
    mentioned: boolean;
}

interface PlanInput {
    authorAgentId: string | null;
    chatId: string;
    content: string;
    messageId?: string;
    serverId: string;
}

export async function planAgentMessageRecipients(db: HausDatabase, input: PlanInput) {
    const [chat] = await db
        .select({
            captainAgentId: chatsTable.captainAgentId,
            kind: chatsTable.kind,
            taskProjectId: chatTasksTable.projectId,
        })
        .from(chatsTable)
        .leftJoin(...chatTaskJoin)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    if (!chat || chat.kind === 'dm') {
        return [] satisfies AgentMessageRecipientPlan[];
    }
    if (chat.kind === 'captain') {
        return chat.captainAgentId && chat.captainAgentId !== input.authorAgentId
            ? await activeAddressedRecipient(
                  db,
                  input.serverId,
                  chat.captainAgentId,
                  'captain_chat'
              )
            : [];
    }
    const projectId = chat.kind === 'task' ? chat.taskProjectId : input.chatId;
    if (!projectId) {
        return [] satisfies AgentMessageRecipientPlan[];
    }
    return chat.kind === 'task'
        ? await planTaskRecipients(db, input, projectId)
        : await planChannelRecipients(db, input, projectId);
}

async function planChannelRecipients(db: HausDatabase, input: PlanInput, projectId: string) {
    const chain = input.messageId
        ? await readInlineReplyChain(db, { ...input, messageId: input.messageId })
        : null;
    const candidates = await listPlaceCandidates(db, input, { captainId: null, projectId });
    return heardRecipients(candidates, {
        follows: chain ?? new Map(),
        mentioned: mentionedAgentIds(input.content, candidates),
        place: chain ? 'reply' : 'channel',
    });
}

async function planTaskRecipients(db: HausDatabase, input: PlanInput, projectId: string) {
    const task = await readOpenTask(db, input);
    const candidates = await listPlaceCandidates(db, input, {
        captainId: task?.captainId ?? null,
        projectId,
    });
    const mentioned = mentionedAgentIds(input.content, candidates);
    const follows = await readTaskFollows(db, input);
    await openMentionedReads(
        db,
        input,
        [...mentioned].filter((agentId) => follows.get(agentId) !== true)
    );
    const taskAgent =
        task?.agentId && task.agentId !== input.authorAgentId
            ? await activeAddressedRecipient(db, input.serverId, task.agentId, 'task_chat')
            : [];
    return [...taskAgent, ...heardRecipients(candidates, { follows, mentioned, place: 'task' })];
}

async function listPlaceCandidates(
    db: HausDatabase,
    input: PlanInput,
    place: { captainId: string | null; projectId: string }
) {
    const everyone = await listHearingCandidates(db, input.serverId);
    const hearers = new Set(
        hearersOf(
            everyone,
            await readHearingPlace(db, { projectId: place.projectId, serverId: input.serverId })
        )
    );
    return everyone.filter(
        (agent) =>
            agent.id !== input.authorAgentId && (hearers.has(agent) || agent.id === place.captainId)
    );
}

function heardRecipients(
    candidates: { id: string }[],
    heard: { follows: Map<string, boolean>; mentioned: Set<string>; place: HearingPlace }
) {
    return candidates.flatMap((agent) => {
        const mentioned = heard.mentioned.has(agent.id);
        if (!hears(heard.place, { follows: heard.follows.get(agent.id) === true, mentioned })) {
            return [];
        }
        return [
            {
                addressedReason: mentioned ? ('mention' as const) : null,
                agentId: agent.id,
                mentioned,
            },
        ];
    }) satisfies AgentMessageRecipientPlan[];
}

async function activeAddressedRecipient(
    db: HausDatabase,
    serverId: string,
    agentId: string,
    addressedReason: 'captain_chat' | 'task_chat'
) {
    const [agent] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.id, agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    return agent ? [{ addressedReason, agentId, mentioned: false }] : [];
}
