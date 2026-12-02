import { isBatchedChatlessInboxSource } from '@haus/api';
import { and, eq, gt, inArray, isNull, lt, notInArray, notLike, or, sql } from 'drizzle-orm';
import { issueItemByAgent } from '../issues/issue-inbox.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentDeliveryTable, agentInboxTable } from '../postgres/schema.ts';
import { concreteInboxSources } from './inbox-lanes.ts';
import { type InboxItemRow, inboxItemColumns, inboxOrder, queuedFor } from './store.ts';

// The automation chain budget (specs/github-triggers.md#automation-chain-budget).
// A drain made only of automation-authored work (Agent messages, Trigger fires,
// Trigger problem notices, Issue items an agent caused) spends one turn; any
// other work (a human message, a Reminder, a claim assignment, a person's Issue
// change) resets the chain. At the ceiling the drain
// holds until a human speaks. A chain that has sat idle for half an hour below
// the ceiling restarts, so spaced, legitimate fires never accumulate.

export const maxAgentChainTurns = 16;
/** A drain starting this long after the chain last advanced starts from zero. */
export const agentChainIdleResetMs = 30 * 60 * 1000;

interface AuthoredWork {
    /** Read only for an Issue item, whose attention names who made it. */
    content?: string;
    source: string;
}

/** The chain's persisted state on `agent_delivery`. */
export interface AgentChain {
    agentChainAdvancedAt: Date | null;
    agentChainTurns: number;
}

/**
 * Automation-authored typed sources. Agent messages (`agent:*`) are the rest.
 * A sub-agent wake is the Agent's own earlier turn calling back, so an Agent that starts new
 * background work on every wake spends the chain instead of looping forever. A Drive conflict
 * answers the Agent's own push, so it spends the chain too, but it waits at the ceiling rather
 * than being refused: the copies it names stay in Drive until someone merges them. A process
 * exit answers the Agent's own background process and waits at the ceiling the same way. A memory
 * tidy is housekeeping no person asked for, so it never resets the chain.
 */
const automationInboxSources = [
    'trigger',
    'trigger_problem',
    'image_generation_failed',
    'delivery_problem',
    'subagent',
    'drive_conflict',
    'process_exit',
    'crew_finish',
    'memory_tidy',
] as const;

export function isAutomationAuthored(row: AuthoredWork): boolean {
    // A crew finish is a Task agent's turn reaching its Captain: it always spends the chain and never resets it.
    if (row.source === 'crew_finish') {
        return true;
    }
    if (isBatchedChatlessInboxSource(row.source)) {
        return row.content !== undefined && issueItemByAgent(row.source, row.content);
    }
    return (
        row.source.startsWith('agent:') ||
        (automationInboxSources as readonly string[]).includes(row.source)
    );
}

export function canBeginAgentDrain(rows: AuthoredWork[], currentTurns: number): boolean {
    return !isPureAutomationDrain(rows) || currentTurns < maxAgentChainTurns;
}

/**
 * Chooses the drain before admitting it: admission judges the rows that will
 * actually run, never the whole queue. At the ceiling an automation-only drain
 * holds, and the oldest work that resets the chain (a Reminder, a claim
 * assignment, a human message) leads instead, so the held automation drains
 * after it from zero. Null holds the Agent.
 */
export function admitAgentDrain<Row extends AuthoredWork>(
    candidates: readonly Row[],
    lead: Row,
    currentTurns: number,
    select: (lead: Row) => Row[]
): { lead: Row; selected: Row[] } | null {
    const selected = select(lead);
    if (canBeginAgentDrain(selected, currentTurns)) {
        return { lead, selected };
    }
    const resetting = candidates.find((row) => !isAutomationAuthored(row));
    if (!resetting) {
        return null;
    }
    const instead = select(resetting);
    return canBeginAgentDrain(instead, currentTurns)
        ? { lead: resetting, selected: instead }
        : null;
}

/**
 * {@link admitAgentDrain} over the drain candidate windows, widened at the
 * ceiling: reset work can queue behind more automation than the windows hold,
 * so the oldest of it anywhere in the queue may still lead.
 */
export async function admitQueuedAgentDrain(
    tx: HausDatabase,
    drain: { agentId: string; candidates: InboxItemRow[]; chainTurns: number; lead: InboxItemRow },
    select: (rows: InboxItemRow[], lead: InboxItemRow) => InboxItemRow[]
): Promise<{ lead: InboxItemRow; selected: InboxItemRow[] } | null> {
    const { agentId, candidates, chainTurns } = drain;
    const admitted = admitAgentDrain(candidates, drain.lead, chainTurns, (lead) =>
        select(candidates, lead)
    );
    if (admitted || chainTurns < maxAgentChainTurns) {
        return admitted;
    }
    const resetting = await findOldestQueuedChainResetItem(tx, agentId);
    if (!resetting || candidates.some((row) => row.id === resetting.id)) {
        return null;
    }
    const widened = [resetting, ...candidates];
    return admitAgentDrain(widened, resetting, chainTurns, (lead) => select(widened, lead));
}

/**
 * The chain after a completed drain. A turn that settled only notices leaves
 * it untouched (null); an automation-only drain advances it and stamps when;
 * anything else resets it.
 */
export function nextAgentChain(
    rows: AuthoredWork[],
    currentTurns: number,
    now: Date
): AgentChain | null {
    if (rows.length === 0) {
        return null;
    }
    return isPureAutomationDrain(rows)
        ? { agentChainAdvancedAt: now, agentChainTurns: currentTurns + 1 }
        : { agentChainAdvancedAt: null, agentChainTurns: 0 };
}

/**
 * The turns a drain starting `now` counts from. A chain below the ceiling
 * whose last advance is older than the idle window is reset to zero here, as
 * the drain is planned; an exhausted chain never times out.
 */
export async function restartIdleAgentChain(
    tx: HausDatabase,
    agentId: string,
    currentTurns: number,
    now = new Date()
): Promise<number> {
    const restarted = await tx
        .update(agentDeliveryTable)
        .set({ agentChainAdvancedAt: null, agentChainTurns: 0, updatedAt: now })
        .where(
            and(
                eq(agentDeliveryTable.agentId, agentId),
                gt(agentDeliveryTable.agentChainTurns, 0),
                lt(agentDeliveryTable.agentChainTurns, maxAgentChainTurns),
                lt(
                    agentDeliveryTable.agentChainAdvancedAt,
                    new Date(now.getTime() - agentChainIdleResetMs)
                )
            )
        )
        .returning({ agentId: agentDeliveryTable.agentId });
    return restarted.length > 0 ? 0 : currentTurns;
}

/**
 * Whether automation work queued now would only hold: the chain is at its ceiling (which
 * never times out) and no work that resets it is queued to lead first.
 */
export async function isAgentChainHeld(
    tx: HausDatabase,
    agentId: string,
    currentTurns: number
): Promise<boolean> {
    return (
        currentTurns >= maxAgentChainTurns &&
        (await findOldestQueuedChainResetItem(tx, agentId)) === undefined
    );
}

/** Records a completed drain's effect on the chain (see {@link nextAgentChain}). */
export async function settleAgentChain(
    tx: HausDatabase,
    agentId: string,
    rows: AuthoredWork[],
    currentTurns: number,
    now = new Date()
): Promise<void> {
    const chain = nextAgentChain(rows, currentTurns, now);
    if (!chain) {
        return;
    }
    await tx
        .update(agentDeliveryTable)
        .set({ ...chain, updatedAt: now })
        .where(eq(agentDeliveryTable.agentId, agentId));
}

function isPureAutomationDrain(rows: AuthoredWork[]): boolean {
    return rows.length > 0 && rows.every(isAutomationAuthored);
}

/**
 * The oldest drainable work that resets the chain, matching the drain
 * candidate windows: concrete work, or notice-lane work not yet offered.
 */
async function findOldestQueuedChainResetItem(
    tx: HausDatabase,
    agentId: string
): Promise<InboxItemRow | undefined> {
    const [row] = await tx
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(
                queuedFor(agentId),
                notLike(agentInboxTable.source, 'agent:%'),
                notInArray(agentInboxTable.source, [...automationInboxSources]),
                // A case, so only an Issue item's content is ever read as JSON.
                sql`case when ${agentInboxTable.source} in ('issue_assignment', 'issue_event')
                    then (${agentInboxTable.content}::jsonb ->> 'byAgent') = 'false'
                    else true end`,
                or(
                    inArray(agentInboxTable.source, [...concreteInboxSources]),
                    isNull(agentInboxTable.noticeRunId)
                )
            )
        )
        .orderBy(...inboxOrder())
        .limit(1);
    return row;
}
