import * as React from 'react';
import type { TraceBarKind } from '../../turn-trace/turn-trace-grid.tsx';
import type { TurnTraceStatus } from '../../turn-trace/turn-trace-tool-model.ts';

const maxInFlight = 3;

export class JournalQueue {
    private readonly admitted = new Set<string>();
    private readonly inFlight = new Set<string>();
    private readonly listeners = new Set<() => void>();
    private readonly waiting: string[] = [];

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    isAdmitted(runId: string): boolean {
        return this.admitted.has(runId);
    }

    request(runId: string) {
        if (this.admitted.has(runId) || this.waiting.includes(runId)) {
            return;
        }
        this.waiting.push(runId);
        this.pump();
    }

    settle(runId: string) {
        if (this.inFlight.delete(runId)) {
            this.pump();
        }
    }

    private pump() {
        let changed = false;
        while (this.inFlight.size < maxInFlight && this.waiting.length > 0) {
            const next = this.waiting.shift() as string;
            this.admitted.add(next);
            this.inFlight.add(next);
            changed = true;
        }
        if (changed) {
            for (const listener of this.listeners) {
                listener();
            }
        }
    }
}

export interface LinkedSpan {
    readonly start: number;
    readonly width: number;
}

export interface LinkedHover {
    readonly runId: string;
    readonly source: 'overview' | 'row';
    readonly span: LinkedSpan | null;
}

export class LinkedHoverStore {
    private current: LinkedHover | null = null;
    private readonly listeners = new Set<() => void>();

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    get = () => this.current;

    set(next: LinkedHover | null) {
        const same =
            next?.runId === this.current?.runId &&
            next?.source === this.current?.source &&
            next?.span?.start === this.current?.span?.start &&
            next?.span?.width === this.current?.span?.width;
        if (same) {
            return;
        }
        this.current = next;
        for (const listener of this.listeners) {
            listener();
        }
    }
}

export interface StepMark {
    readonly kind: TraceBarKind;
    readonly start: number;
    readonly status: TurnTraceStatus;
    readonly width: number;
}

export class StepMarksStore {
    private readonly journal = new Map<string, readonly StepMark[]>();
    private readonly outline = new Map<string, readonly StepMark[]>();
    private readonly keys = new Map<string, string>();
    private readonly listeners = new Set<() => void>();

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    get = (runId: string) => this.journal.get(runId) ?? this.outline.get(runId) ?? null;

    set(runId: string, marks: readonly StepMark[]) {
        this.write(this.journal, 'journal', runId, marks);
    }

    setOutline(runId: string, marks: readonly StepMark[]) {
        this.write(this.outline, 'outline', runId, marks);
    }

    private write(
        target: Map<string, readonly StepMark[]>,
        source: 'journal' | 'outline',
        runId: string,
        marks: readonly StepMark[]
    ) {
        const key = JSON.stringify(marks);
        if (this.keys.get(`${source}:${runId}`) === key) {
            return;
        }
        this.keys.set(`${source}:${runId}`, key);
        target.set(runId, marks);
        for (const listener of this.listeners) {
            listener();
        }
    }
}

export interface ActivityLogStores {
    readonly hover: LinkedHoverStore;
    readonly marks: StepMarksStore;
    readonly queue: JournalQueue;
    readonly reveal: (runId: string) => void;
}

export const ActivityLogStoresContext = React.createContext<ActivityLogStores | null>(null);

export function useActivityLogStores(): ActivityLogStores {
    const stores = React.use(ActivityLogStoresContext);
    if (!stores) {
        throw new Error('Activity log stores are missing.');
    }
    return stores;
}

export function useLinkedHover(): LinkedHover | null {
    const { hover } = useActivityLogStores();
    return React.useSyncExternalStore(hover.subscribe, hover.get);
}

export function useIsLinkedFromOverview(runId: string): boolean {
    const { hover } = useActivityLogStores();
    return React.useSyncExternalStore(hover.subscribe, () => {
        const current = hover.get();
        return current?.source === 'overview' && current.runId === runId;
    });
}

export function useStepMarks(runId: string): readonly StepMark[] | null {
    const { marks } = useActivityLogStores();
    return React.useSyncExternalStore(marks.subscribe, () => marks.get(runId));
}

export function useJournalAdmission(runId: string, isOpen: boolean): boolean {
    const { queue } = useActivityLogStores();
    React.useEffect(() => {
        if (isOpen) {
            queue.request(runId);
        }
    }, [isOpen, queue, runId]);
    return React.useSyncExternalStore(queue.subscribe, () => queue.isAdmitted(runId));
}
