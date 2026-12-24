import { expect, test } from 'bun:test';
import { newTaskShortcutText, taskShortcut } from './task-shortcuts.ts';

const press = (code: string, keys: Partial<KeyboardEvent>) => ({
    altKey: false,
    code,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...keys,
});
const mac = { altKey: true, metaKey: true };

test('Option-Command N starts a Task and the arrows walk them, Control-Alt off the Mac', () => {
    expect(taskShortcut(press('KeyN', mac), true)).toBe('new-task');
    expect(taskShortcut(press('ArrowDown', mac), true)).toBe('next-task');
    expect(taskShortcut(press('ArrowUp', mac), true)).toBe('previous-task');
    expect(taskShortcut(press('KeyN', { altKey: true, ctrlKey: true }), false)).toBe('new-task');
});

test('New task shows Command N in the desktop App and Option-Command N where the browser owns it', () => {
    expect(newTaskShortcutText({ isDesktop: true, isMac: true })).toBe('⌘N');
    expect(newTaskShortcutText({ isDesktop: false, isMac: true })).toBe('⌥⌘N');
    expect(newTaskShortcutText({ isDesktop: false, isMac: false })).toBe('Ctrl+Alt+N');
});

test('The desktop menu’s Command N, the unread walk and other near misses stay their own', () => {
    expect(taskShortcut(press('KeyN', { metaKey: true }), true)).toBeNull();
    expect(taskShortcut(press('ArrowUp', { altKey: true }), true)).toBeNull();
    expect(taskShortcut(press('KeyN', { ...mac, shiftKey: true }), true)).toBeNull();
    expect(taskShortcut(press('ArrowLeft', mac), true)).toBeNull();
});
