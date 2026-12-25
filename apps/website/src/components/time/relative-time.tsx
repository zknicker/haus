import * as React from 'react';
import { formatRelativeTime } from '../../lib/format.ts';

export function useRelativeNow(intervalMs: number | null = 30_000) {
    const [clock] = React.useState(createClock);
    const subscribe = React.useCallback(
        (listener: () => void) => clock.run(intervalMs, listener),
        [clock, intervalMs]
    );
    return React.useSyncExternalStore(subscribe, clock.read, clock.read);
}

function createClock() {
    let now = Date.now();
    return {
        read: () => now,
        run(intervalMs: number | null, listener: () => void) {
            if (intervalMs === null) {
                return () => undefined;
            }
            const tick = () => {
                now = Date.now();
                listener();
            };
            if (Date.now() - now >= intervalMs) {
                tick();
            }
            const interval = window.setInterval(tick, intervalMs);
            return () => window.clearInterval(interval);
        },
    };
}

export function RelativeTime({
    fallback,
    value,
}: {
    fallback?: string;
    value: null | string | undefined;
}) {
    const now = useRelativeNow();

    return <>{value ? formatRelativeTime(value, now) : (fallback ?? 'unknown')}</>;
}
