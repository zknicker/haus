import { hasOptionCommand, type ShortcutPress } from './section-shortcuts.ts';
import type { KeyChord } from './shortcut-registry.ts';

export const taskShortcuts = [
    { code: 'KeyN', command: 'New task', id: 'new-task', key: 'N' },
    { code: 'ArrowDown', command: 'Next task', id: 'next-task', key: 'down' },
    { code: 'ArrowUp', command: 'Previous task', id: 'previous-task', key: 'up' },
] as const;

export type TaskShortcut = (typeof taskShortcuts)[number]['id'];

export function taskChord(key: (typeof taskShortcuts)[number]['key']) {
    return { key, modifiers: ['command', 'option'] } satisfies KeyChord;
}

export function newTaskShortcutText({ isDesktop, isMac }: { isDesktop: boolean; isMac: boolean }) {
    if (isDesktop) {
        return isMac ? '⌘N' : 'Ctrl+N';
    }
    return isMac ? '⌥⌘N' : 'Ctrl+Alt+N';
}

export function taskShortcut(event: ShortcutPress, isMac: boolean) {
    if (!hasOptionCommand(event, isMac)) {
        return null;
    }
    return taskShortcuts.find((entry) => entry.code === event.code)?.id ?? null;
}
