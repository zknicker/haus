import * as React from 'react';

export function useHeld<Value>(value: Value | null) {
    const held = React.useRef(value);
    if (value !== null) {
        held.current = value;
    }
    return value ?? held.current;
}
