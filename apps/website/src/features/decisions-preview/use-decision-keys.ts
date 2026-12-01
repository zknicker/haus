import * as React from 'react';

interface DecisionKeyHandlers {
    onAnswer?: (index: number) => void;
    onMove?: (step: 1 | -1) => void;
    onReply?: () => void;
    onSkip?: () => void;
}

export function useDecisionKeys(handlers: DecisionKeyHandlers) {
    const latest = React.useRef(handlers);
    latest.current = handlers;
    React.useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) {
                return;
            }
            const { onAnswer, onMove, onReply, onSkip } = latest.current;
            const answerIndex = ['1', '2', '3', '4'].indexOf(event.key);
            if (answerIndex >= 0 && onAnswer) {
                event.preventDefault();
                onAnswer(answerIndex);
            } else if (event.key === 'j' && onMove) {
                event.preventDefault();
                onMove(1);
            } else if (event.key === 'k' && onMove) {
                event.preventDefault();
                onMove(-1);
            } else if (event.key === 'r' && onReply) {
                event.preventDefault();
                onReply();
            } else if (event.key === 's' && onSkip) {
                event.preventDefault();
                onSkip();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);
}

function isTyping(target: EventTarget | null) {
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
    );
}
