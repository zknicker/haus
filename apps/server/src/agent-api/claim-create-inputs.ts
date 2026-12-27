import { AGENT_CLAIM_CREATE_MAX_TITLES } from '@haus/api';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { AgentMessageRecipientPlan } from '../agent-delivery/message-recipients.ts';
import { canonicalizeAgentMessageContentForPersistence } from '../chats/canonicalize-agent-references.ts';
import { replayImageGenerationLinks } from '../chats/image-generation-links.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable, chatsTable } from '../postgres/schema.ts';
import { AgentClaimError, AgentClaimNonceReusedError } from './claim-error.ts';
import { queryAgentClaims, requireClaimAssigneeInLane } from './claim-lookup.ts';
import { claimRow, stripAt } from './claim-row.ts';
import { messageSelection } from './message-view.ts';

export async function resolveClaimAssignee(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    value: string
) {
    const handle = stripAt(value);
    const [agent] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, runner.serverId),
                eq(agentsTable.handle, handle),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!agent) {
        throw new AgentClaimError(`No active Agent has handle @${handle}.`);
    }
    const [chat] = await db
        .select({ kind: chatsTable.kind })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (chat?.kind === 'captain' && agent.id !== runner.agentId) {
        throw new AgentClaimError('A claim in a Captain chat can be assigned only to its Captain.');
    }
    await requireClaimAssigneeInLane(db, runner, { agentId: agent.id, chatId, handle });
    return agent.id;
}

export async function replayAgentClaims(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    titles: string[],
    nonce: string,
    assigneeAgentId: string | null
) {
    const existing = await db
        .select(messageSelection)
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, runner.serverId),
                eq(chatMessagesTable.chatId, chatId),
                inArray(
                    chatMessagesTable.nonce,
                    Array.from({ length: AGENT_CLAIM_CREATE_MAX_TITLES }, (_, index) =>
                        claimNonce(nonce, index)
                    )
                )
            )
        );
    if (existing.length === 0) {
        return null;
    }
    if (existing.length !== titles.length) {
        throw new AgentClaimNonceReusedError();
    }
    const byNonce = new Map(existing.map((message) => [message.nonce, message]));
    const rows: Awaited<ReturnType<typeof claimRow>>[] = [];
    for (const [index, title] of titles.entries()) {
        const message = byNonce.get(claimNonce(nonce, index));
        const replayed = message
            ? await replayImageGenerationLinks(db, {
                  content: await canonicalizeAgentMessageContentForPersistence(db, {
                      content: title.trim(),
                      existingContent: message.content,
                      serverId: runner.serverId,
                  }),
                  messageId: message.id,
                  serverId: runner.serverId,
              })
            : null;
        if (message?.authorAgentId !== runner.agentId || message.content !== replayed) {
            throw new AgentClaimNonceReusedError();
        }
        const [claim] = await queryAgentClaims(db, runner, chatId, { messageId: message.id });
        if (!claim) {
            throw new AgentClaimError('That claim creation nonce has no canonical claim.');
        }
        if (claim.assigneeAgentId !== assigneeAgentId) {
            throw new AgentClaimNonceReusedError();
        }
        rows.push(await claimRow(db, runner, message, claim));
    }
    return rows;
}

export function claimNonce(nonce: string, index: number) {
    return `${nonce}:${index}`;
}

export function dedupeRecipients(recipients: AgentMessageRecipientPlan[]) {
    const byAgent = new Map<string, AgentMessageRecipientPlan>();
    for (const recipient of recipients) {
        const current = byAgent.get(recipient.agentId);
        byAgent.set(recipient.agentId, {
            addressedReason: recipient.addressedReason ?? current?.addressedReason ?? null,
            agentId: recipient.agentId,
            mentioned: Boolean(current?.mentioned || recipient.mentioned),
        });
    }
    return [...byAgent.values()];
}
