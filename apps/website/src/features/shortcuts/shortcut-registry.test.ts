import { expect, test } from 'bun:test';
import { createRequire } from 'node:module';
import { isAgentPanelKey } from '../agent-panel/agent-panel-key.ts';
import {
    shouldInsertChatComposerLineBreak,
    shouldSubmitChatComposerKey,
} from '../chats/chat-composer-keyboard.ts';
import { isCommandMenuKey } from '../shell/command-menu-key.ts';
import { railShortcut, type ShortcutPress } from './rail-shortcuts.ts';
import {
    type KeyChord,
    type ShortcutContext,
    type ShortcutModifier,
    shortcutRegistry,
    matchingShortcuts,
} from './shortcut-registry.ts';
import { taskShortcut } from './task-shortcuts.ts';

interface MenuItem {
    accelerator?: string;
    id?: string;
    submenu?: MenuItem[];
    visible?: boolean;
}

interface PageInput {
    alt: boolean;
    code: string;
    control: boolean;
    key: string;
    meta: boolean;
    shift: boolean;
    type: 'keyDown';
}

const require = createRequire(import.meta.url);
const { appMenuTemplate } = require('../../../electron/app-menu.cjs') as {
    appMenuTemplate: (options: Record<string, unknown>) => MenuItem[];
};
const { browserShortcut } = require('../../../electron/browser-shortcuts.cjs') as {
    browserShortcut: (input: PageInput, platform: string) => string | null;
};

const menuChords = new Map(menuItems().map((item) => [item.chord, item.id]));

const handlersByContext: Record<ShortcutContext, (chord: KeyChord) => (string | null)[]> = {
    Anywhere: (chord) => [
        commandMenuId(chord),
        agentPanelId(chord),
        railId(chord),
        taskShortcut(shortcutPress(chord), true),
        menuChords.get(chordId(chord)) ?? null,
        pageId(chord),
    ],
    Composer: (chord) => [composerId(chord)],
    'Desktop app': (chord) => [menuChords.get(chordId(chord)) ?? null, pageId(chord)],
    'Web page': (chord) => [menuChords.get(chordId(chord)) ?? null, pageId(chord)],
};

test('every listed chord runs its own command, and nothing else, where it applies', () => {
    for (const shortcut of shortcutRegistry) {
        for (const chord of shortcut.chords.flatMap(expandRange)) {
            const answers = handlersByContext[shortcut.context](chord).filter(
                (answer) => answer !== null
            );
            const where = `${shortcut.command} ${chordId(chord)}`;
            expect({ where, answers: [...new Set(answers)] }).toEqual({
                where,
                answers: [shortcut.id],
            });
        }
    }
});

test('no two shortcuts that can meet share a chord', () => {
    const owners = new Map<string, string>();
    for (const shortcut of shortcutRegistry.filter((entry) => entry.context !== 'Composer')) {
        for (const chord of shortcut.chords.flatMap(expandRange).map(chordId)) {
            expect({ chord, owner: owners.get(chord) }).toEqual({ chord, owner: undefined });
            owners.set(chord, shortcut.id);
        }
    }
});

test('every App menu accelerator is listed', () => {
    expect(missing(menuItems().map((item) => `${item.id} ${item.chord}`))).toEqual([]);
});

test('every key a desktop tab or web page answers is listed', () => {
    const answered = sweep().flatMap((chord) => {
        const id = pageId(chord);
        return id && !isAlias(chord, id) ? [`${id} ${chordId(chord)}`] : [];
    });
    expect(missing(answered)).toEqual([]);
});

test('the rail shortcuts are Option-Command 1 to 5 in rail order, Control-Alt off the Mac', () => {
    const press = (code: string, keys: Partial<KeyboardEvent>) => ({
        altKey: false,
        code,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        ...keys,
    });
    expect(railShortcut(press('Digit1', { altKey: true, metaKey: true }), true)).toBe('inbox');
    expect(railShortcut(press('Digit2', { altKey: true, metaKey: true }), true)).toBe('issues');
    expect(railShortcut(press('Digit5', { altKey: true, metaKey: true }), true)).toBe('activity');
    expect(railShortcut(press('Digit3', { altKey: true, ctrlKey: true }), false)).toBe('tasks');
    expect(railShortcut(press('Digit2', { metaKey: true }), true)).toBeNull();
    expect(railShortcut(press('Digit6', { altKey: true, metaKey: true }), true)).toBeNull();
    expect(
        railShortcut(press('Digit1', { altKey: true, metaKey: true, shiftKey: true }), true)
    ).toBeNull();
});

test('search matches a command or where it applies', () => {
    expect(matchingShortcuts('')).toHaveLength(shortcutRegistry.length);
    expect(matchingShortcuts('zoom').map((row) => row.id)).toEqual(['zoom-in', 'zoom-out']);
});

function missing(answered: string[]) {
    const listed = new Set(
        shortcutRegistry.flatMap((shortcut) =>
            shortcut.chords.flatMap(expandRange).map((chord) => `${shortcut.id} ${chordId(chord)}`)
        )
    );
    return [...new Set(answered)].filter((entry) => !listed.has(entry));
}

function menuItems() {
    const template = appMenuTemplate({
        actions: {},
        appName: 'Haus',
        platform: 'darwin',
        state: {},
    });
    return flatten(template).flatMap((item) =>
        item.accelerator && item.visible !== false && item.id
            ? [{ chord: chordId(fromAccelerator(item.accelerator)), id: item.id }]
            : []
    );
}

function flatten(items: MenuItem[]) {
    return items.flatMap((item) => [item, ...(item.submenu ?? [])]);
}

function fromAccelerator(accelerator: string) {
    const parts = accelerator.split('+');
    const modifierNames: Record<string, ShortcutModifier> = {
        Alt: 'option',
        Cmd: 'command',
        CmdOrCtrl: 'command',
        Ctrl: 'ctrl',
        Shift: 'shift',
    };
    const last = parts.at(-1) ?? '';
    return {
        key: ['Left', 'Right'].includes(last) ? last.toLowerCase() : last,
        modifiers: parts.slice(0, -1).map((part) => modifierNames[part] ?? 'command'),
    } satisfies KeyChord;
}

function pageId(chord: KeyChord) {
    const action = browserShortcut(pageInput(chord), 'darwin');
    if (!action?.startsWith('tab-')) {
        return action;
    }
    return action === 'tab-9' ? 'last-tab' : 'tab-number';
}

function composerId(chord: KeyChord) {
    const event = {
        ctrlKey: chord.modifiers.includes('ctrl'),
        key: eventKey(chord),
        metaKey: chord.modifiers.includes('command'),
        shiftKey: chord.modifiers.includes('shift'),
    };
    if (shouldSubmitChatComposerKey(event)) {
        return 'send';
    }
    return shouldInsertChatComposerLineBreak(event) ? 'line-break' : null;
}

function commandMenuId(chord: KeyChord) {
    return isCommandMenuKey({
        ctrlKey: chord.modifiers.includes('ctrl'),
        key: eventKey(chord),
        metaKey: chord.modifiers.includes('command'),
    })
        ? 'command-menu'
        : null;
}

function agentPanelId(chord: KeyChord) {
    return isAgentPanelKey({
        altKey: chord.modifiers.includes('option'),
        ctrlKey: chord.modifiers.includes('ctrl'),
        key: eventKey(chord),
        metaKey: chord.modifiers.includes('command'),
        shiftKey: chord.modifiers.includes('shift'),
    })
        ? 'toggle-agent-panel'
        : null;
}

function railId(chord: KeyChord) {
    const section = railShortcut(shortcutPress(chord), true);
    return section ? `rail-${section}` : null;
}

function shortcutPress(chord: KeyChord) {
    const input = pageInput(chord);
    return {
        altKey: input.alt,
        code: input.code,
        ctrlKey: input.control,
        metaKey: input.meta,
        shiftKey: input.shift,
    } satisfies ShortcutPress;
}

function pageInput(chord: KeyChord) {
    const shift = chord.modifiers.includes('shift');
    const pressed = eventKey(chord);
    return {
        alt: chord.modifiers.includes('option'),
        code: keyCodes[chord.key] ?? `Key${chord.key}`,
        control: chord.modifiers.includes('ctrl'),
        key: shift || pressed.length > 1 ? pressed : pressed.toLowerCase(),
        meta: chord.modifiers.includes('command'),
        shift,
        type: 'keyDown',
    } satisfies PageInput;
}

function eventKey(chord: KeyChord) {
    return namedKeys[chord.key] ?? chord.key;
}

function isAlias(chord: KeyChord, id: string) {
    const zoom = id.startsWith('zoom-') && chord.modifiers.includes('shift');
    const tabWithCommand = chord.key === 'tab' && chord.modifiers.includes('command');
    return zoom || tabWithCommand;
}

function sweep() {
    const keys = [
        ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''),
        ...['=', '-', '[', ']', ',', 'enter', 'escape', 'left', 'right', 'tab'],
    ];
    const modifierSets: ShortcutModifier[][] = [];
    for (let flags = 0; flags < 16; flags++) {
        const all: ShortcutModifier[] = ['command', 'ctrl', 'shift', 'option'];
        modifierSets.push(all.filter((_, bit) => flags & (1 << bit)));
    }
    return keys.flatMap((key) => modifierSets.map((modifiers) => ({ key, modifiers })));
}

function expandRange(chord: KeyChord) {
    const range = /^(\d)–(\d)$/.exec(chord.key);
    if (!range) {
        return [chord] satisfies KeyChord[];
    }
    const [from, to] = [Number(range[1]), Number(range[2])];
    return Array.from({ length: to - from + 1 }, (_, offset) => ({
        ...chord,
        key: String(from + offset),
    }));
}

function chordId(chord: KeyChord) {
    return [...[...chord.modifiers].sort(), chord.key].join('+');
}

const namedKeys: Record<string, string> = {
    enter: 'Enter',
    escape: 'Escape',
    tab: 'Tab',
    down: 'ArrowDown',
    up: 'ArrowUp',
    left: 'ArrowLeft',
    right: 'ArrowRight',
};

const keyCodes: Record<string, string> = {
    ...namedKeys,
    ',': 'Comma',
    '.': 'Period',
    '-': 'Minus',
    '=': 'Equal',
    '[': 'BracketLeft',
    ']': 'BracketRight',
    ...Object.fromEntries('0123456789'.split('').map((digit) => [digit, `Digit${digit}`])),
};
