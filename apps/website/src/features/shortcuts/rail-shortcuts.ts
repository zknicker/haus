import type { KeyChord } from './shortcut-registry.ts';

export type RailSection = 'activity' | 'drive' | 'inbox' | 'issues' | 'tasks';

export const railSections = [
    { command: 'Go to Inbox', digit: '1', id: 'inbox' },
    { command: 'Go to Issues', digit: '2', id: 'issues' },
    { command: 'Go to Tasks', digit: '3', id: 'tasks' },
    { command: 'Go to Drive', digit: '4', id: 'drive' },
    { command: 'Go to Activity', digit: '5', id: 'activity' },
] as const satisfies readonly { command: string; digit: string; id: RailSection }[];

export function railChord(section: RailSection) {
    const digit = railSections.find((entry) => entry.id === section)?.digit ?? '';
    return { key: digit, modifiers: ['command', 'option'] } satisfies KeyChord;
}

export function railShortcut(
    event: Pick<KeyboardEvent, 'altKey' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
    isMac: boolean
) {
    const command = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    if (!(command && event.altKey) || event.shiftKey) {
        return null;
    }
    return railSections.find((entry) => event.code === `Digit${entry.digit}`)?.id ?? null;
}

export function railShortcutText(section: RailSection, isMac: boolean) {
    const { key } = railChord(section);
    return isMac ? `⌥⌘${key}` : `Ctrl+Alt+${key}`;
}

export function isRailSection(id: string): id is RailSection {
    return railSections.some((entry) => entry.id === id);
}
