import * as React from 'react';
import { formatRelativeTime } from '../../lib/format.ts';

export function useRelativeNow(intervalMs: number | null = 30_000) {
    const [now, setNow] = React.useState(() => Date.now());

    React.useEffect(() => {
        if (intervalMs === null) {
            return;
        }
        const startedAt = Date.now();
        setNow((current) => (startedAt - current >= intervalMs ? startedAt : current));
        const interval = window.setInterval(() => {
            setNow(Date.now());
        }, intervalMs);

        return () => {
            window.clearInterval(interval);
        };
    }, [intervalMs]);

    return now;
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
