import * as React from 'react';

export function useLeaving(place: string, onLeave: (left: string) => void) {
    const latest = React.useRef(onLeave);
    React.useLayoutEffect(() => {
        latest.current = onLeave;
    });
    React.useLayoutEffect(() => () => latest.current(place), [place]);
}
