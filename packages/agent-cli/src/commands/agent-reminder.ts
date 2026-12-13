import { randomUUID } from 'node:crypto';
import type * as z from 'zod';
import type { AgentApiRequester } from '../agent-api-client.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import {
    describeReminder,
    normalizeClearable,
    type ReminderDeps,
    readReminderForMutation,
    reminderListSchema,
    reminderSingleSchema,
    requireFlag,
} from './agent-reminder-view.ts';
import { reminderAnchor, withTaskReminderStep } from './reminder-anchor.ts';
import { isCalendarRepeat } from './reminder-cadence-label.ts';
import { scheduleCommandId } from './reminder-command-id.ts';
import { absoluteReminderFireAt, reminderScheduleTime } from './reminder-schedule-time.ts';
import {
    confirmUpdateTimezone,
    scheduleTimezone,
    verifyScheduledTimezone,
} from './reminder-timezone.ts';
import {
    normalizeFailAfter,
    parseFailAfter,
    requireScriptForWakeRules,
    resolveWakeOnChangeUpdate,
} from './reminder-wake-rules.ts';

export async function runReminderSchedule(args: ParsedArgs, deps: ReminderDeps) {
    const title = args.values['--title'];
    if (!title) {
        throw new AgentCliError(
            'INVALID_ARG',
            'Provide --title with a short label, like "Monday Advertising Review".',
            { nextAction: 'Put the full instruction in --description.' }
        );
    }
    const anchor = reminderAnchor(args);
    requireScriptForWakeRules(args);
    const wakeOnChange = args.flags['--wake-on-change'] === true;
    const failAfter = parseFailAfter(args.values['--fail-after']);
    const commandId = scheduleCommandId(args);
    const fireAt = reminderScheduleTime(args);
    const timezone = await scheduleTimezone(args, deps.client);
    const response = await requestReminderMutation(
        deps,
        '/api/agent/reminders/schedule',
        {
            body: {
                commandId: commandId ?? `cli-${randomUUID()}`,
                description: args.values['--description'],
                ...(failAfter !== undefined ? { failAfter } : {}),
                ...(fireAt ? { fireAt } : {}),
                ...anchor,
                repeat: args.values['--repeat'],
                script: args.values['--script'],
                title,
                ...(timezone ? { timezone } : {}),
                ...(wakeOnChange ? { wakeOnChange } : {}),
            },
            method: 'POST',
        },
        reminderSingleSchema
    );
    verifyScheduledTimezone(timezone, response.reminder);
    deps.write(
        `${response.replayed ? 'Already applied; current state: ' : ''}${describeReminder(response.reminder)}${response.reminder.status === 'scheduled' ? `\nSnooze or cancel later: haus reminder snooze --id ${response.reminder.id} --by 2h` : ''}\n`
    );
    return 0;
}

export async function runReminderList(args: ParsedArgs, deps: ReminderDeps) {
    const status = args.values['--status'];
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await deps.client.request(`/api/agent/reminders${query}`, reminderListSchema, {
        method: 'GET',
    });
    if (response.reminders.length === 0) {
        deps.write(
            'No reminders. Schedule follow-up work with haus reminder schedule when progress depends on future state.\n'
        );
        return 0;
    }
    deps.write(`${response.reminders.map((row) => describeReminder(row)).join('\n')}\n`);
    return 0;
}

export async function runReminderSnooze(args: ParsedArgs, deps: ReminderDeps) {
    const current = await readReminderForMutation(deps, requireFlag(args, '--id'));
    const response = await requestReminderMutation(
        deps,
        '/api/agent/reminders/snooze',
        {
            body: {
                by: requireFlag(args, '--by'),
                commandId: `cli-${randomUUID()}`,
                expectedVersion: current.version,
                id: current.id,
            },
            method: 'POST',
        },
        reminderSingleSchema
    );
    deps.write(
        `Snoozed. ${response.replayed ? 'Already applied; current state: ' : ''}${describeReminder(response.reminder)}\n`
    );
    return 0;
}

export async function runReminderUpdate(args: ParsedArgs, deps: ReminderDeps) {
    const id = requireFlag(args, '--id');
    const wakeOnChange = resolveWakeOnChangeUpdate(args);
    const fields = {
        description: normalizeClearable(args.values['--description']),
        failAfter: normalizeFailAfter(args.values['--fail-after']),
        fireAt: args.values['--fire-at']
            ? absoluteReminderFireAt(args.values['--fire-at'])
            : undefined,
        repeat: normalizeClearable(args.values['--repeat']),
        script: normalizeClearable(args.values['--script']),
        title: args.values['--title'],
        wakeOnChange,
    };
    const provided = [
        fields.title ?? fields.description,
        fields.fireAt,
        fields.repeat,
        fields.script,
        fields.failAfter,
        fields.wakeOnChange,
    ];
    if (provided.filter((value) => value !== undefined).length !== 1) {
        throw new AgentCliError(
            'INVALID_ARG',
            'Update one thing: --title and/or --description, --fire-at, --repeat, --script, --wake-on-change, or --fail-after.'
        );
    }
    const current = await readReminderForMutation(deps, id);
    confirmUpdateTimezone(args, current, fields.repeat);
    const response = await requestReminderMutation(
        deps,
        '/api/agent/reminders/update',
        {
            body: {
                commandId: `cli-${randomUUID()}`,
                expectedVersion: current.version,
                id,
                ...fields,
            },
            method: 'POST',
        },
        reminderSingleSchema
    );
    if (isCalendarRepeat(fields.repeat)) {
        verifyScheduledTimezone(current.timezone, response.reminder);
    }
    deps.write(
        `Updated. ${response.replayed ? 'Already applied; current state: ' : ''}${describeReminder(response.reminder)}\n`
    );
    return 0;
}

export async function runReminderCancel(args: ParsedArgs, deps: ReminderDeps) {
    const current = await readReminderForMutation(deps, requireFlag(args, '--id'));
    const response = await requestReminderMutation(
        deps,
        '/api/agent/reminders/cancel',
        {
            body: {
                commandId: `cli-${randomUUID()}`,
                expectedVersion: current.version,
                id: current.id,
            },
            method: 'POST',
        },
        reminderSingleSchema
    );
    deps.write(
        `${response.replayed ? `Already applied; current state: ${describeReminder(response.reminder)}` : `Canceled reminder ${response.reminder.id} ("${response.reminder.title}").`}\n`
    );
    return 0;
}

async function requestReminderMutation<T>(
    deps: ReminderDeps,
    route: string,
    input: Parameters<AgentApiRequester['request']>[2],
    schema: z.ZodType<T>
) {
    try {
        return await deps.client.request(route, schema, input);
    } catch (cause) {
        if (!(cause instanceof AgentCliError) || cause.code !== 'SERVER_5XX') {
            throw withTaskReminderStep(cause);
        }
        return await deps.client.request(route, schema, input);
    }
}
