import { and, eq, inArray } from 'drizzle-orm';
import { requireChatWritable } from '../chats/chat-access.ts';
import { readChatLane, requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, messageClaimsTable } from '../postgres/schema.ts';
import { AgentClaimError } from './claim-error.ts';
import { resolveAgentTarget } from './resolve-target.ts';

export async function resolveAgentClaimTarget(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string
) {
    return await resolveAgentTarget(db, runner, target);
}

export async function requireClaimAssigneeInLane(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: { agentId: string; chatId: string; handle: string }
) {
    const lane = await readChatLane(db, { ...input, serverId: runner.serverId });
    if (!lane || lane.members.some((agent) => agent.id === input.agentId)) {
        return;
    }
    const isCaptain = lane.everyone.some((agent) => agent.id === input.agentId);
    if (lane.kind === 'channel') {
        const next = isCaptain
            ? `Add it first: haus channel add "#${lane.name}" @${input.handle}.`
            : 'A claim in a channel goes to a Captain who is in it.';
        throw new AgentClaimError(
            `@${input.handle} isn't in #${lane.name}, so a claim here can't go to it. ${next}`
        );
    }
    if (isCaptain) {
        throw new AgentClaimError(
            `@${input.handle} works in another Project, so a claim here can't go to it. File an Issue on its Project's board instead.`
        );
    }
}

export async function requireAgentClaimWrite(
    tx: HausDatabase,
    runner: ResolvedRunner,
    chatId: string
) {
    const { agentId, serverId } = runner;
    await requireChatWritable(tx, { chatId, serverId });
    await requireAgentPostsInLane(tx, { agentId, chatId, serverId });
}

export async function findAgentClaims(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    input: { messageId?: string; numbers?: number[] }
) {
    const rows = await queryAgentClaims(db, runner, chatId, input);
    if (rows.length === 0) {
        throw new AgentClaimError('No matching claim exists in that target.');
    }
    return rows;
}

export async function queryAgentClaims(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    input: { messageId?: string; numbers?: number[] }
) {
    return await db
        .select()
        .from(messageClaimsTable)
        .where(
            and(
                eq(messageClaimsTable.serverId, runner.serverId),
                eq(messageClaimsTable.chatId, chatId),
                input.messageId ? eq(messageClaimsTable.messageId, input.messageId) : undefined,
                input.numbers?.length
                    ? inArray(messageClaimsTable.number, input.numbers)
                    : undefined
            )
        );
}

export async function requireClaimChat(db: HausDatabase, runner: ResolvedRunner, chatId: string) {
    const [chat] = await db
        .select({ kind: chatsTable.kind })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)));
    if (!chat) {
        throw new AgentClaimError('Claims require a Channel, DM, or Task.');
    }
}
