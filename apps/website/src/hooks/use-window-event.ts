import * as React from 'react';

export function useWindowEvent<Type extends keyof WindowEventMap>(
    type: Type,
    listener: (event: WindowEventMap[Type]) => void,
    enabled = true
) {
    const onEvent = React.useEffectEvent(listener);
    React.useEffect(() => {
        if (!enabled) {
            return;
        }
        const receive = (event: WindowEventMap[Type]) => onEvent(event);
        window.addEventListener(type, receive);
        return () => window.removeEventListener(type, receive);
    }, [enabled, type]);
}
