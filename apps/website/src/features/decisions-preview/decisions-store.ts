import * as React from 'react';
import { type Decision, decisions as fixtureDecisions } from './decisions.fixture.ts';

let current: readonly Decision[] = fixtureDecisions;
const listeners = new Set<() => void>();

export function useDecisions() {
    return React.useSyncExternalStore(subscribe, read);
}

export function useOpenDecisionCount() {
    return useDecisions().filter((decision) => decision.status === 'open').length;
}

export const decisionActions = {
    answer(id: string, answer: string) {
        update(id, { answer, status: 'answered' });
    },
    skip(id: string, reason: string) {
        update(id, { skipReason: reason, status: 'skipped' });
    },
    snooze(id: string) {
        update(id, { status: 'snoozed' });
    },
};

function update(id: string, patch: Partial<Decision>) {
    current = current.map((decision) =>
        decision.id === id ? { ...decision, ...patch } : decision
    );
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function read() {
    return current;
}
