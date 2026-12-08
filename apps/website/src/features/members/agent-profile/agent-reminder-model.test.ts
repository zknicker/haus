import { expect, test } from 'bun:test';
import type { Reminder, ReminderHistoryEntry } from '@haus/api';
import {
    formatReminderRunDelay,
    formatReminderRunDetail,
    formatReminderRunSummaryLine,
    reminderDescription,
    reminderExecutionOutcome,
    reminderOutcomeBadge,
    reminderWakeRulesLabel,
    resolveReminderDetail,
    scheduledReminders,
    summarizeReminderRuns,
} from './agent-reminder-model.ts';

type ReminderScript = NonNullable<ReminderHistoryEntry['script']>;

function reminder(overrides: Partial<Reminder> & Pick<Reminder, 'id'>) {
    return {
        anchorChatId: 'chat_1',
        anchorMessageId: 'msg_1',
        createdAt: '2026-09-01T00:00:00.000Z',
        description: null,
        failAfter: null,
        fireAt: '2026-09-02T09:00:00.000Z',
        hasScript: false,
        ownerAgentId: 'agent_1',
        ownerHandle: 'cove',
        repeat: null,
        scriptBytes: 0,
        status: 'scheduled',
        timezone: 'UTC',
        title: 'Reminder',
        updatedAt: '2026-09-01T00:00:00.000Z',
        version: 1,
        wakeOnChange: false,
        ...overrides,
    } satisfies Reminder;
}

function execution(overrides: Partial<ReminderHistoryEntry> = {}) {
    return {
        answer: null,
        fireId: 'fire_1',
        firedAt: '2026-09-02T09:00:00.000Z',
        reminderId: 'rem_1',
        repeat: null,
        scheduledFor: '2026-09-02T09:00:00.000Z',
        script: null,
        title: 'Reminder',
        ...overrides,
    } satisfies ReminderHistoryEntry;
}

function outcomeOf(exitCode: number | null, outcome: ReminderScript['outcome'], timedOut = false) {
    return reminderExecutionOutcome(
        execution({ script: { durationMs: null, exitCode, outcome, timedOut } })
    );
}

test('the schedule keeps upcoming reminders in Server order without touching the snapshot', () => {
    const rows = [
        reminder({ id: 'r_fired', status: 'fired' }),
        reminder({ fireAt: '2026-09-02T09:00:00.000Z', id: 'r_soon' }),
        reminder({ id: 'r_canceled', status: 'canceled' }),
        reminder({ fireAt: '2026-09-09T09:00:00.000Z', id: 'r_later' }),
    ];
    expect(scheduledReminders(rows).map((row) => row.id)).toEqual(['r_soon', 'r_later']);
    expect(rows.map((row) => row.id)).toEqual(['r_fired', 'r_soon', 'r_canceled', 'r_later']);
    expect(resolveReminderDetail('r_later', rows)?.id).toBe('r_later');
    expect([resolveReminderDetail('r_gone', rows), resolveReminderDetail(null, rows)]).toEqual([
        null,
        null,
    ]);
});

test('an execution reports its script outcome, else whether it was answered', () => {
    expect([
        outcomeOf(null, null),
        outcomeOf(1, null, true),
        outcomeOf(1, 'failed'),
        outcomeOf(0, 'unchanged'),
        outcomeOf(0, 'recovered'),
        outcomeOf(0, 'woke'),
        outcomeOf(1, 'woke'),
    ]).toEqual([
        { color: 'default', kind: 'script', label: 'Not reported' },
        { color: 'default', kind: 'script', label: 'Not reported' },
        { color: 'warning', kind: 'script', label: 'Failing' },
        { color: 'default', kind: 'script', label: 'Unchanged' },
        { color: 'success', kind: 'script', label: 'Recovered' },
        { color: 'success', kind: 'script', label: 'Woke' },
        { color: 'warning', kind: 'script', label: 'Woke · failing' },
    ]);
    const answer = { chatId: 'chat_1', messageId: 'msg_2' };
    expect([
        reminderExecutionOutcome(
            execution({
                answer,
                script: { durationMs: null, exitCode: 0, outcome: 'woke', timedOut: false },
            })
        ),
        reminderExecutionOutcome(execution({ answer })),
        reminderExecutionOutcome(execution()),
    ]).toEqual([
        { color: 'success', kind: 'script', label: 'Woke' },
        null,
        { kind: 'note', label: 'No answer' },
    ]);
    expect([
        reminderOutcomeBadge('quiet'),
        reminderOutcomeBadge('not_reported'),
        reminderOutcomeBadge(null),
    ]).toEqual([
        { color: 'default', label: 'Quiet' },
        { color: 'default', label: 'Not reported' },
        { color: 'default', label: 'Not reported' },
    ]);
});

test('a scheduled row names its description and wake rules only when they add something', () => {
    expect([
        reminderDescription(
            reminder({ description: 'Check advertising and adjust bids', id: 'r1', title: 'Ads' })
        ),
        reminderDescription(reminder({ description: 'Reminder', id: 'r2' })),
        reminderDescription(reminder({ id: 'r3' })),
    ]).toEqual(['Check advertising and adjust bids', null, null]);
    expect([
        reminderWakeRulesLabel(reminder({ id: 'r1' })),
        reminderWakeRulesLabel(reminder({ id: 'r2', wakeOnChange: true })),
        reminderWakeRulesLabel(reminder({ failAfter: 3, id: 'r3' })),
        reminderWakeRulesLabel(reminder({ failAfter: 3, id: 'r4', wakeOnChange: true })),
    ]).toEqual([
        null,
        'Wakes on change',
        'Wakes after 3 failures',
        'Wakes on change · Wakes after 3 failures',
    ]);
});

test('a run states its delay when meaningfully late, and its duration, exit code, and wake tokens', () => {
    expect(
        [
            '2026-09-02T09:00:30.000Z',
            '2026-09-02T09:05:00.000Z',
            '2026-09-02T12:00:00.000Z',
            '2026-09-05T09:00:00.000Z',
        ].map((firedAt) =>
            formatReminderRunDelay({ firedAt, scheduledFor: '2026-09-02T09:00:00.000Z' })
        )
    ).toEqual([null, '5m late', '3h late', '3d late']);
    expect([
        formatReminderRunDetail({ durationMs: 842, outcome: 'woke', scriptExitCode: 0 }),
        formatReminderRunDetail({
            durationMs: 1010,
            outcome: 'woke',
            scriptExitCode: 0,
            wakeTotalTokens: 12_345,
        }),
        formatReminderRunDetail({ durationMs: null, outcome: 'woke', scriptExitCode: null }),
        formatReminderRunDetail({
            durationMs: 50,
            outcome: 'quiet',
            scriptExitCode: null,
            wakeTotalTokens: 0,
        }),
    ]).toEqual(['0.8s · exit 0', '1.0s · exit 0 · 12,345 tokens', null, '0.1s']);
});

test('run history counts each outcome once, totals wake tokens, and leads with the latest', () => {
    expect(
        summarizeReminderRuns([
            { outcome: 'woke', wakeTotalTokens: 100 },
            { outcome: 'woke', wakeTotalTokens: 50 },
            { outcome: 'failed', wakeTotalTokens: null },
            { outcome: 'recovered', wakeTotalTokens: 30 },
            { outcome: null, wakeTotalTokens: null },
        ])
    ).toEqual({
        counts: { failed: 1, not_reported: 1, quiet: 0, recovered: 1, unchanged: 0, woke: 2 },
        tokens: 180,
    });
    expect([
        formatReminderRunSummaryLine([
            { outcome: 'unchanged', wakeTotalTokens: null },
            { outcome: 'woke', wakeTotalTokens: 40 },
        ]),
        formatReminderRunSummaryLine([]),
    ]).toEqual([
        'Last run: Unchanged · 1 woke, 0 failed, 0 recovered, 1 unchanged, 0 quiet, 0 not reported · 40 tokens on wakes',
        null,
    ]);
});
