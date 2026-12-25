import * as React from 'react';

export function useKeyedState<T>(key: string | null, initial: T) {
    const [held, setHeld] = React.useState(() => ({ key, value: initial }));
    const current = held.key === key ? held : { key, value: initial };
    if (current !== held) {
        setHeld(current);
    }
    const setValue = React.useCallback(
        (action: React.SetStateAction<T>) =>
            setHeld((latest) => {
                if (latest.key !== key) {
                    return latest;
                }
                const value =
                    typeof action === 'function'
                        ? (action as (value: T) => T)(latest.value)
                        : action;
                return Object.is(value, latest.value) ? latest : { key, value };
            }),
        [key]
    );
    return [current.value, setValue] as const;
}
