import * as React from 'react';
import { chatTypingThoughtRecallLingerMs } from './chat-typing-thought.ts';

export function useChatTypingThoughtRecall(enabled: boolean) {
    const [hovered, setHovered] = React.useState(false);
    const linger = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    if (!enabled && hovered) {
        setHovered(false);
    }

    const onPointerEnter = React.useCallback((event: React.PointerEvent) => {
        if (event.pointerType === 'touch') {
            return;
        }
        clearTimeout(linger.current);
        setHovered(true);
    }, []);
    const onPointerLeave = React.useCallback(() => {
        clearTimeout(linger.current);
        linger.current = setTimeout(() => setHovered(false), chatTypingThoughtRecallLingerMs);
    }, []);
    React.useEffect(() => () => clearTimeout(linger.current), []);

    return { onPointerEnter, onPointerLeave, recalled: enabled && hovered };
}
