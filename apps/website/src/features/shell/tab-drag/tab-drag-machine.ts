import {
    type BandLayout,
    isDragActivated,
    type Point,
    resolveSlot,
    type Slot,
    shouldDetach,
} from './tab-drag-geometry.ts';

export type TabDragOwner = 'pointer' | 'relay';
export type TabDragOutcome = 'cancel' | 'drop';

interface Grabbed {
    grab: Point;
    origin: Slot;
    tabIds: readonly string[];
}

interface Riding extends Grabbed {
    owner: TabDragOwner;
    pointer: Point;
    readopted: boolean;
    slot: Slot;
}

export type TabDragState =
    | { phase: 'idle' }
    | ({ phase: 'pressed'; start: Point } & Grabbed)
    | ({ phase: 'attached' } & Riding)
    | ({ phase: 'detaching'; pendingEnd: TabDragOutcome | null } & Riding)
    | ({ phase: 'detached' } & Grabbed);

export type TabDragEvent =
    | ({ kind: 'press'; point: Point } & Grabbed)
    | { draggedWidth: number; kind: 'move'; layout: BandLayout | null; point: Point }
    | { kind: 'release' }
    | { kind: 'cancel' }
    | { keepsTab: boolean; kind: 'detached' }
    | { kind: 'detach-refused' }
    | { grab: Point; kind: 'attach'; point: Point; slot: Slot; tabIds: readonly string[] }
    | { kind: 'withdrawn' };

export type TabDragEffect =
    | { kind: 'start'; tabIds: readonly string[] }
    | { kind: 'detach'; tabIds: readonly string[] }
    | { kind: 'commit'; slot: Slot; tabIds: readonly string[] }
    | { kind: 'release-tab'; tabIds: readonly string[] }
    | { kind: 'end'; outcome: TabDragOutcome }
    | { kind: 'cleanup' };

export interface TabDragStep {
    effects: TabDragEffect[];
    state: TabDragState;
}

export const idleTabDrag: TabDragState = { phase: 'idle' };

export function stepTabDrag(state: TabDragState, event: TabDragEvent) {
    switch (event.kind) {
        case 'press':
            return (
                state.phase === 'idle'
                    ? done({ ...grabbed(event), phase: 'pressed', start: event.point })
                    : done(state)
            ) satisfies TabDragStep;
        case 'move':
            return move(state, event);
        case 'release':
            return end(state, 'drop');
        case 'cancel':
            return end(state, 'cancel');
        case 'detached':
            return detached(state, event.keepsTab);
        case 'detach-refused':
            return refused(state);
        case 'attach':
            return attach(state, event);
        case 'withdrawn':
            return (
                state.phase === 'idle' ? done(state) : done(idleTabDrag, cleanupOf(state))
            ) satisfies TabDragStep;
    }
}

const move: (state: TabDragState, event: Extract<TabDragEvent, { kind: 'move' }>) => TabDragStep = (
    state,
    event
) => {
    if (state.phase === 'pressed') {
        if (!isDragActivated(state.start, event.point)) {
            return done(state);
        }
        const attached: TabDragState = {
            ...grabbed(state),
            owner: 'pointer',
            phase: 'attached',
            pointer: event.point,
            readopted: false,
            slot: state.origin,
        };
        const next = move(attached, event);
        return {
            effects: [{ kind: 'start', tabIds: state.tabIds }, ...next.effects],
            state: next.state,
        } satisfies TabDragStep;
    }
    if (state.phase !== 'attached') {
        return done(state);
    }
    const { layout, point } = event;
    if (layout && shouldDetach(point, layout)) {
        return done({ ...state, pendingEnd: null, phase: 'detaching', pointer: point }, [
            { kind: 'detach', tabIds: state.tabIds },
        ]);
    }
    const slot = layout
        ? resolveSlot(layout, {
              draggedIds: state.tabIds,
              draggedWidth: event.draggedWidth,
              grabX: state.grab.x,
              pointer: point,
          })
        : null;
    return done({ ...state, pointer: point, slot: slot ?? state.slot });
};

function end(state: TabDragState, outcome: TabDragOutcome) {
    switch (state.phase) {
        case 'idle':
            return done(state);
        case 'pressed':
            return done(idleTabDrag);
        case 'attached': {
            if (state.owner === 'relay') {
                return done(idleTabDrag, [
                    { kind: 'commit', slot: state.slot, tabIds: state.tabIds },
                ]);
            }
            const slot = outcome === 'drop' ? state.slot : state.readopted ? state.origin : null;
            return done(idleTabDrag, [
                ...(slot ? [{ kind: 'commit' as const, slot, tabIds: state.tabIds }] : []),
                { kind: 'end', outcome },
                { kind: 'cleanup' },
            ]);
        }
        case 'detaching':
            return done({ ...state, pendingEnd: state.pendingEnd ?? outcome });
        case 'detached':
            return done(idleTabDrag, [{ kind: 'end', outcome }, { kind: 'cleanup' }]);
    }
}

function detached(state: TabDragState, keepsTab: boolean) {
    if (state.phase !== 'detaching') {
        return done(state);
    }
    const release: TabDragEffect[] = keepsTab
        ? []
        : [{ kind: 'release-tab', tabIds: state.tabIds }];
    if (state.owner === 'relay') {
        return done(idleTabDrag, release);
    }
    if (state.pendingEnd) {
        return done(idleTabDrag, [
            ...release,
            { kind: 'end', outcome: state.pendingEnd },
            { kind: 'cleanup' },
        ]);
    }
    return done({ ...grabbed(state), phase: 'detached' }, release);
}

function refused(state: TabDragState) {
    if (state.phase !== 'detaching') {
        return done(state);
    }
    const { pendingEnd, ...riding } = state;
    const attached: TabDragState = { ...riding, phase: 'attached' };
    return (pendingEnd ? end(attached, pendingEnd) : done(attached)) satisfies TabDragStep;
}

function attach(state: TabDragState, event: Extract<TabDragEvent, { kind: 'attach' }>) {
    const riding = {
        grab: event.grab,
        pointer: event.point,
        slot: event.slot,
        tabIds: event.tabIds,
    };
    if (state.phase === 'detached' && sameTabs(state.tabIds, event.tabIds)) {
        return done({
            ...riding,
            origin: state.origin,
            owner: 'pointer',
            phase: 'attached',
            readopted: true,
        });
    }
    if (state.phase === 'idle') {
        return done({
            ...riding,
            origin: event.slot,
            owner: 'relay',
            phase: 'attached',
            readopted: false,
        });
    }
    return done(state);
}

function grabbed(value: Grabbed) {
    return { grab: value.grab, origin: value.origin, tabIds: value.tabIds } satisfies Grabbed;
}

function sameTabs(a: readonly string[], b: readonly string[]) {
    return a.length === b.length && a.every((id, index) => b[index] === id);
}

function cleanupOf(state: TabDragState) {
    const owned =
        state.phase === 'detached' ||
        ((state.phase === 'attached' || state.phase === 'detaching') && state.owner === 'pointer');
    return (owned ? [{ kind: 'cleanup' }] : []) satisfies TabDragEffect[];
}

function done(state: TabDragState, effects: TabDragEffect[] = []) {
    return { effects, state } satisfies TabDragStep;
}
