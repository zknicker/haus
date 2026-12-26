import type { AgentDeliveryControlInput, AgentDeliveryState } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import { countQueuedInboxItems, readDeliveryState } from '../agent-delivery/store.ts';
import { findChatAccess } from '../chats/chat-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, tasksTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';

export async function assertAgentDeliveryAccess(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentDeliveryControlInput
) {
    const server = await requireServerMembership(db, member, input.serverId);
    if (!member) {
        throw new AgentConfigDeniedError('Sign in to control an Agent.');
    }
    if (
        server.role !== 'owner' &&
        server.role !== 'admin' &&
        !(await canWriteAgentTask(db, member, input))
    ) {
        throw new AgentConfigDeniedError(
            'Only a Server Owner or Admin, or someone who can write in its Task, can Stop or Start an Agent.'
        );
    }
    await requireAgent(db, input);
}

export function assertAgentRestartAccess(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentDeliveryControlInput
) {
    return assertAgentAdminAccess(db, member, input, 'restart');
}

export function assertAgentResetAccess(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentDeliveryControlInput
) {
    return assertAgentAdminAccess(db, member, input, 'reset');
}

export async function readAgentDeliveryState(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentDeliveryControlInput
) {
    await requireServerMembership(db, member, input.serverId);
    await requireAgent(db, input);
    const [state, pending] = await Promise.all([
        readDeliveryState(db, input.agentId),
        countQueuedInboxItems(db, input.agentId),
    ]);
    return {
        agentId: input.agentId,
        pending,
        running: Boolean(state?.activeRunId),
        stopped: Boolean(state?.stopped),
    } satisfies AgentDeliveryState;
}

export async function requireMemberAgent(
    db: HausDatabase,
    member: HausUser | null,
    input: { agentId: string; serverId: string }
) {
    const checks = await Promise.allSettled([
        requireServerMembership(db, member, input.serverId),
        requireAgent(db, input),
    ]);
    for (const check of checks) {
        if (check.status === 'rejected') {
            throw check.reason;
        }
    }
}

async function assertAgentAdminAccess(
    db: HausDatabase,
    member: HausUser | null,
    input: AgentDeliveryControlInput,
    action: 'reset' | 'restart'
) {
    const server = await requireServerMembership(db, member, input.serverId);
    if (!member) {
        throw new AgentConfigDeniedError('Sign in to control an Agent.');
    }
    if (server.role !== 'owner' && server.role !== 'admin') {
        throw new AgentConfigDeniedError(`Only a Server Owner or Admin can ${action} an Agent.`);
    }
    await requireAgent(db, input);
}

async function canWriteAgentTask(
    db: HausDatabase,
    member: HausUser,
    input: AgentDeliveryControlInput
) {
    const [task] = await db
        .select({ chatId: tasksTable.chatId })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                eq(tasksTable.agentId, input.agentId),
                isNull(tasksTable.archivedAt)
            )
        )
        .limit(1);
    if (!task?.chatId) {
        return false;
    }
    const chat = await findChatAccess(db, member.id, {
        chatId: task.chatId,
        serverId: input.serverId,
    });
    return Boolean(chat && !chat.archivedAt && !chat.taskProjectArchivedAt);
}

export async function requireAgent(db: HausDatabase, input: { agentId: string; serverId: string }) {
    const [agent] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!agent) {
        throw new AgentConfigDeniedError('No Agent exists with that id.');
    }
}
