import { formatTaskTarget, type TaskDeliveryMode } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { setStopped } from '../agent-delivery/store.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentInboxTable, agentsTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { restoreLockedTask } from './task-archive.ts';
import { requireTaskPlace, TaskInvariantError, TaskRefusalError } from './task-errors.ts';
import { lockTask, readTask } from './task-read.ts';
import { unfollowAsCaptain } from './task-start-record.ts';
import { taskReporterId } from './task-steerer.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

export async function sendToTask(
    db: HausDatabase,
    agentDelivery: AgentDelivery,
    input: {
        body: string;
        completesReply: boolean;
        delivery: TaskDeliveryMode;
        runId: string;
        senderAgentId: string;
        serverId: string;
        taskId: string;
    }
) {
    return await db.transaction(async (tx) => {
        const { serverId } = input;
        await lockServerRow(tx, serverId);
        const sender = await requireSender(tx, input);
        const target = await lockTask(tx, serverId, input.taskId);
        requireTaskPlace(target);
        if (!target.agentId) {
            throw new TaskInvariantError('This Task has no agent of its own to message.');
        }
        if (target.agentId === sender.id) {
            throw new TaskInvariantError('That is your own Task. Post in your chat instead.');
        }
        const restored = await admitSender(tx, sender, target);
        if (!restored) {
            await setStopped(tx, { serverId, agentId: target.agentId, stopped: false });
        }
        const sent = await sendAgentMessage(
            tx,
            {
                agentId: sender.id,
                attachmentIds: [],
                chatId: target.chatId,
                completesReply: input.completesReply,
                content: input.body,
                delivery: input.delivery,
                nonce: createOpaqueId('non'),
                runId: input.runId,
                serverId,
                target: formatTaskTarget(target.shortId),
            },
            agentDelivery
        );
        await unfollowAsCaptain(tx, { captainId: sender.id, chatId: target.chatId, serverId });
        return {
            ...sent,
            events: [...(restored?.events ?? []), ...sent.events],
            sessions: restored?.sessions ?? [],
            task: await readTask(tx, serverId, target.id),
        };
    });
}

async function requireSender(tx: Tx, input: { senderAgentId: string; serverId: string }) {
    const [sender] = await tx
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, input.senderAgentId))
        )
        .limit(1);
    if (!sender) {
        throw new TaskInvariantError('The sending agent no longer exists.');
    }
    return sender;
}

async function admitSender(
    tx: Tx,
    sender: { id: string },
    target: Awaited<ReturnType<typeof lockTask>> & { chatId: string }
) {
    const isReporter = sender.id === taskReporterId(target);
    if (!(isReporter || (await wasMentionedIn(tx, sender, target)))) {
        throw new TaskRefusalError('TASK_SEND_NOT_CAPTAIN', refusalFor(target));
    }
    return target.archivedAt ? await restoreLockedTask(tx, target) : null;
}

function refusalFor(target: { captainId: string | null; createdByAgentId: string | null }) {
    if (target.captainId) {
        return "Only this Task's Captain, or a Captain @mentioned in it, messages it. Reach its Captain with an @mention in the Project chat, or comment on the Issue.";
    }
    return target.createdByAgentId
        ? 'Only the parent Task, or a Captain @mentioned in it, messages this child.'
        : 'This Task has no Captain, so only people, or a Captain @mentioned in it, message it. Reach them with an @mention in the Project chat.';
}

async function wasMentionedIn(
    tx: Tx,
    sender: { id: string },
    target: { chatId: string; serverId: string }
) {
    const [mention] = await tx
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, target.serverId),
                eq(agentInboxTable.agentId, sender.id),
                eq(agentInboxTable.chatId, target.chatId),
                eq(agentInboxTable.mentioned, true)
            )
        )
        .limit(1);
    return mention !== undefined;
}
