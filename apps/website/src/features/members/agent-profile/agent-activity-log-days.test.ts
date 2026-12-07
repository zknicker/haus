import { expect, test } from 'bun:test';
import {
    type ActivityLogEntry,
    readLogDays,
    readOpenOnArrival,
    readPinnedDay,
} from './agent-activity-log-entries.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';

const tiny = { avatarUrl: null, displayName: 'Tiny', id: 'agt_tiny' };
const blippy = { avatarUrl: null, displayName: 'Blippy', id: 'agt_blippy' };

test('the log sorts newest first, groups by local day, and keeps only filtered Agents', () => {
    const today = new Date();
    const at = (daysAgo: number, hour: number) =>
        new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo, hour);
    const days = readLogDays(
        [
            entry('run_old', at(1, 9)),
            entry('run_morning', at(0, 0)),
            entry('run_other', at(0, 0), blippy),
            entry('run_late', at(1, 22)),
            entry('run_new', at(0, 0).getTime() + 60_000),
        ],
        { agentIds: [tiny.id] }
    );
    expect(days.map((day) => day.label)).toEqual(['Today', 'Yesterday']);
    expect(days.map((day) => day.entries.map((item) => item.row.latest.runId))).toEqual([
        ['run_new', 'run_morning'],
        ['run_late', 'run_old'],
    ]);
});

test('consecutive quiet days fold into one stretch before and between loaded activity', () => {
    const now = new Date(2026, 9, 7, 16).getTime();
    const days = readLogDays(
        [
            entry('oct_5', new Date(2026, 9, 5, 22)),
            entry('oct_2', new Date(2026, 9, 2, 10)),
            entry('sep_30', new Date(2026, 8, 30, 10)),
        ],
        { agentIds: [tiny.id] },
        now
    );
    expect(days.map((day) => [day.key, day.label, day.entries.length])).toEqual([
        ['2026-9-7', 'Yesterday – Today', 0],
        ['2026-9-5', 'Oct 5', 1],
        ['2026-9-4', 'Oct 3 – Oct 4', 0],
        ['2026-9-2', 'Oct 2', 1],
        ['2026-9-1', 'Oct 1', 0],
        ['2026-8-30', 'Sep 30', 1],
    ]);
    expect([...readOpenOnArrival(days)]).toEqual(['oct_5']);
});

test('the pinned band reads the newest day with turns until another is chosen', () => {
    const now = new Date(2026, 9, 7, 16).getTime();
    const days = readLogDays(
        [
            entry('oct_5', new Date(2026, 9, 5, 22)),
            entry('oct_2', new Date(2026, 9, 2, 10)),
            entry('sep_30', new Date(2026, 8, 30, 10)),
        ],
        { agentIds: [tiny.id] },
        now
    );
    const read = (key: string | null) => {
        const pinned = readPinnedDay(days, key);
        return [pinned.newer?.label ?? null, pinned.day?.label, pinned.older?.label ?? null];
    };
    expect(read(null)).toEqual([null, 'Oct 5', 'Oct 2']);
    expect(read('2026-9-7')).toEqual([null, 'Oct 5', 'Oct 2']);
    expect(read('2026-9-2')).toEqual(['Oct 5', 'Oct 2', 'Sep 30']);
    expect(read('2026-8-30')).toEqual(['Oct 2', 'Sep 30', null]);
    expect(readPinnedDay(readLogDays([], { agentIds: [tiny.id] }, now), null)).toEqual({
        day: { entries: [], key: '2026-9-7', label: 'Today' },
        newer: null,
        older: null,
    });
});

test('empty and fully filtered logs still show today', () => {
    const now = new Date(2026, 9, 7, 16).getTime();
    for (const entries of [[], [entry('other', new Date(2026, 9, 2, 10), blippy)]]) {
        expect(readLogDays(entries, { agentIds: [tiny.id] }, now)).toEqual([
            { entries: [], key: '2026-9-7', label: 'Today' },
        ]);
    }
});

test('calendar stepping keeps every local day across a daylight saving transition', () => {
    const days = readLogDays(
        [entry('before_dst', new Date(2026, 2, 7, 23))],
        { agentIds: [tiny.id] },
        new Date(2026, 2, 10, 12).getTime()
    );
    expect(days.map((day) => [day.key, day.label])).toEqual([
        ['2026-2-10', 'Mar 8 – Today'],
        ['2026-2-7', 'Mar 7'],
    ]);
    expect(days.map((day) => day.entries.length)).toEqual([0, 1]);
});

function entry(runId: string, startedAt: Date | number, agent: ActivityLogEntry['agent'] = tiny) {
    const iso = new Date(startedAt).toISOString();
    const turn = {
        durationMs: 60_000,
        endedAt: iso,
        events: [],
        failureKind: null,
        kind: 'settled',
        messageCount: 1,
        operationCount: 0,
        operations: [],
        outputProduced: true,
        runId,
        startedAt: iso,
        status: 'completed',
        trigger: null,
    } satisfies AgentActivityTurn;
    return {
        agent,
        row: { count: 1, latest: turn, since: iso },
        title: { kind: 'none' },
    } satisfies ActivityLogEntry;
}
