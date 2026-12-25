import type { KeyChord } from './shortcut-registry.ts';

export type NavSection = 'activity' | 'drive' | 'inbox' | 'issues' | 'tasks';

export const navSections = [
    { command: 'Go to Inbox', digit: '1', id: 'inbox' },
    { command: 'Go to Work', digit: '2', id: 'issues' },
    { command: 'Find tasks', digit: '3', id: 'tasks' },
    { command: 'Go to Drive', digit: '4', id: 'drive' },
    { command: 'Go to Activity', digit: '5', id: 'activity' },
] as const satisfies readonly { command: string; digit: string; id: NavSection }[];

export function sectionChord(section: NavSection) {
    const digit = navSections.find((entry) => entry.id === section)?.digit ?? '';
    return { key: digit, modifiers: ['command', 'option'] } satisfies KeyChord;
}

export type ShortcutPress = Pick<
    KeyboardEvent,
    'altKey' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>;

export function sectionShortcut(event: ShortcutPress, isMac: boolean) {
    if (!hasOptionCommand(event, isMac)) {
        return null;
    }
    return navSections.find((entry) => event.code === `Digit${entry.digit}`)?.id ?? null;
}

export function hasOptionCommand(event: ShortcutPress, isMac: boolean) {
    const command = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return command && event.altKey && !event.shiftKey;
}

export function sectionShortcutText(section: NavSection, isMac: boolean) {
    const { key } = sectionChord(section);
    return isMac ? `⌥⌘${key}` : `Ctrl+Alt+${key}`;
}

export function isNavSection(id: string): id is NavSection {
    return navSections.some((entry) => entry.id === id);
}
