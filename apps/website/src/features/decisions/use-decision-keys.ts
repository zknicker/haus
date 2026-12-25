import * as React from 'react';
import { type PanePresence, usePanePresence } from '../../hooks/desktop-panes/pane-presence.ts';

interface DecisionKeyHandlers {
    onAnswer?: (index: number) => void;
    onMove?: (step: 1 | -1) => void;
}

export type DecisionKey = { index: number; kind: 'answer' } | { kind: 'move'; step: 1 | -1 };

export function useDecisionKeys(handlers: DecisionKeyHandlers) {
    const active = decisionKeysActive(usePanePresence());
    const onKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
        const key = decisionKey(event);
        const { onAnswer, onMove } = handlers;
        if (key?.kind === 'answer' && onAnswer) {
            event.preventDefault();
            onAnswer(key.index);
        } else if (key?.kind === 'move' && onMove) {
            event.preventDefault();
            onMove(key.step);
        }
    });
    React.useEffect(() => {
        if (!active) {
            return;
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [active]);
}

export function decisionKeysActive(presence: Pick<PanePresence, 'focusedPane' | 'shown'>) {
    return presence.shown && presence.focusedPane;
}

export function decisionKey(
    event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'key' | 'metaKey' | 'repeat' | 'target'>
) {
    if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) {
        return null;
    }
    const index = ['1', '2', '3', '4'].indexOf(event.key);
    if (index >= 0) {
        return event.repeat ? null : ({ index, kind: 'answer' } satisfies DecisionKey);
    }
    if (event.key === 'j') {
        return { kind: 'move', step: 1 } satisfies DecisionKey;
    }
    if (event.key === 'k') {
        return { kind: 'move', step: -1 } satisfies DecisionKey;
    }
    return null;
}

function isTyping(target: EventTarget | null) {
    return (
        typeof HTMLElement !== 'undefined' &&
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
    );
}
