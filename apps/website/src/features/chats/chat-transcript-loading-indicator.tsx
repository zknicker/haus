import * as React from 'react';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { useKeyedState } from '../../hooks/use-keyed-state.ts';
import { cn } from '../../lib/utils.ts';

const loadingIndicatorDelayMs = 180;

export function ChatTranscriptLoadingIndicator({
    className,
    visible,
}: {
    className?: string;
    visible: boolean;
}) {
    const [show, setShow] = useKeyedState(visible ? 'visible' : null, false);

    React.useEffect(() => {
        if (!visible) {
            return;
        }

        const timeout = window.setTimeout(() => setShow(true), loadingIndicatorDelayMs);
        return () => window.clearTimeout(timeout);
    }, [setShow, visible]);

    if (!show) {
        return null;
    }

    return (
        <output
            aria-label="Loading chat transcript"
            className={cn(
                'text-muted pointer-events-none inline-flex animate-[chat-loading-indicator-in_160ms_cubic-bezier(0.23,1,0.32,1)_both] items-center justify-center',
                className
            )}
        >
            <LoadingMark aria-hidden />
        </output>
    );
}
