import type { AgentTurnTrigger, Chat } from '@haus/api';
import { messagePreviewLine } from '../../chats/message-preview-line.ts';
import { chatPlace } from '../../servers/chat/chat-place.ts';
import type { RecentActivityRow } from './recent-activity-rows.ts';

export type TurnRowTitle =
    | { readonly kind: 'none' }
    | { readonly kind: 'pending'; readonly place: string | null }
    | { readonly kind: 'text'; readonly place: string | null; readonly text: string };

export function resolveTurnRowTitle(
    trigger: AgentTurnTrigger | null,
    chats: ReadonlyMap<string, Pick<Chat, 'kind' | 'name'>>
) {
    if (!trigger || trigger.kind === 'private') {
        return { kind: 'none' } satisfies TurnRowTitle;
    }
    if (trigger.kind === 'subagent') {
        return { kind: 'text', place: null, text: 'Sub-agent finished' } satisfies TurnRowTitle;
    }
    if (trigger.kind === 'memory_tidy') {
        return {
            kind: 'text',
            place: null,
            text: trigger.summary ? `Tidied memory · ${trigger.summary}` : 'Tidying memory',
        } satisfies TurnRowTitle;
    }
    if (trigger.kind === 'issue') {
        return {
            kind: 'text',
            place: null,
            text: `${trigger.code} · ${trigger.title}`,
        } satisfies TurnRowTitle;
    }
    if (trigger.kind === 'message' || trigger.kind === 'claim') {
        const { preview } = trigger;
        if (!preview) {
            return { kind: 'none' } satisfies TurnRowTitle;
        }
        const text =
            messagePreviewLine(preview.content) ||
            (preview.attachmentCount > 0 ? 'Attachment' : '');
        return (
            text ? { kind: 'text', place: placeOf(trigger.chatId, chats), text } : { kind: 'none' }
        ) satisfies TurnRowTitle;
    }
    if (isWorkTrigger(trigger)) {
        return {
            kind: 'text',
            place: placeOf(trigger.chatId, chats),
            text: workTitles[trigger.kind],
        } satisfies TurnRowTitle;
    }
    return { kind: 'none' } satisfies TurnRowTitle;
}

export function turnTriggerPlace(
    trigger: AgentTurnTrigger | null,
    chats: ReadonlyMap<string, Pick<Chat, 'kind' | 'name'>>
) {
    if (!trigger || !('chatId' in trigger) || typeof trigger.chatId !== 'string') {
        return null;
    }
    return placeOf(trigger.chatId, chats);
}

export function turnChatActionLabel(place: string, agentName: string) {
    return place === dmPlace ? `View in DM with ${agentName}` : `View in ${place}`;
}

const dmPlace = chatPlace({ kind: 'dm', name: null });

export type TurnRowStatus =
    | { readonly kind: 'failed' | 'interrupted'; readonly count: number }
    | { readonly kind: 'working' }
    | null;

export function getTurnRowStatus(row: RecentActivityRow) {
    const turn = row.latest;
    if (turn.kind === 'active') {
        return { kind: 'working' } satisfies TurnRowStatus;
    }
    return (
        turn.status === 'completed' ? null : { count: row.count, kind: turn.status }
    ) satisfies TurnRowStatus;
}

export interface TurnDayGroup {
    readonly key: string;
    readonly label: string;
    readonly rows: readonly RecentActivityRow[];
}

export function groupTurnRowsByDay(rows: readonly RecentActivityRow[], now = Date.now()) {
    const groups: { key: string; label: string; rows: RecentActivityRow[] }[] = [];
    for (const row of rows) {
        const date = new Date(row.latest.startedAt);
        const key = localDayKey(date);
        const last = groups.at(-1);
        if (last?.key === key) {
            last.rows.push(row);
        } else {
            groups.push({ key, label: formatDayLabel(date, now), rows: [row] });
        }
    }
    return groups;
}

export function formatTurnDuration(durationMs: number) {
    if (!Number.isFinite(durationMs)) {
        return '—';
    }
    if (durationMs < 1000) {
        return '<1s';
    }
    const seconds = Math.round(durationMs / 1000);
    if (seconds < 60) {
        return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        return joinUnits(minutes, 'm', seconds % 60, 's');
    }
    return joinUnits(Math.floor(minutes / 60), 'h', minutes % 60, 'm');
}

function joinUnits(major: number, majorUnit: string, minor: number, minorUnit: string) {
    return minor === 0 ? `${major}${majorUnit}` : `${major}${majorUnit} ${minor}${minorUnit}`;
}

export function localDayKey(date: Date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatDayLabel(date: Date, now: number) {
    const today = new Date(now);
    if (localDayKey(date) === localDayKey(today)) {
        return 'Today';
    }
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (localDayKey(date) === localDayKey(yesterday)) {
        return 'Yesterday';
    }
    return date.toLocaleDateString([], {
        day: 'numeric',
        month: 'short',
        ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
    });
}

const workTitles: Record<
    'greeting' | 'onboarding' | 'pull_request' | 'reminder' | 'trigger',
    string
> = {
    pull_request: 'Pull request',
    greeting: 'Greeting',
    onboarding: 'Onboarding',
    reminder: 'Reminder',
    trigger: 'Trigger',
};

type WorkTrigger = Extract<AgentTurnTrigger, { kind: keyof typeof workTitles }>;

function isWorkTrigger(trigger: AgentTurnTrigger): trigger is WorkTrigger {
    return Object.hasOwn(workTitles, trigger.kind);
}

function placeOf(chatId: string, chats: ReadonlyMap<string, Pick<Chat, 'kind' | 'name'>>) {
    const chat = chats.get(chatId);
    return chat ? chatPlace(chat) : null;
}
