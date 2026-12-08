import { createLineBreakPattern } from '@haus/api';
import { automationReplyLine } from '../automations/automation-envelope.ts';

export const reminderScriptOutputMaxChars = 30_000;

export interface ReminderScriptOutcome {
    exitCode: number;
    output: string;
    timedOut: boolean;
}

export interface ReminderEnvelopeInput {
    fireId: string;
    nextFireAt: Date | null;
    recoveredAfterFailures?: number;
    reminder: { description: string | null; title: string };
    script?: ReminderScriptOutcome | null;
}

export function reminderEnvelope(input: ReminderEnvelopeInput): string {
    return [
        reminderHeading(input.reminder.title),
        ...descriptionLines(input),
        `fire=${input.fireId}`,
        ...(input.nextFireAt ? [`(next: ${input.nextFireAt.toISOString()})`] : []),
        ...(input.recoveredAfterFailures !== undefined
            ? recoveredLines(input.recoveredAfterFailures)
            : input.script
              ? scriptLines(input.script)
              : []),
        automationReplyLine(input.fireId),
    ].join('\n');
}

function recoveredLines(failureStreak: number): string[] {
    const run = failureStreak === 1 ? 'run' : 'runs';
    return [`🔔 Reminder script recovered, after ${failureStreak} failed ${run}.`];
}

export function reminderHeading(title: string): string {
    return `🔔 Reminder: ${title}`;
}

export function reminderScriptLines(script: ReminderScriptOutcome): string[] | null {
    const lines = scriptLines(script);
    return lines.length > 0 ? lines : null;
}

function scriptLines(script: ReminderScriptOutcome): string[] {
    const output = script.output.trim().slice(0, reminderScriptOutputMaxChars);
    if (!(output || script.timedOut) && script.exitCode === 0) {
        return [];
    }
    const heading = script.timedOut
        ? '🔔 Reminder script timed out.'
        : script.exitCode === 0
          ? '🔔 Reminder script output:'
          : `🔔 Reminder script exited ${script.exitCode}.`;
    return [heading, ...indent(output)];
}

function descriptionLines({ reminder }: ReminderEnvelopeInput): string[] {
    const description = reminder.description?.trim();
    return description && description !== reminder.title.trim() ? indent(description) : [];
}

function indent(output: string): string[] {
    if (output.length === 0) {
        return [];
    }
    return output.split(createLineBreakPattern()).map((line) => `  ${line}`);
}
