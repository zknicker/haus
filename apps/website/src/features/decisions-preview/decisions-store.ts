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

export function openDecisions(all: readonly Decision[]) {
    return all
        .filter((decision) => decision.status === 'open')
        .sort((left, right) => right.priority - left.priority);
}

export function nextOpenAfter(all: readonly Decision[], id: string) {
    const open = openDecisions(all);
    const index = open.findIndex((decision) => decision.id === id);
    return open[index + 1] ?? open.find((decision) => decision.id !== id) ?? null;
}

export const decisionActions = {
    answer(id: string, answer: string) {
        update(id, {
            evidence: `You chose: ${answer}.`,
            progressNote: 'Working · just now',
            status: 'progress',
        });
    },
    markRead(id: string) {
        update(id, { unread: false });
    },
    reopen(id: string) {
        const original = fixtureDecisions.find((decision) => decision.id === id);
        if (original) {
            update(id, { ...original, unread: false });
        }
    },
    skip(id: string) {
        update(id, { progressNote: 'Skipped', status: 'closed' });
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
