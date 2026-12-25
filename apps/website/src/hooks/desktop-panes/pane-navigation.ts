import type { DesktopPaneCommands } from './desktop-panes-context.ts';
import type { OpenGesture } from './open-gesture.ts';
import { opensBeside, type PageLocation, pageKey, type PaneSide } from './panes-model.ts';

export type PaneNavigationPolicy = 'page' | 'shell';

export type PaneNavigationOutcome =
    | { kind: 'goTo' }
    | { kind: 'navigate'; mode: 'push' | 'replace' }
    | { kind: 'newWindow' }
    | { kind: 'open' }
    | { kind: 'openOnRight' }
    | { kind: 'openSettings' };

const openIntentStateKey = 'hausOpenIntent';

export function openIntentState(gesture: OpenGesture) {
    return { [openIntentStateKey]: gesture } satisfies Record<
        typeof openIntentStateKey,
        OpenGesture
    >;
}

export function readOpenIntent(state: unknown) {
    const value =
        typeof state === 'object' && state !== null
            ? (state as Record<string, unknown>)[openIntentStateKey]
            : undefined;
    return value === 'auto' || value === 'newWindow' || value === 'right' ? value : null;
}

export function resolvePaneNavigation(input: {
    from: PageLocation;
    gesture: OpenGesture;
    mode: 'push' | 'replace';
    policy: PaneNavigationPolicy;
    to: PageLocation;
}) {
    if (input.mode === 'replace') {
        return { kind: 'navigate', mode: 'replace' } satisfies PaneNavigationOutcome;
    }
    if (input.gesture !== 'auto') {
        return {
            kind: input.gesture === 'right' ? 'openOnRight' : 'newWindow',
        } satisfies PaneNavigationOutcome;
    }
    if (input.policy === 'shell') {
        return { kind: 'goTo' } satisfies PaneNavigationOutcome;
    }
    if (isSettings(input.to) && !isSettings(input.from)) {
        return { kind: 'openSettings' } satisfies PaneNavigationOutcome;
    }
    const inPlace = !opensBeside(input.to) || pageKey(input.from) === pageKey(input.to);
    return (
        inPlace ? { kind: 'navigate', mode: 'push' } : { kind: 'open' }
    ) satisfies PaneNavigationOutcome;
}

export function openWithGesture(
    panes: Pick<DesktopPaneCommands, 'open' | 'openInNewWindow' | 'openOnRight'>,
    from: PaneSide | null,
    location: PageLocation,
    gesture: OpenGesture
) {
    if (gesture === 'newWindow' && location.kind === 'app') {
        panes.openInNewWindow(location.path);
    } else if (gesture === 'auto') {
        panes.open(from, location);
    } else {
        panes.openOnRight(location);
    }
}

function isSettings(location: PageLocation) {
    return pageKey(location) === 'settings';
}
