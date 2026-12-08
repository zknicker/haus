import * as React from 'react';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { type RailSection, railShortcut } from '../shortcuts/rail-shortcuts.ts';

export function useRailShortcut(section: RailSection, onPress: () => void) {
    const run = React.useEffectEvent((event: KeyboardEvent) => {
        if (railShortcut(event, isMacPlatform()) !== section) {
            return;
        }
        event.preventDefault();
        if (!event.repeat) {
            onPress();
        }
    });
    React.useEffect(() => {
        window.addEventListener('keydown', run);
        return () => window.removeEventListener('keydown', run);
    }, []);
}
