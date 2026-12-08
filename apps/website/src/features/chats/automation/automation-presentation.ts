import type { MessageCause, MessageCauseLive } from '@haus/api';
import { formatRelativeTime } from '../../../lib/format.ts';

export function automationStatusChip(status: MessageCauseLive['status']): {
    color: 'accent' | 'default' | 'success';
    label: string;
} {
    switch (status) {
        case 'armed':
            return { color: 'success', label: 'Armed' };
        case 'scheduled':
            return { color: 'accent', label: 'Scheduled' };
        case 'fired':
            return { color: 'default', label: 'Fired' };
        case 'canceled':
            return { color: 'default', label: 'Canceled' };
        default:
            return { color: 'default', label: 'Disabled' };
    }
}

export function messageCauseDescription(cause: Pick<MessageCause, 'description' | 'title'>) {
    const description = cause.description?.trim();
    return description && description !== cause.title.trim() ? description : null;
}

export function messageCauseInstruction(cause: MessageCause) {
    const instruction = cause.live?.instruction?.trim();
    return instruction && instruction !== messageCauseDescription(cause) ? instruction : null;
}

export function messageCauseHoverFacts(cause: MessageCause, now = Date.now()): string[] {
    if (!cause.live) {
        return ['Archived', `Fired ${formatRelativeTime(cause.firedAt, now)}`];
    }

    const facts = [
        automationStatusChip(cause.live.status).label,
        cause.live.lastFiredAt
            ? `Last fired ${formatRelativeTime(cause.live.lastFiredAt, now)}`
            : 'Never fired',
    ];

    if (cause.kind === 'trigger') {
        const count = cause.live.fireCount;
        facts.push(`${count} ${count === 1 ? 'fire' : 'fires'}`);
    }

    return facts;
}

export function messageCauseArchivedNote(cause: MessageCause): string | null {
    if (cause.live) {
        return null;
    }

    return cause.kind === 'reminder'
        ? 'This reminder has been archived.'
        : 'This trigger has been archived.';
}

export function messageCauseAttributionNote(cause: MessageCause): string | null {
    return cause.attribution === 'inferred'
        ? 'Attributed by Haus, not named by the Captain.'
        : null;
}
