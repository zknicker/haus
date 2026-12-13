import type { Reminder, ReminderHistoryEntry, ReminderRunOutcome } from '@haus/api';

export function scheduledReminders(reminders: readonly Reminder[]) {
    return reminders.filter((reminder) => reminder.status === 'scheduled');
}

export function resolveReminderDetail(reminderId: string | null, scheduled: readonly Reminder[]) {
    return (
        reminderId ? (scheduled.find((reminder) => reminder.id === reminderId) ?? null) : null
    ) satisfies Reminder | null;
}

export function reminderDescription(reminder: Pick<Reminder, 'description' | 'title'>) {
    const description = reminder.description?.trim();
    return description && description !== reminder.title.trim() ? description : null;
}

export function formatReminderTime(value: string, timeZone: string) {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
    }).format(new Date(value));
}

export function formatReminderRunDelay(run: { firedAt: string; scheduledFor: string }) {
    const minutes = Math.floor((Date.parse(run.firedAt) - Date.parse(run.scheduledFor)) / 60_000);
    if (minutes < 2) {
        return null;
    }
    if (minutes < 60) {
        return `${minutes}m late`;
    }
    const hours = Math.floor(minutes / 60);
    return hours < 48 ? `${hours}h late` : `${Math.floor(hours / 24)}d late`;
}

export type ReminderExecutionOutcome =
    | { color: 'danger' | 'default' | 'success' | 'warning'; kind: 'script'; label: string }
    | { kind: 'note'; label: string }
    | null;

export function reminderExecutionOutcome(entry: Pick<ReminderHistoryEntry, 'answer' | 'script'>) {
    if (entry.script) {
        const badge = reminderOutcomeBadge(entry.script.outcome, {
            scriptExitCode: entry.script.exitCode,
        });
        return { ...badge, kind: 'script' } satisfies ReminderExecutionOutcome;
    }
    return (
        entry.answer ? null : { kind: 'note', label: 'No answer' }
    ) satisfies ReminderExecutionOutcome;
}

export function reminderOutcomeBadge(
    outcome: ReminderRunOutcome | null,
    context: { scriptExitCode?: number | null } = {}
) {
    switch (outcome) {
        case 'failed':
            return { color: 'warning', label: 'Failing' } satisfies {
                color: 'danger' | 'default' | 'success' | 'warning';
                label: string;
            };
        case 'quiet':
            return { color: 'default', label: 'Quiet' } satisfies {
                color: 'danger' | 'default' | 'success' | 'warning';
                label: string;
            };
        case 'recovered':
            return { color: 'success', label: 'Recovered' } satisfies {
                color: 'danger' | 'default' | 'success' | 'warning';
                label: string;
            };
        case 'unchanged':
            return { color: 'default', label: 'Unchanged' } satisfies {
                color: 'danger' | 'default' | 'success' | 'warning';
                label: string;
            };
        case 'woke':
            return (
                context.scriptExitCode != null && context.scriptExitCode !== 0
                    ? { color: 'warning', label: 'Woke · failing' }
                    : { color: 'success', label: 'Woke' }
            ) satisfies { color: 'danger' | 'default' | 'success' | 'warning'; label: string };
        default:
            return { color: 'default', label: 'Not reported' } satisfies {
                color: 'danger' | 'default' | 'success' | 'warning';
                label: string;
            };
    }
}

export function reminderWakeRulesLabel(reminder: Pick<Reminder, 'failAfter' | 'wakeOnChange'>) {
    const rules = [
        reminder.wakeOnChange ? 'Wakes on change' : null,
        reminder.failAfter ? `Wakes after ${reminder.failAfter} failures` : null,
    ].filter((rule): rule is string => rule !== null);
    return rules.length > 0 ? rules.join(' · ') : null;
}

export interface ReminderRunLike {
    durationMs?: number | null;
    outcome: ReminderRunOutcome | null;
    scriptExitCode?: number | null;
    wakeTotalTokens?: number | null;
}

export function formatReminderTokenCount(value: number) {
    return new Intl.NumberFormat().format(value);
}

export function formatReminderRunDuration(durationMs: number) {
    return `${(durationMs / 1000).toFixed(1)}s`;
}

export function formatReminderRunDetail(run: ReminderRunLike) {
    const parts = [
        run.durationMs != null ? formatReminderRunDuration(run.durationMs) : null,
        run.scriptExitCode != null ? `exit ${run.scriptExitCode}` : null,
        run.wakeTotalTokens ? `${formatReminderTokenCount(run.wakeTotalTokens)} tokens` : null,
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join(' · ') : null;
}

export function summarizeReminderRuns(runs: readonly ReminderRunLike[]) {
    const counts: Record<ReminderRunOutcome, number> = {
        failed: 0,
        not_reported: 0,
        quiet: 0,
        recovered: 0,
        unchanged: 0,
        woke: 0,
    };
    let tokens = 0;
    for (const run of runs) {
        const outcome = run.outcome ?? 'not_reported';
        counts[outcome] += 1;
        tokens += run.wakeTotalTokens ?? 0;
    }
    return { counts, tokens };
}

export function formatReminderRunSummaryLine(runs: readonly ReminderRunLike[]) {
    if (runs.length === 0) {
        return null;
    }
    const latest = reminderOutcomeBadge(runs[0].outcome, {
        scriptExitCode: runs[0].scriptExitCode,
    });
    const { counts, tokens } = summarizeReminderRuns(runs);
    const totals = `${counts.woke} woke, ${counts.failed} failed, ${counts.recovered} recovered, ${counts.unchanged} unchanged, ${counts.quiet} quiet, ${counts.not_reported} not reported`;
    const tokenNote = tokens > 0 ? ` · ${formatReminderTokenCount(tokens)} tokens on wakes` : '';
    return `Last run: ${latest.label} · ${totals}${tokenNote}`;
}
