import { isBatchedChatlessInboxSource } from '@haus/api';
import { and, eq, gt, inArray, isNull, lt, notInArray, notLike, or, sql } from 'drizzle-orm';
import { issueItemByAgent } from '../issues/issue-inbox.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentDeliveryTable, agentInboxTable } from '../postgres/schema.ts';
import { concreteInboxSources } from './inbox-lanes.ts';
import { type InboxItemRow, inboxItemColumns, inboxOrder, queuedFor } from './store.ts';

export const maxAgentChainTurns = 16;
export const agentChainIdleResetMs = 30 * 60 * 1000;

interface AuthoredWork {
    content?: string;
    source: string;
}

export interface AgentChain {
    agentChainAdvancedAt: Date | null;
    agentChainTurns: number;
}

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

export function isAutomationAuthored(row: AuthoredWork) {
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

export function canBeginAgentDrain(rows: AuthoredWork[], currentTurns: number) {
    return !isPureAutomationDrain(rows) || currentTurns < maxAgentChainTurns;
}

export function admitAgentDrain<Row extends AuthoredWork>(
    candidates: readonly Row[],
    lead: Row,
    currentTurns: number,
    select: (lead: Row) => Row[]
) {
    const selected = select(lead);
    if (canBeginAgentDrain(selected, currentTurns)) {
        return { lead, selected } satisfies { lead: Row; selected: Row[] } | null;
    }
    const resetting = candidates.find((row) => !isAutomationAuthored(row));
    if (!resetting) {
        return null;
    }
    const instead = select(resetting);
    return (
        canBeginAgentDrain(instead, currentTurns) ? { lead: resetting, selected: instead } : null
    ) satisfies { lead: Row; selected: Row[] } | null;
}

export async function admitQueuedAgentDrain(
    tx: HausDatabase,
    drain: {
        agentId: string;
        candidates: InboxItemRow[];
        chainTurns: number;
        heldSources: readonly string[];
        lead: InboxItemRow;
    },
    select: (rows: InboxItemRow[], lead: InboxItemRow) => InboxItemRow[]
) {
    const { agentId, candidates, chainTurns, heldSources } = drain;
    const admitted = admitAgentDrain(candidates, drain.lead, chainTurns, (lead) =>
        select(candidates, lead)
    );
    if (admitted || chainTurns < maxAgentChainTurns) {
        return admitted;
    }
    const resetting = await findOldestQueuedChainResetItem(tx, agentId, heldSources);
    if (!resetting || candidates.some((row) => row.id === resetting.id)) {
        return null;
    }
    const widened = [resetting, ...candidates];
    return admitAgentDrain(widened, resetting, chainTurns, (lead) => select(widened, lead));
}

export function nextAgentChain(rows: AuthoredWork[], currentTurns: number, now: Date) {
    if (rows.length === 0) {
        return null;
    }
    return (
        isPureAutomationDrain(rows)
            ? { agentChainAdvancedAt: now, agentChainTurns: currentTurns + 1 }
            : { agentChainAdvancedAt: null, agentChainTurns: 0 }
    ) satisfies AgentChain | null;
}

export async function restartIdleAgentChain(
    tx: HausDatabase,
    agentId: string,
    currentTurns: number,
    now = new Date()
) {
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

export async function isAgentChainHeld(tx: HausDatabase, agentId: string, currentTurns: number) {
    return (
        currentTurns >= maxAgentChainTurns &&
        (await findOldestQueuedChainResetItem(tx, agentId)) === undefined
    );
}

export async function settleAgentChain(
    tx: HausDatabase,
    agentId: string,
    rows: AuthoredWork[],
    currentTurns: number,
    now = new Date()
) {
    const chain = nextAgentChain(rows, currentTurns, now);
    if (!chain) {
        return;
    }
    await tx
        .update(agentDeliveryTable)
        .set({ ...chain, updatedAt: now })
        .where(eq(agentDeliveryTable.agentId, agentId));
}

function isPureAutomationDrain(rows: AuthoredWork[]) {
    return rows.length > 0 && rows.every(isAutomationAuthored);
}

async function findOldestQueuedChainResetItem(
    tx: HausDatabase,
    agentId: string,
    heldSources: readonly string[] = []
) {
    const [row] = await tx
        .select(inboxItemColumns)
        .from(agentInboxTable)
        .where(
            and(
                queuedFor(agentId),
                notLike(agentInboxTable.source, 'agent:%'),
                notInArray(agentInboxTable.source, [...automationInboxSources, ...heldSources]),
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
