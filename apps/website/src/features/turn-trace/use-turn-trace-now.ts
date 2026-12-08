import * as React from 'react';

const tickMs = 1000;

export function useTurnTraceNow(isRunning: boolean): number {
    const [now, setNow] = React.useState(() => Date.now());

    React.useEffect(() => {
        if (!isRunning) {
            return;
        }
        setNow(Date.now());
        const interval = window.setInterval(() => setNow(Date.now()), tickMs);
        return () => window.clearInterval(interval);
    }, [isRunning]);

    return now;
}
