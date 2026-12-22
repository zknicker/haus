import type { DecisionAnswer, OpenDecision } from '@haus/api';
import * as React from 'react';
import { useAnswerDecision } from '../../hooks/decisions/use-answer-decision.ts';
import { useOpenDecisions } from '../../hooks/decisions/use-open-decisions.ts';
import { useInlineFailure } from '../../lib/use-inline-failure.ts';
import { decisionAnswerFailureCopy } from './decision-copy.ts';

export type InboxOutcome = { answer: string; kind: 'answered' } | { kind: 'closed' };

export interface InboxDecision {
    entry: OpenDecision;
    feedback: string | null;
    outcome: InboxOutcome | null;
}

export function useInboxDecisions(serverId: string) {
    const open = useOpenDecisions(serverId).data;
    const send = useAnswerDecision(serverId);
    const { fail } = useInlineFailure();
    const sent = React.useRef(new Set<string>());
    const [visited, setVisited] = React.useState<ReadonlyMap<string, Visit>>(new Map());
    const [feedback, setFeedback] = React.useState<ReadonlyMap<string, string>>(new Map());

    const decisions = open ? mergeInboxDecisions(open, visited, feedback) : undefined;

    const answer = (entry: OpenDecision, value: DecisionAnswer) => {
        const { decision } = entry;
        const label = value.kind === 'option' ? decision.options[value.optionIndex] : value.text;
        if (label === undefined || sent.current.has(decision.id)) {
            return false;
        }
        sent.current.add(decision.id);
        const settle = (outcome: InboxOutcome | null) =>
            setVisited((current) => withEntry(current, decision.id, outcome && { entry, outcome }));
        settle({ answer: label, kind: 'answered' });
        setFeedback((current) => withEntry(current, decision.id, null));
        void send(decision, value).then((failure) => {
            if (failure === null) {
                return;
            }
            if (failure !== 'closed') {
                sent.current.delete(decision.id);
            }
            settle(failure === 'closed' ? { kind: 'closed' } : null);
            setFeedback((current) =>
                withEntry(current, decision.id, decisionAnswerFailureCopy[failure])
            );
            fail(new Error(decisionAnswerFailureCopy[failure]));
        });
        return true;
    };

    return { answer, decisions };
}

interface Visit {
    entry: OpenDecision;
    outcome: InboxOutcome;
}

export function mergeInboxDecisions(
    open: readonly OpenDecision[],
    visited: ReadonlyMap<string, Visit>,
    feedback: ReadonlyMap<string, string>
) {
    const byId = new Map<string, InboxDecision>();
    for (const entry of open) {
        byId.set(entry.decision.id, {
            entry,
            feedback: feedback.get(entry.decision.id) ?? null,
            outcome: visited.get(entry.decision.id)?.outcome ?? null,
        });
    }
    for (const [id, visit] of visited) {
        if (!byId.has(id)) {
            byId.set(id, { ...visit, feedback: feedback.get(id) ?? null });
        }
    }
    return [...byId.values()].sort(
        (left, right) =>
            left.entry.decision.createdAt.localeCompare(right.entry.decision.createdAt) ||
            left.entry.decision.id.localeCompare(right.entry.decision.id)
    );
}

function withEntry<T>(map: ReadonlyMap<string, T>, id: string, value: T | null) {
    const next = new Map(map);
    if (value === null) {
        next.delete(id);
    } else {
        next.set(id, value);
    }
    return next;
}
