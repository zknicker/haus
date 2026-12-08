import * as React from 'react';

export type HausSessionRefresh = () => Promise<boolean>;

export const HausSessionRefreshContext = React.createContext<HausSessionRefresh>(async () => true);

export function useHausSessionRefresh(): HausSessionRefresh {
    return React.use(HausSessionRefreshContext);
}

export function singleFlightSessionRefresh(refresh: HausSessionRefresh): HausSessionRefresh {
    let inFlight: Promise<boolean> | null = null;
    return () => {
        inFlight ??= refresh().finally(() => {
            inFlight = null;
        });
        return inFlight;
    };
}
