import type { AgentExecutionOutline, AgentExecutionOutlineStep } from '@haus/api';
import type { TraceBarKind } from '../../turn-trace/turn-trace-grid.tsx';
import { traceStepKind, traceToolKind } from '../../turn-trace/turn-trace-kind.ts';
import type { TurnTraceStep } from '../../turn-trace/turn-trace-step-types.ts';
import type { TurnTraceStatus } from '../../turn-trace/turn-trace-tool-model.ts';
import type { TimelineStatus } from './agent-activity-log-overview-model.ts';
import type { StepMark } from './agent-activity-log-stores.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';
import { formatDayLabel, localDayKey, type TurnRowTitle } from './agent-turn-row-model.ts';
import { collapseRecentActivity, type RecentActivityRow } from './recent-activity-rows.ts';
import { useAgentsTurnRowTitles } from './use-turn-row-titles.ts';

export interface ActivityLogAgent {
    readonly avatarUrl: string | null;
    readonly displayName: string;
    readonly id: string;
}

export interface ActivityLogEntry {
    readonly agent: ActivityLogAgent;
    readonly row: RecentActivityRow;
    readonly title: TurnRowTitle;
}

export interface ActivityLogFilter {
    readonly agentIds: readonly string[];
}

export interface ActivityLogDay {
    readonly entries: readonly ActivityLogEntry[];
    readonly key: string;
    readonly label: string;
}

export interface PinnedLogDay {
    readonly day: ActivityLogDay | null;
    readonly newer: ActivityLogDay | null;
    readonly older: ActivityLogDay | null;
}

export function readPinnedDay(days: readonly ActivityLogDay[], key: string | null) {
    const active = days.filter((day) => day.entries.length > 0);
    if (active.length === 0) {
        return { day: days[0] ?? null, newer: null, older: null } satisfies PinnedLogDay;
    }
    const found = active.findIndex((day) => day.key === key);
    const index = found === -1 ? 0 : found;
    return {
        day: active[index] ?? null,
        newer: active[index - 1] ?? null,
        older: active[index + 1] ?? null,
    } satisfies PinnedLogDay;
}

export function readLogDays(
    entries: readonly ActivityLogEntry[],
    filter: ActivityLogFilter,
    now = Date.now()
) {
    const days: ActivityLogDay[] = [];
    let quiet: { key: string; newest: string; oldest: string } | null = null;
    for (const day of readCalendarDays(entries, filter, now)) {
        if (day.entries.length > 0) {
            if (quiet) {
                days.push(readQuietStretch(quiet));
                quiet = null;
            }
            days.push(day);
        } else if (quiet) {
            quiet.oldest = day.label;
        } else {
            quiet = { key: day.key, newest: day.label, oldest: day.label };
        }
    }
    if (quiet) {
        days.push(readQuietStretch(quiet));
    }
    return days;
}

export function readOpenOnArrival(days: readonly ActivityLogDay[]) {
    const entries = days.flatMap((day) => day.entries);
    return new Set(
        entries
            .filter((entry, index) => index === 0 || entry.row.latest.kind === 'active')
            .map((entry) => entry.row.latest.runId)
    );
}

export function timelineStatus(turn: AgentActivityTurn) {
    return (turn.kind === 'active' ? 'working' : turn.status) satisfies TimelineStatus;
}

export function readStepMarks(steps: readonly TurnTraceStep[], axisMs: number) {
    if (axisMs <= 0) {
        return [] satisfies StepMark[];
    }
    return steps.flatMap((step) => {
        if (step.kind === 'event') {
            return [] satisfies StepMark[];
        }
        const status = 'status' in step ? step.status : 'completed';
        const kind = traceStepKind(step);
        if (!kind) {
            return [] satisfies StepMark[];
        }
        return [
            {
                kind,
                start: Math.min(1, step.timing.offsetMs / axisMs),
                status,
                width: Math.min(1, (step.timing.durationMs ?? 0) / axisMs),
            },
        ] satisfies StepMark[];
    });
}

export function readOutlineMarks(outline: AgentExecutionOutline, turnMs: number) {
    const axisMs = Math.max(outline.durationMs, turnMs);
    if (axisMs <= 0) {
        return [] satisfies StepMark[];
    }
    return outline.steps
        .filter((step) => step.depth === 0)
        .map((step) => ({
            kind: readOutlineKind(step),
            start: Math.min(1, step.startOffsetMs / axisMs),
            status: readOutlineStatus(step),
            width: Math.min(1, (step.durationMs ?? 0) / axisMs),
        }));
}

function readOutlineKind(step: AgentExecutionOutlineStep) {
    switch (step.kind) {
        case 'bookkeeping':
            return 'haus' satisfies TraceBarKind;
        case 'reasoning':
            return 'thinking' satisfies TraceBarKind;
        case 'subagent':
            return 'subagent' satisfies TraceBarKind;
        case 'tool':
            return (step.toolKind ? traceToolKind(step.toolKind) : 'tool') satisfies TraceBarKind;
    }
}

function readOutlineStatus(step: AgentExecutionOutlineStep) {
    const status: TurnTraceStatus =
        step.status === 'completed' && (step.subagent?.failedToolCount ?? 0) > 0
            ? 'warning'
            : step.status;
    return status;
}

export interface ActivityLogAgentTurns {
    readonly agent: ActivityLogAgent;
    readonly turns: readonly AgentActivityTurn[];
}

export function useLogEntries(serverId: string, groups: readonly ActivityLogAgentTurns[]) {
    const rows = groups.flatMap(({ agent, turns }) =>
        collapseRecentActivity(turns, Number.POSITIVE_INFINITY).map((row) => ({ agent, row }))
    );
    const titleOf = useAgentsTurnRowTitles(
        serverId,
        rows.map(({ agent, row }) => ({ agentId: agent.id, turn: row.latest }))
    );
    return rows.map(({ agent, row }) => ({ agent, row, title: titleOf(row.latest) }));
}

function readQuietStretch({
    key,
    newest,
    oldest,
}: {
    key: string;
    newest: string;
    oldest: string;
}) {
    return {
        entries: [],
        key,
        label: newest === oldest ? newest : `${oldest} – ${newest}`,
    } satisfies ActivityLogDay;
}

function readCalendarDays(
    entries: readonly ActivityLogEntry[],
    filter: ActivityLogFilter,
    now: number
) {
    const shown = entries
        .filter((entry) => filter.agentIds.includes(entry.agent.id))
        .sort(
            (left, right) =>
                Date.parse(right.row.latest.startedAt) - Date.parse(left.row.latest.startedAt)
        );
    const byDay = new Map<string, ActivityLogEntry[]>();
    for (const entry of shown) {
        const key = localDayKey(new Date(entry.row.latest.startedAt));
        const dayEntries = byDay.get(key) ?? [];
        dayEntries.push(entry);
        byDay.set(key, dayEntries);
    }
    const oldest = shown.at(-1);
    const end = new Date(oldest ? oldest.row.latest.startedAt : now);
    end.setHours(0, 0, 0, 0);
    const newest = shown[0];
    const cursor = new Date(newest ? Math.max(now, Date.parse(newest.row.latest.startedAt)) : now);
    cursor.setHours(0, 0, 0, 0);
    const days: ActivityLogDay[] = [];
    while (cursor >= end) {
        const key = localDayKey(cursor);
        days.push({ entries: byDay.get(key) ?? [], key, label: formatDayLabel(cursor, now) });
        cursor.setDate(cursor.getDate() - 1);
    }
    return days;
}
