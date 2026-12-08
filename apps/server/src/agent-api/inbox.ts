import type { AgentAutomationEvent } from '@haus/api';
import { recordExactMessagesServed } from '../agent-delivery/cursors.ts';
import { buildInboxItems } from '../agent-delivery/inbox-items.ts';
import { chatOf, isNoticelessInboxSource } from '../agent-delivery/inbox-lanes.ts';
import { readQueueDeliveryIds } from '../agent-delivery/queue-delivery.ts';
import {
    attachQueuedItemsToRun,
    listInboxItemsByDedupeKeys,
    listQueuedItems,
    listQueuedMessageItems,
    markInboxItemsServed,
    readDeliveryState,
} from '../agent-delivery/store.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { resolveAgentMessage } from './message-read.ts';
import { targetForChat } from './message-view.ts';

const maxPulledMessages = 40;

export async function pullAgentEvents(db: HausDatabase, runner: ResolvedRunner) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        const delivery = await readDeliveryState(tx, runner.agentId);
        if (delivery?.activeRunId !== runner.runId || delivery.acceptedAt === null) {
            throw new Error('The Agent run is no longer active.');
        }

        const held = await readQueueDeliveryIds(tx, runner.agentId);
        const pending = (
            await listQueuedMessageItems(tx, runner.agentId, maxPulledMessages + 1 + held.size)
        ).filter((row) => !held.has(row.id));
        const selected = pending.slice(0, maxPulledMessages);
        const messages: Array<{
            message: Awaited<ReturnType<typeof resolveAgentMessage>>;
            target: string;
            taskFollowReactivated?: boolean;
        }> = [];
        const automations: AgentAutomationEvent[] = [];
        // WARNING: Bun's transaction client can wait on itself forever when compound query sequences run concurrently; keep this loop sequential.
        for (const row of selected) {
            const target = await targetForChat(tx, runner.serverId, chatOf(row));
            if (!row.dedupeKey.startsWith('msg_')) {
                automations.push({
                    content: row.content,
                    createdAt: row.createdAt.toISOString(),
                    id: row.dedupeKey,
                    senderHandle: typedSenderHandle(row.source),
                    senderType: row.source === 'trigger' ? 'trigger' : 'system',
                    target,
                });
                continue;
            }
            messages.push({
                message: await resolveAgentMessage(tx, runner, row.dedupeKey),
                target,
                ...(row.taskFollowReactivated ? { taskFollowReactivated: true } : {}),
            });
        }
        await attachQueuedItemsToRun(tx, {
            agentId: runner.agentId,
            itemIds: selected.map((row) => row.id),
            runId: runner.runId,
        });
        await markInboxItemsServed(tx, {
            agentId: runner.agentId,
            itemIds: selected.map((row) => row.id),
            runId: runner.runId,
        });
        await recordExactMessagesServed(tx, {
            agentId: runner.agentId,
            messages: messages.map((row) => ({ chatId: row.message.chat_id, id: row.message.id })),
            runId: runner.runId,
            serverId: runner.serverId,
        });
        return { automations, messages, more: pending.length > maxPulledMessages };
    });
}

/**
 * Attests exact bodies the Computer put in front of the model to the active
 * turn. A pull receipt — the Computer-local `message check` cache — also serves
 * the rows it returned, as a Server pull does. A composed receipt covers a drain
 * the turn prompt itself carried and records exact visibility only, before the
 * model streams: its rows stay offered to the run so a resend recomputes the
 * same drain sets (ADR 0034), and settlement attaches and sees them.
 */
export async function attestAgentEvents(
    db: HausDatabase,
    runner: ResolvedRunner,
    identities: Array<{ chatId: string; id: string; sequence: number }>,
    options: { composed?: boolean } = {}
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        const delivery = await readDeliveryState(tx, runner.agentId);
        if (delivery?.activeRunId !== runner.runId || delivery.acceptedAt === null) {
            throw new Error('The Agent run is no longer active.');
        }
        const requested = new Map(identities.map((identity) => [identity.id, identity]));
        const messages: Awaited<ReturnType<typeof resolveAgentMessage>>[] = [];
        for (const identity of requested.values()) {
            const message = await resolveAgentMessage(tx, runner, identity.id);
            if (identity.chatId !== message.chat_id || identity.sequence !== message.sequence) {
                throw new Error('The local inbox receipt has a stale message boundary.');
            }
            messages.push(message);
        }
        if (!options.composed) {
            await serveReceiptRows(tx, runner, [...requested.keys()]);
        }
        await recordExactMessagesServed(tx, {
            agentId: runner.agentId,
            messages: messages.map((message) => ({ chatId: message.chat_id, id: message.id })),
            runId: runner.runId,
            serverId: runner.serverId,
        });
        return { accepted: messages.map((message) => message.id) };
    });
}

export async function serveHeldMessages(
    tx: HausDatabase,
    runner: ResolvedRunner,
    messageIds: string[]
) {
    if (messageIds.length === 0) {
        return;
    }
    const delivery = await readDeliveryState(tx, runner.agentId);
    if (delivery?.activeRunId !== runner.runId || delivery.acceptedAt === null) {
        return;
    }
    await serveReceiptRows(tx, runner, messageIds);
}

async function serveReceiptRows(tx: HausDatabase, runner: ResolvedRunner, messageIds: string[]) {
    const itemIds = (
        await listInboxItemsByDedupeKeys(tx, {
            agentId: runner.agentId,
            dedupeKeys: messageIds,
            runId: runner.runId,
        })
    ).map((row) => row.id);
    await attachQueuedItemsToRun(tx, { agentId: runner.agentId, itemIds, runId: runner.runId });
    await markInboxItemsServed(tx, { agentId: runner.agentId, itemIds, runId: runner.runId });
}

export async function inspectAgentInbox(db: HausDatabase, runner: ResolvedRunner) {
    const pending = (await listQueuedItems(db, runner.agentId, 1000)).filter(
        (row) => !isNoticelessInboxSource(row.source)
    );
    const items = await buildInboxItems(db, pending);
    const groups = new Map<string, typeof items>();
    for (const item of items) {
        groups.set(item.chatId, [...(groups.get(item.chatId) ?? []), item]);
    }
    const rows = [...groups.entries()].flatMap(([chatId, group]) => {
        const first = group[0];
        const latest = group.at(-1);
        if (!(first && latest)) {
            return [];
        }
        return [
            {
                chatId,
                firstSequence: firstMessageSequence(group),
                firstShortId: shortId(first.id),
                latestSender: latest.senderHandle,
                latestShortId: shortId(latest.id),
                mentioned: group.some((item) => item.mentioned === true),
                pendingCount: group.length,
                target: latest.target,
                claimNumber: latest.claim?.number ?? null,
            },
        ];
    });
    return { rows, totalPending: pending.length };
}

function firstMessageSequence(group: Array<{ message?: unknown; sequence: number }>) {
    const sequences = group.flatMap((item) => (item.message ? [item.sequence] : []));
    return sequences.length > 0 ? Math.min(...sequences) : null;
}

function typedSenderHandle(source: string): AgentAutomationEvent['senderHandle'] {
    if (source === 'trigger') {
        return 'trigger';
    }
    return source === 'reminder' ? 'reminder' : 'haus';
}

function shortId(id: string) {
    if (/^(?:car|rmf|trf)_/u.test(id)) {
        return '-';
    }
    const assignment = /^claim-assign:(?<messageId>[^:]+):/u.exec(id);
    const subject = assignment?.groups?.messageId ?? id;
    return subject.replace(/^[a-z]+_/u, '').slice(0, 8) || '-';
}
