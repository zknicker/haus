import { focusManager } from '@tanstack/react-query';
import { getDesktopBridge } from './desktop-bridge.ts';

interface FocusSources {
    document: Pick<Document, 'addEventListener' | 'removeEventListener'>;
    onWindowFocusChanged?: (listener: (focused: boolean) => void) => () => void;
    schedule?: (run: () => void, delayMs: number) => () => void;
    target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
    visibility: () => DocumentVisibilityState;
}

export const focusReturnDelayMs = 500;

export function installQueryFocusSources(sources: FocusSources = browserFocusSources()) {
    const schedule = sources.schedule ?? scheduleTimeout;
    focusManager.setEventListener((setFocused) => {
        let cancelReturn: (() => void) | null = null;
        const returned = () => {
            cancelReturn ??= schedule(() => {
                cancelReturn = null;
                setFocused(false);
                setFocused(true);
            }, focusReturnDelayMs);
        };
        const hidden = () => {
            cancelReturn?.();
            cancelReturn = null;
            setFocused(false);
        };
        const onVisibility = () => (sources.visibility() === 'visible' ? returned() : hidden());
        const onNative = (focused: boolean) => {
            if (focused) {
                returned();
            }
        };
        sources.document.addEventListener('visibilitychange', onVisibility);
        sources.target.addEventListener('focus', returned);
        const stopNative = sources.onWindowFocusChanged?.(onNative);
        return () => {
            cancelReturn?.();
            sources.document.removeEventListener('visibilitychange', onVisibility);
            sources.target.removeEventListener('focus', returned);
            stopNative?.();
        };
    });
    return () => focusManager.setEventListener(defaultFocusListener);
}

function browserFocusSources() {
    const bridge = getDesktopBridge();
    return {
        document,
        onWindowFocusChanged: bridge?.onWindowFocusChanged
            ? (listener) => bridge.onWindowFocusChanged?.(listener) ?? (() => undefined)
            : undefined,
        target: window,
        visibility: () => document.visibilityState,
    } satisfies FocusSources;
}

function scheduleTimeout(run: () => void, delayMs: number) {
    const handle = setTimeout(run, delayMs);
    return () => clearTimeout(handle);
}

function defaultFocusListener(setFocused: (focused?: boolean) => void) {
    if (typeof window === 'undefined') {
        return;
    }
    const onVisibility = () => setFocused();
    window.addEventListener('visibilitychange', onVisibility, false);
    return () => window.removeEventListener('visibilitychange', onVisibility);
}
