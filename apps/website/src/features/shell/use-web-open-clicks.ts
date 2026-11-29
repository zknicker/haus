import * as React from 'react';
import { trackOpenGestures } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { relayPlaceClick } from './desktop-open-clicks.ts';

export function useWebOpenClicks() {
    React.useEffect(() => trackOpenGestures(window), []);
    React.useEffect(() => {
        const open = (event: MouseEvent) => {
            relayPlaceClick(event);
        };
        document.addEventListener('auxclick', open, true);
        return () => document.removeEventListener('auxclick', open, true);
    }, []);
}
