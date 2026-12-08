import * as React from 'react';

export interface ViewShown {
    isShown: () => boolean;
    subscribe: (listener: () => void) => () => void;
}

const alwaysShown: ViewShown = {
    isShown: () => true,
    subscribe: () => () => undefined,
};

export const ViewShownContext = React.createContext<ViewShown>(alwaysShown);

export function useViewShown(): ViewShown {
    return React.use(ViewShownContext);
}

export function useViewShownChange(onChange: (shown: boolean) => void) {
    const viewShown = useViewShown();
    const handleChange = React.useEffectEvent(() => onChange(viewShown.isShown()));
    React.useEffect(() => viewShown.subscribe(handleChange), [viewShown]);
}

export interface ViewShownSource extends ViewShown {
    notify: (shown: boolean) => void;
    set: (shown: boolean) => void;
}

export function createViewShownSource(initial: boolean): ViewShownSource {
    let shown = initial;
    let notified = initial;
    const listeners = new Set<() => void>();
    return {
        isShown: () => shown,
        notify(next) {
            if (notified === next) {
                return;
            }
            notified = next;
            for (const listener of listeners) {
                listener();
            }
        },
        set(next) {
            shown = next;
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
