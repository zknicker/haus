import { describe, expect, test } from 'bun:test';
import { app, describePanes, paneWindow, web } from '../../test-support/desktop-panes.ts';
import { currentEntry } from './page-history.ts';
import {
    parseDesktopPanes,
    readWindowPanes,
    serializeDesktopPanes,
    writeWindowPanes,
} from './panes-storage.ts';

function splitState() {
    const { panes } = paneWindow();
    panes.navigate('primary', app('chats/c1'), 'push');
    const { key } = currentEntry(panes.store.latest().primary);
    panes.savePageState('primary', key, { scrollTop: 120 });
    panes.go('primary', -1);
    panes.open('primary', web('docs'));
    return panes.store.latest();
}

function saved() {
    return JSON.parse(serializeDesktopPanes(splitState()));
}

function reopened(value: unknown) {
    const state = parseDesktopPanes(JSON.stringify(value));
    return state ? describePanes(state) : null;
}

describe('a window reopens', () => {
    test('with both sides, their histories, scroll and focus, per Server', () => {
        const values = new Map<string, string>();
        const storage = {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => void values.set(key, value),
        };
        const state = splitState();
        writeWindowPanes(storage, 'srv_acme', state);
        expect(readWindowPanes(storage, 'srv_acme')).toEqual(state);
        expect(describePanes(state)).toEqual({
            focused: 'secondary',
            primary: '[inbox] chats/c1',
            secondary: '[web:docs]',
        });
        expect(readWindowPanes(storage, 'srv_beta')).toBeNull();
    });

    test('as one page when only its right side is damaged', () => {
        const value = saved();
        value.secondary.entries[0].location = { kind: 'browser', url: 'https://docs.example/' };
        expect(reopened(value)).toEqual({
            focused: 'primary',
            primary: '[inbox] chats/c1',
            secondary: null,
        });
    });

    test('on a page it has when the saved position is out of range', () => {
        const value = saved();
        value.primary.index = 9;
        expect(reopened(value)?.primary).toBe('inbox [chats/c1]');
        value.primary.index = -1;
        expect(reopened(value)?.primary).toBe('[inbox] chats/c1');
    });
});

test.each([
    ['nothing', null],
    ['broken JSON', '{"version":1,'],
    ['a list', '[]'],
    ['another version', JSON.stringify({ ...saved(), version: 0 })],
    ['no left side', JSON.stringify({ ...saved(), primary: null })],
    ['an empty left side', JSON.stringify({ ...saved(), primary: { entries: [], index: 0 } })],
    [
        'a page that is not an address',
        JSON.stringify({
            ...saved(),
            primary: {
                entries: [{ key: 'a', location: { kind: 'app', path: 'inbox' }, pageState: {} }],
                index: 0,
            },
        }),
    ],
])('%s restores no panes', (_label, raw) => {
    expect(parseDesktopPanes(raw)).toBeNull();
});
