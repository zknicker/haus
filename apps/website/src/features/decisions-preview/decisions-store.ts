import * as React from 'react';
import { type Decision, decisions as fixtureDecisions } from './decisions.fixture.ts';

let current: readonly Decision[] = fixtureDecisions;
let startedCount = 0;
const listeners = new Set<() => void>();

export function useDecisions() {
    return React.useSyncExternalStore(subscribe, read);
}

export function useOpenDecisionCount() {
    return useDecisions().filter((decision) => decision.status === 'open').length;
}

export function useStartedDecisions() {
    const all = useDecisions();
    return React.useMemo(
        () =>
            all
                .filter((decision) => decision.status === 'started')
                .sort((left, right) => (right.startedOrder ?? 0) - (left.startedOrder ?? 0)),
        [all]
    );
}

export const decisionActions = {
    reopen(id: string) {
        update(id, { answer: undefined, startedOrder: undefined, status: 'open' });
    },
    skip(id: string) {
        update(id, { status: 'skipped' });
    },
    snooze(id: string) {
        update(id, { status: 'snoozed' });
    },
    start(id: string, answer: string) {
        startedCount += 1;
        update(id, { answer, startedOrder: startedCount, status: 'started' });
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
