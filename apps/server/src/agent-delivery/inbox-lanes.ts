import { chatlessInboxSources } from '@haus/api';

export const concreteInboxSources = [
    'pull_request',
    'trigger',
    'trigger_problem',
    'image_generation_failed',
    'agent_rename',
    'delivery_problem',
    'reminder',
    'claim_assignment',
    'subagent',
    'issue_assignment',
    'issue_event',
    'crew_finish',
    'drive_conflict',
    'process_exit',
    'memory_tidy',
    'turn_cut',
] as const;

export function isConcreteInboxSource(source: string) {
    return (concreteInboxSources as readonly string[]).includes(source);
}

export const bodilessInboxSources = [
    'greeting',
    'pull_request',
    'trigger_problem',
    'image_generation_failed',
    'agent_rename',
    'delivery_problem',
    ...chatlessInboxSources,
] as const;

export const noticelessInboxSources = ['greeting', ...chatlessInboxSources] as const;

export function isNoticelessInboxSource(source: string) {
    return (noticelessInboxSources as readonly string[]).includes(source);
}

export function chatOf(row: { chatId: string | null; dedupeKey: string }) {
    if (row.chatId === null) {
        throw new Error(`Inbox item ${row.dedupeKey} has no Chat.`);
    }
    return row.chatId;
}
