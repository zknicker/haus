import type { DesktopTabCommands } from './desktop-tabs-context.ts';
import type { TabLocation } from './desktop-tabs-model.ts';
import { tabPageKey } from './desktop-tabs-model.ts';
import type { OpenGesture } from './tab-open-gesture.ts';

export type TabNavigationPolicy = 'page' | 'shell';

export type TabNavigationOutcome =
    | { kind: 'navigate'; mode: 'push' | 'replace' }
    | { kind: 'goTo' }
    | { kind: 'open' }
    | { background: boolean; kind: 'openTab' };

export const tabIntentStateKey = 'hausTabIntent';

export function tabIntentState(gesture: OpenGesture) {
    return { [tabIntentStateKey]: gesture } satisfies Record<typeof tabIntentStateKey, OpenGesture>;
}

export const tabStayStateKey = 'hausTabStay';

export function tabStayState() {
    return { [tabStayStateKey]: true } satisfies Record<typeof tabStayStateKey, true>;
}

export function readTabStay(state: unknown) {
    return (
        typeof state === 'object' &&
        state !== null &&
        (state as Record<string, unknown>)[tabStayStateKey] === true
    );
}

export function readTabIntent(state: unknown) {
    if (state && typeof state === 'object' && tabIntentStateKey in state) {
        const value = (state as Record<string, unknown>)[tabIntentStateKey];
        if (value === 'newTab' || value === 'backgroundTab' || value === 'auto') {
            return value;
        }
    }
    return null;
}

export function resolveTabNavigation(input: {
    from: TabLocation;
    gesture: OpenGesture;
    mode: 'push' | 'replace';
    policy: TabNavigationPolicy;
    stay?: boolean;
    to: TabLocation;
}) {
    if (input.mode === 'replace') {
        return { kind: 'navigate', mode: 'replace' } satisfies TabNavigationOutcome;
    }
    if (input.gesture !== 'auto') {
        return {
            background: input.gesture === 'backgroundTab',
            kind: 'openTab',
        } satisfies TabNavigationOutcome;
    }
    if (input.policy === 'shell') {
        return { kind: 'goTo' } satisfies TabNavigationOutcome;
    }
    return (
        input.stay || tabPageKey(input.from) === tabPageKey(input.to)
            ? { kind: 'navigate', mode: 'push' }
            : { kind: 'open' }
    ) satisfies TabNavigationOutcome;
}

export function openWithGesture(
    tabs: Pick<DesktopTabCommands, 'open' | 'openTab'>,
    fromTabId: string | null,
    location: TabLocation,
    gesture: OpenGesture
) {
    if (gesture === 'auto') {
        tabs.open(fromTabId, location);
    } else {
        tabs.openTab(fromTabId, location, { background: gesture === 'backgroundTab' });
    }
}
