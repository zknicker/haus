import * as React from 'react';

export function useKeyedState<T>(key: string | null, initial: T) {
    const [value, setValue] = React.useState(() => initial);
    const [heldKey, setHeldKey] = React.useState(key);
    if (heldKey !== key) {
        setHeldKey(key);
        setValue(() => initial);
    }
    return [heldKey === key ? value : initial, setValue] as const;
}
