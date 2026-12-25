import { describe, expect, test } from 'bun:test';
import { app, paneWindow, web } from '../../test-support/desktop-panes.ts';
import type { OpenGesture } from './open-gesture.ts';
import {
    openIntentState,
    openWithGesture,
    readOpenIntent,
    resolvePaneNavigation,
} from './pane-navigation.ts';

const push = { gesture: 'auto', mode: 'push', policy: 'page' } as const;

describe('a link in a page', () => {
    test('follows in place, except a file or web page, which opens beside', () => {
        const from = app('chats/c1');
        expect(resolvePaneNavigation({ ...push, from, to: app('chats/c2') })).toEqual({
            kind: 'navigate',
            mode: 'push',
        });
        expect(resolvePaneNavigation({ ...push, from, to: app('artifacts/a1') })).toEqual({
            kind: 'open',
        });
        expect(resolvePaneNavigation({ ...push, from, to: web('docs') })).toEqual({
            kind: 'open',
        });
    });

    test('stays in place inside the same file', () => {
        const to = app('artifacts/a1?revision=2');
        expect(resolvePaneNavigation({ ...push, from: app('artifacts/a1'), to })).toEqual({
            kind: 'navigate',
            mode: 'push',
        });
    });

    test('to Settings opens it on the left, where its sections are; inside it, links stay', () => {
        const to = app('settings/repositories');
        expect(resolvePaneNavigation({ ...push, from: app('chats/c1'), to })).toEqual({
            kind: 'openSettings',
        });
        expect(resolvePaneNavigation({ ...push, from: app('settings/profile'), to })).toEqual({
            kind: 'navigate',
            mode: 'push',
        });
    });
});

test('a link in the sidebar goes to the page, whatever the left side shows', () => {
    const sidebar = { ...push, policy: 'shell' } as const;
    for (const to of [app('chats/c1'), app('artifacts/a1'), app('inbox')]) {
        expect(resolvePaneNavigation({ ...sidebar, from: app('inbox'), to })).toEqual({
            kind: 'goTo',
        });
    }
});

test('a modified click opens elsewhere from anywhere; a redirect never does', () => {
    const from = app('inbox');
    const to = app('chats/c1');
    for (const policy of ['page', 'shell'] as const) {
        const open = (gesture: OpenGesture, mode: 'push' | 'replace') =>
            resolvePaneNavigation({ from, gesture, mode, policy, to });
        expect(open('right', 'push')).toEqual({ kind: 'openOnRight' });
        expect(open('newWindow', 'push')).toEqual({ kind: 'newWindow' });
        expect(open('right', 'replace')).toEqual({ kind: 'navigate', mode: 'replace' });
    }
});

test('router state carries a click read before an await, and only what it knows', () => {
    for (const gesture of ['auto', 'right', 'newWindow'] as const) {
        expect(readOpenIntent(openIntentState(gesture))).toBe(gesture);
    }
    expect(readOpenIntent({ hausOpenIntent: 'here' })).toBeNull();
    expect(readOpenIntent(null)).toBeNull();
});

test('Command-click opens on the right and Shift-click in a new window, but web pages stay in this one', () => {
    const { newWindows, panes, shown } = paneWindow();
    openWithGesture(panes, 'primary', app('chats/c1'), 'auto');
    openWithGesture(panes, 'primary', app('chats/c2'), 'right');
    openWithGesture(panes, 'primary', app('chats/c3'), 'newWindow');
    openWithGesture(panes, 'primary', web('docs'), 'newWindow');
    expect(shown()).toEqual({
        focused: 'secondary',
        primary: 'inbox [chats/c1]',
        secondary: 'chats/c2 [web:docs]',
    });
    expect(newWindows).toEqual(['/s/acme/chats/c3']);
});
