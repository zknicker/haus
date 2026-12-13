import { createAgentApiClient } from '../agent-api-client.ts';
import type { SubCommand } from '../subcommand.ts';
import type { ReminderDeps } from './agent-reminder-view.ts';
import {
    runReminderSchedule,
    runReminderList,
    runReminderSnooze,
    runReminderUpdate,
    runReminderCancel,
} from './agent-reminder.ts';
import { reminderAnchorFlags } from './reminder-anchor.ts';
import { reminderCommandIdFlag } from './reminder-command-id.ts';
import { scheduleTimingFlags, updateTimingFlags } from './reminder-schedule-time.ts';
import { descriptionHelp, idFlag, reminderTimezoneFlag, titleHelp } from './reminder-timezone.ts';
import {
    failAfterFlag,
    noWakeOnChangeFlag,
    runReminderLog,
    wakeOnChangeFlag,
} from './reminder-wake-rules.ts';

export const REMINDER_SUBCOMMANDS: SubCommand[] = [
    {
        examples: [
            'haus reminder schedule --title "CI Check" --description "check if CI finished and update the claim" --delay-seconds 1800 --message-id 1a2b3c4d',
            'haus reminder schedule --title "Deploy Check" --description "confirm the backfill finished, then archive the Task" --delay-seconds 3600 --target task:k3mq7xta',
            'haus reminder schedule --title "Monday Advertising Review" --description "check advertising and flag campaigns that need bid adjustments" --repeat weekly:mon@09:00 --timezone America/New_York --message-id 1a2b3c4d',
            "haus reminder schedule --title 'Nightly Export Watch' --delay-seconds 3600 --repeat every:1h --message-id 1a2b3c4d --script 'check-export --quiet-when-ok'",
            "haus reminder schedule --title 'Disk Watchdog' --repeat every:15m --message-id 1a2b3c4d --script 'check-disk.sh' --wake-on-change --fail-after 3",
        ],
        flags: [
            reminderCommandIdFlag,
            reminderTimezoneFlag,
            { description: titleHelp, name: '--title', valueName: '<label>' },
            { description: descriptionHelp, name: '--description', valueName: '<text>' },
            ...scheduleTimingFlags,
            ...reminderAnchorFlags,
            {
                description:
                    'Local script at fire time: empty output = quiet tick, output wakes you',
                name: '--script',
                valueName: '<command>',
            },
            wakeOnChangeFlag,
            failAfterFlag,
        ],
        name: 'schedule',
        notes: [
            'On a Task (--target task:<shortId>) a reminder is one-time only and wakes you on that Task; recurring reminders belong on a Channel.',
        ],
        positionals: [],
        run: (args) => runReminderSchedule(args, defaultDeps()),
        summary: 'Schedule an author-owned wake signal anchored to a message or a Task',
        usage: 'haus reminder schedule --title <label> [--description <text>] (--delay-seconds <n> | --fire-at <iso>) [--repeat <cadence>] [--timezone <iana>] (--message-id <id> | --target task:<KEY-n>) [--script <command>] [--wake-on-change] [--fail-after <n>]',
    },
    {
        examples: ['haus reminder list', 'haus reminder list --status scheduled'],
        flags: [
            {
                description: 'Filter: scheduled, fired, canceled (comma-separated)',
                name: '--status',
                valueName: '<statuses>',
            },
        ],
        name: 'list',
        positionals: [],
        run: (args) => runReminderList(args, defaultDeps()),
        summary: 'List your reminders',
        usage: 'haus reminder list [--status scheduled,fired,canceled]',
    },
    {
        examples: ['haus reminder snooze --id rem_1a2b3c4d5e6f --by 2h'],
        flags: [
            idFlag,
            { description: 'Push later by 30m, 2h, or 1d', name: '--by', valueName: '<duration>' },
        ],
        name: 'snooze',
        positionals: [],
        run: (args) => runReminderSnooze(args, defaultDeps()),
        summary: 'Push a reminder later instead of stacking duplicates',
        usage: 'haus reminder snooze --id <id> --by <30m|2h|1d>',
    },
    {
        examples: [
            'haus reminder update --id rem_1a2b3c4d5e6f --title "CI Check" --description "check CI and update claim #3"',
            'haus reminder update --id rem_1a2b3c4d5e6f --fail-after 3',
            'haus reminder update --id rem_1a2b3c4d5e6f --fail-after none',
            'haus reminder update --id rem_1a2b3c4d5e6f --no-wake-on-change',
        ],
        flags: [
            idFlag,
            reminderTimezoneFlag,
            { description: titleHelp, name: '--title', valueName: '<label>' },
            {
                description: `${descriptionHelp}, or "none" to remove it`,
                name: '--description',
                valueName: '<text>',
            },
            ...updateTimingFlags,
            {
                description: 'New script, or "none" to remove it',
                name: '--script',
                valueName: '<command>',
            },
            wakeOnChangeFlag,
            noWakeOnChangeFlag,
            {
                ...failAfterFlag,
                description: `${failAfterFlag.description}, or "none" to disable it`,
            },
        ],
        name: 'update',
        positionals: [],
        run: (args) => runReminderUpdate(args, defaultDeps()),
        summary:
            'Change one thing about a reminder: its label, time, cadence, script, or wake rules',
        usage: 'haus reminder update --id <id> (--title <label> [--description <text>] | --description <text> | --fire-at <iso> | --repeat <cadence> [--timezone <iana>] | --script <command> | --wake-on-change | --no-wake-on-change | --fail-after <n|none>)',
    },
    {
        examples: ['haus reminder cancel --id rem_1a2b3c4d5e6f'],
        flags: [idFlag],
        name: 'cancel',
        positionals: [],
        run: (args) => runReminderCancel(args, defaultDeps()),
        summary: 'Cancel a reminder that is truly no longer needed',
        usage: 'haus reminder cancel --id <id>',
    },
    {
        examples: ['haus reminder log', 'haus reminder log --id rem_1a2b3c4d5e6f --limit 20'],
        flags: [
            idFlag,
            { description: 'Max runs to show (default 50)', name: '--limit', valueName: '<n>' },
        ],
        name: 'log',
        positionals: [],
        run: (args) => runReminderLog(args, defaultDeps()),
        summary: 'Read fire history, including quiet script ticks',
        usage: 'haus reminder log [--id <id>] [--limit <n>]',
    },
];

function defaultDeps() {
    return {
        client: createAgentApiClient(),
        write: (text) => process.stdout.write(text),
    } satisfies ReminderDeps;
}
