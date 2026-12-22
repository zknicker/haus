import * as React from 'react';

type ModuleState<TModule> =
    | { status: 'loading' }
    | { module: TModule; status: 'ready' }
    | { error: unknown; status: 'failed' };

export type LoadedModule<TModule> = ReturnType<typeof loadedModule<TModule>>;

export function loadedModule<TModule>(load: () => Promise<TModule>) {
    const listeners = new Set<() => void>();
    let pending: Promise<TModule> | undefined;
    let state: ModuleState<TModule> = { status: 'loading' };

    const settle = (next: ModuleState<TModule>) => {
        state = next;
        for (const listener of listeners) {
            listener();
        }
    };
    const request = () => {
        if (!pending) {
            state = { status: 'loading' };
            pending = load().then(
                (module) => {
                    settle({ module, status: 'ready' });
                    return module;
                },
                (error: unknown) => {
                    pending = undefined;
                    settle({ error, status: 'failed' });
                    throw error;
                }
            );
        }
        return pending;
    };

    return Object.assign(request, {
        preload: () => void request().catch(() => undefined),
        state: () => state,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
        },
    });
}

export function useLoadedModule<TModule>(source: LoadedModule<TModule>) {
    React.useState(source.preload);
    const state = React.useSyncExternalStore(source.subscribe, source.state);
    if (state.status === 'failed') {
        throw state.error;
    }
    return state.status === 'ready' ? state.module : undefined;
}
