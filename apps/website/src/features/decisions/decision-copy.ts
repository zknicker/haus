import type { Decision, DecisionSource } from '@haus/api';
import type { DecisionAnswerFailure } from '../../hooks/decisions/use-answer-decision.ts';

export type ClosedDecision = Exclude<Decision, { status: 'open' }>;

export function optionKey(index: number) {
    return String(index + 1);
}

export const decisionAnswerFailureCopy: Record<DecisionAnswerFailure, string> = {
    closed: 'This Decision closed before your answer went through.',
    denied: 'Only the person this Decision asks can answer it.',
    failed: 'Your answer didn’t send. Try again.',
    gone: 'This Decision no longer exists.',
    invalid: 'That option isn’t one of this Decision’s options.',
};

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

export function closedDecisionOutcome(
    decision: ClosedDecision,
    names: { addressee: string; asker: string; freeAnswer?: string }
) {
    switch (decision.status) {
        case 'answered':
            return {
                answer:
                    (decision.answerOptionIndex === null
                        ? names.freeAnswer
                        : decision.options[decision.answerOptionIndex]) ?? null,
                byline: `Answered by ${names.addressee}`,
            };
        case 'withdrawn':
            return { answer: null, byline: `Withdrawn by ${names.asker}` };
        case 'closed':
            return {
                answer: null,
                byline: `Closed: ${closeReasonText(decision.closeReason, names)}`,
            };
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
