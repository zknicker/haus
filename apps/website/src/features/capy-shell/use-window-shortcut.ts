import * as React from 'react';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { type NavSection, sectionShortcut } from '../shortcuts/section-shortcuts.ts';
import { type TaskShortcut, taskShortcut } from '../shortcuts/task-shortcuts.ts';

export function useSectionShortcut(section: NavSection, onPress: () => void) {
    useWindowShortcut((event) => sectionShortcut(event, isMacPlatform()) === section, onPress);
}

export function useTaskShortcut(id: TaskShortcut, onPress: () => void) {
    useWindowShortcut((event) => taskShortcut(event, isMacPlatform()) === id, onPress);
}

export function useDesktopNewTask(onPress: () => void) {
    const run = React.useEffectEvent((command: string) => {
        if (command === 'new-task') {
            onPress();
        }
    });
    React.useEffect(() => getDesktopBridge()?.onBrowserShortcut?.((command) => run(command)), []);
}

function useWindowShortcut(matches: (event: KeyboardEvent) => boolean, onPress: () => void) {
    const run = React.useEffectEvent((event: KeyboardEvent) => {
        if (!matches(event)) {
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
