import type { Decision, DecisionSource } from '@haus/api';

export type ClosedDecision = Exclude<Decision, { status: 'open' }>;

export function optionLetter(index: number) {
    return String.fromCharCode(65 + index);
}

export function closedDecisionText(
    decision: ClosedDecision,
    names: { addressee: string; asker: string; freeAnswer?: string }
) {
    switch (decision.status) {
        case 'answered': {
            const answer =
                decision.answerOptionIndex === null
                    ? names.freeAnswer
                    : decision.options[decision.answerOptionIndex];
            return answer
                ? `${names.addressee} answered: ${answer}`
                : `${names.addressee} answered`;
        }
        case 'withdrawn':
            return `Withdrawn by ${names.asker}`;
        case 'closed':
            return `Closed: ${closeReasonText(decision.closeReason, names)}`;
    }
}

function closeReasonText(
    reason: Extract<Decision, { status: 'closed' }>['closeReason'],
    names: { addressee: string; asker: string }
) {
    switch (reason) {
        case 'addressee_left':
            return `${names.addressee} left`;
        case 'asker_retired':
            return `${names.asker} was retired`;
        case 'source_closed':
            return 'the chat was archived';
    }
}

export function decisionDueText(dueAt: string | null, now = new Date()) {
    if (!dueAt) {
        return null;
    }
    const due = new Date(dueAt);
    if (due.getTime() <= now.getTime()) {
        return { past: true, text: 'Past due' };
    }
    if (due.toDateString() === now.toDateString()) {
        return { past: false, text: due.getHours() >= 17 ? 'Due tonight' : 'Due today' };
    }
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (due.toDateString() === tomorrow.toDateString()) {
        return { past: false, text: 'Due tomorrow' };
    }
    return {
        past: false,
        text: `Due ${due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`,
    };
}

export function decisionSourceText(source: DecisionSource, askerName: string) {
    switch (source.kind) {
        case 'channel':
            return `${askerName} · #${source.name}`;
        case 'captain':
            return askerName;
        case 'task':
            return `${askerName} · ${source.name}`;
    }
}
