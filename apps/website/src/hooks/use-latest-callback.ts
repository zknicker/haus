import * as React from 'react';

export function useLatestCallback<Args extends unknown[], Result>(
    callback: (...args: Args) => Result
) {
    const latest = React.useRef(callback);
    React.useLayoutEffect(() => {
        latest.current = callback;
    });
    return React.useCallback((...args: Args) => latest.current(...args), []);
}
