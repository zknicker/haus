import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLatestCallback } from '../use-latest-callback.ts';
import {
    appHistorySteps,
    historyStepsFromKey,
    historyStepsKey,
    noHistorySteps,
    pathFromUrl,
} from './history-steps.ts';

export function useWebHistory() {
    const navigate = useNavigate();
    const key = React.useSyncExternalStore(subscribe, readSteps, () =>
        historyStepsKey(noHistorySteps)
    );
    const step = useLatestCallback((delta: number) => navigate(delta));
    return React.useMemo(() => {
        const steps = historyStepsFromKey(key);
        return {
            back: () => step(-1),
            canGoBack: steps.back,
            canGoForward: steps.forward,
            forward: () => step(1),
        };
    }, [key, step]);
}

function readSteps() {
    const navigation = getNavigation();
    const current = navigation?.currentEntry;
    if (!(navigation && current)) {
        const index = (globalThis.history?.state as { idx?: number } | null)?.idx ?? 0;
        return historyStepsKey({ back: index > 0, forward: false });
    }
    const paths = navigation.entries().map((entry) => pathFromUrl(entry.url));
    return historyStepsKey(appHistorySteps(paths, current.index));
}

interface NavigationHistoryEntryLike {
    index: number;
    url: string | null;
}

interface NavigationLike extends EventTarget {
    currentEntry: NavigationHistoryEntryLike | null;
    entries(): NavigationHistoryEntryLike[];
}

function getNavigation() {
    return (globalThis as { navigation?: NavigationLike }).navigation;
}

function subscribe(onChange: () => void) {
    const navigation = getNavigation();
    if (navigation) {
        navigation.addEventListener('currententrychange', onChange);
        return () => navigation.removeEventListener('currententrychange', onChange);
    }
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
}
