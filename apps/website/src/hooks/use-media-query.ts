import * as React from 'react';

export function useMediaQuery(query: string, matchesOnServer = false) {
    const subscribe = React.useCallback(
        (listener: () => void) => {
            const media = window.matchMedia(query);
            media.addEventListener('change', listener);
            return () => media.removeEventListener('change', listener);
        },
        [query]
    );
    return React.useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => matchesOnServer
    );
}
