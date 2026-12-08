import { type AgentCommand, isChatlessInboxSource } from '@haus/api';
import { memoryTidySource } from '../memory-tidy/memory-tidy-queue.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatlessStartFrame } from './chatless-run.ts';
import { type AgentDispatchConfig, startPromptFacts } from './dispatch-config.ts';
import { attachQueuedGreeting, isGreetingRow, retireSpentGreeting } from './greeting.ts';
import { buildInboxItems } from './inbox-items.ts';
import {
    isConcreteInboxSource as isConcreteSource,
    isNoticelessInboxSource,
} from './inbox-lanes.ts';
import { leadWithInterrupts } from './interrupt-lead.ts';
import type { AgentDeliveryRow } from './store.ts';
import * as store from './store.ts';
import { readTaskContexts, taskContextChars } from './task-context.ts';
import { readUnreadElsewhere } from './unread-elsewhere.ts';

export const maxDrainRows = 50;
const maxDrainChars = 24_000;

export async function startFrame(
    db: HausDatabase,
    state: AgentDeliveryRow,
    config: Pick<
        AgentDispatchConfig,
        | 'agentConversationStyle'
        | 'agentDescription'
        | 'agentName'
        | 'agentSignatureEmoji'
        | 'connectionChips'
        | 'homeTimezone'
        | 'sessionGeneration'
    >
): Promise<AgentCommand> {
    await retireSpentGreeting(db, state.agentId);
    const attachedRows = state.activeRunId
        ? await store.listInboxItemsForRun(db, {
              agentId: state.agentId,
              runId: state.activeRunId,
          })
        : [];
    const greets = attachedRows.some(isGreetingRow);
    const runRows = attachedRows.filter((row) => !isGreetingRow(row));
    const chatlessRows = runRows.filter((row) => isChatlessInboxSource(row.source));
    if (chatlessRows.length > 0) {
        return chatlessStartFrame(state, config, chatlessRows);
    }
    const noticeRows = await leadWithInterrupts(
        db,
        runRows.length === 0 && state.activeRunId
            ? (
                  await store.listNoticedItemsForRun(db, {
                      agentId: state.agentId,
                      runId: state.activeRunId,
                  })
              ).filter((row) => !isNoticelessInboxSource(row.source))
            : []
    );
    const humanDrain = await humanDrainSets(db, noticeRows);
    return {
        agentId: state.agentId,
        ...startPromptFacts(config),
        agentName: config.agentName,
        chatId: state.activeRunChatId ?? '',
        drainItemIds: [...runRows, ...humanDrain.drainRows].map((row) => row.dedupeKey),
        ...(greets ? { greets: true as const } : {}),
        homeTimezone: config.homeTimezone,
        inbox: await buildInboxItems(
            db,
            runRows.length > 0 ? await leadWithInterrupts(db, runRows) : noticeRows,
            state.agentId
        ),
        inboxDelivery: runRows.length > 0 ? 'concrete' : 'notice',
        modelId: state.activeRunModelId ?? '',
        runId: state.activeRunId ?? '',
        runtimeId: state.activeRunRuntimeId ?? '',
        sessionGeneration: config.sessionGeneration,
        totalPending: await store.countQueuedNoticeItems(db, state.agentId),
        type: 'start',
        unreadElsewhere: await readUnreadElsewhere(db, {
            agentId: state.agentId,
            drainedItemIds: runRows.map((row) => row.id),
            representedChatIds: chatIdsOf(noticeRows),
            serverId: state.serverId,
        }),
        warmDrainItemIds: humanDrain.warmDrainRows.map((row) => row.dedupeKey),
    };
}

export async function claimRunItems(
    tx: HausDatabase,
    input: { agentId: string; concrete: boolean; runId: string; selected: store.InboxItemRow[] }
) {
    const { agentId, runId } = input;
    const greets = await attachQueuedGreeting(tx, { agentId, runId });
    const selected = input.selected.filter((row) => !isGreetingRow(row));
    if (input.concrete) {
        await store.attachQueuedItemsToRun(tx, {
            agentId,
            itemIds: selected.map((row) => row.id),
            runId,
        });
        return { drainRows: selected, greets, noticeRows: [], selected, warmDrainRows: [] };
    }
    const noticeRows = await leadWithInterrupts(
        tx,
        noticeWindow(
            (await store.listQueuedItems(tx, agentId, 1000)).filter(
                (row) => !isConcreteSource(row.source)
            ),
            selected
        )
    );
    await store.markInboxItemsNoticed(tx, {
        agentId,
        initial: true,
        itemIds: noticeRows.map((row) => row.id),
        runId,
    });
    const { drainRows, warmDrainRows } = await humanDrainSets(tx, noticeRows);
    return { drainRows, greets, noticeRows, selected, warmDrainRows };
}

export async function readDrainCandidates(tx: HausDatabase, agentId: string) {
    await retireSpentGreeting(tx, agentId);
    const unnoticed = await store.listUnnoticedQueuedItems(tx, agentId, maxDrainRows);
    const concreteRows = await store.listQueuedConcreteItems(tx, agentId, maxDrainRows);
    const queued = [
        ...new Map([...unnoticed, ...concreteRows].map((row) => [row.id, row])).values(),
    ];
    const greetingWaits = queued.some(isGreetingRow);
    const mayLead = (row: Pick<store.InboxItemRow, 'source'>) =>
        !(greetingWaits && waitsForGreeting(row.source));
    const candidates = queued.filter(mayLead);
    return { candidates, lead: preferredDrainLead(candidates), mayLead };
}

/**
 * The row a drain prefers to lead with. Concrete work leads its own run: its
 * envelope exists nowhere but the inbox, so it enters the first prompt instead
 * of waiting behind a notice the Agent may never pull. A greeting leads only
 * when nothing else waits; otherwise it rides whatever run does lead. A memory
 * tidy leads only when nothing else waits at all, so real work always goes first
 * (ADR 0065).
 */
function preferredDrainLead(rows: store.InboxItemRow[]): store.InboxItemRow | undefined {
    const work = rows.filter((row) => row.source !== memoryTidySource);
    return (
        work.find((row) => isConcreteSource(row.source)) ??
        work.find((row) => !isGreetingRow(row)) ??
        work[0] ??
        rows[0]
    );
}

function waitsForGreeting(source: string): boolean {
    return isChatlessInboxSource(source) && source !== 'subagent';
}

export function drainRowsFor(rows: store.InboxItemRow[], lead: store.InboxItemRow) {
    return boundedCompatibleRows(rows, lead.source);
}

/**
 * One drain never mixes the lanes, and a concrete drain never mixes kinds: a
 * fire, a claim assignment, and Cove's bootstrap each earn
 * their own dedicated wake, which is also what keeps the sole-fire cause
 * inference readable (specs/inbox.md).
 */
export function boundedCompatibleRows(
    rows: store.InboxItemRow[],
    source: string,
    extraChars: (row: store.InboxItemRow) => number = () => 0
) {
    const selected: store.InboxItemRow[] = [];
    let chars = 0;
    for (const row of rows) {
        if (isConcreteSource(source) ? row.source !== source : isConcreteSource(row.source)) {
            continue;
        }
        const nextChars = chars + row.content.length + extraChars(row);
        if (selected.length > 0 && (selected.length >= maxDrainRows || nextChars > maxDrainChars)) {
            break;
        }
        selected.push(row);
        chars = nextChars;
    }
    return selected;
}

export async function humanDrainSets(db: HausDatabase, noticeRows: store.InboxItemRow[]) {
    const humanRows = noticeRows.filter((row) => row.source === 'human');
    const contexts = await readTaskContexts(db, humanRows);
    const drainable = boundedCompatibleRows(humanRows, 'human', (row) => {
        const context = contexts.get(row.id);
        return context ? taskContextChars(context) : 0;
    });
    return {
        drainRows: drainable.filter(isAddressedHumanRow),
        warmDrainRows: drainable.filter((row) => !isAddressedHumanRow(row)),
    };
}

/**
 * A human item this Agent was named in: a DM, an @mention, or a Jev routing
 * that committed the message to it alone (ADR 0030). Raft wakes an alive Agent
 * with every human body; Haus additionally drains these on a cold start, where
 * a notice would otherwise leave a direct question unanswered (ADR 0034).
 */
export function isAddressedHumanRow(row: store.InboxItemRow): boolean {
    return row.source === 'human' && row.addressedReason !== null;
}

export function chatIdsOf(rows: store.InboxItemRow[]): string[] {
    return [...new Set(rows.flatMap((row) => (row.chatId ? [row.chatId] : [])))];
}

export function noticeWindow(
    queued: store.InboxItemRow[],
    mustInclude: store.InboxItemRow[]
): store.InboxItemRow[] {
    const selected = new Map(mustInclude.map((row) => [row.id, row]));
    for (const row of queued) {
        if (selected.size >= maxDrainRows) {
            break;
        }
        selected.set(row.id, row);
    }
    return [...selected.values()].sort(
        (left, right) => left.createdAt.getTime() - right.createdAt.getTime()
    );
}
