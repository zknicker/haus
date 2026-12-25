import { describe, expect, test } from 'bun:test';
import { app, paneWindow, web } from '../../test-support/desktop-panes.ts';
import { opensBeside, pageKey } from './panes-model.ts';

function splitWindow() {
    const view = paneWindow();
    view.panes.open('primary', app('artifacts/a1'));
    return view;
}

describe('opening a page', () => {
    test('files, attachments and web pages open on the right and reuse it once it is there', () => {
        const { panes, shown } = splitWindow();
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: '[artifacts/a1]',
        });
        panes.open('primary', web('docs'));
        panes.open('secondary', app('files/c1'));
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: 'artifacts/a1 web:docs [files/c1]',
        });
    });

    test('any other page replaces the one on the side it was opened from', () => {
        const { panes, shown } = splitWindow();
        panes.open('secondary', app('chats/c1'));
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: 'artifacts/a1 [chats/c1]',
        });
        panes.open('primary', app('tasks/t1'));
        expect(shown()).toEqual({
            focused: 'primary',
            primary: 'inbox [tasks/t1]',
            secondary: 'artifacts/a1 [chats/c1]',
        });
    });

    test('with no source, or one that has closed, it opens on the side in use', () => {
        const { panes, shown } = splitWindow();
        panes.open(null, app('chats/c1'));
        expect(shown().secondary).toBe('artifacts/a1 [chats/c1]');
        panes.close('secondary');
        panes.open('secondary', app('chats/c2'));
        expect(shown()).toEqual({
            focused: 'primary',
            primary: 'inbox [chats/c2]',
            secondary: null,
        });
    });

    test('any page can be put on the right', () => {
        const { panes, shown } = paneWindow();
        panes.openOnRight(app('chats/c1'));
        panes.openOnRight(app('chats/c2'));
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: 'chats/c1 [chats/c2]',
        });
    });
});

describe('the sidebar', () => {
    test('goes on the left from either side', () => {
        const { panes, shown } = splitWindow();
        panes.goTo(app('tasks'));
        expect(shown()).toEqual({
            focused: 'primary',
            primary: 'inbox [tasks]',
            secondary: '[artifacts/a1]',
        });
    });

    test('going to the page the right side shows focuses that side', () => {
        const { panes, shown } = paneWindow();
        panes.openOnRight(app('chats/c1'));
        panes.goTo(app('chats/c1'));
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: '[chats/c1]',
        });
    });

    test('going to the page the left side already shows only focuses it', () => {
        const { panes, shown } = splitWindow();
        panes.goTo(app('inbox'));
        expect(shown()).toEqual({
            focused: 'primary',
            primary: '[inbox]',
            secondary: '[artifacts/a1]',
        });
    });
});

describe('a web page that closes itself', () => {
    test('gives its side back to the page that opened it', () => {
        const { panes, shown } = paneWindow();
        panes.openOnRight(web('shop'));
        panes.openOnRight(web('sign-in'));
        panes.dropWebPage('sign-in');
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: '[inbox]',
            secondary: '[web:shop]',
        });
    });

    test('closes its side when it was the only page there', () => {
        const { panes, shown } = paneWindow();
        panes.openOnRight(web('shop'));
        panes.dropWebPage('shop');
        expect(shown()).toEqual({ focused: 'primary', primary: '[inbox]', secondary: null });
    });

    test('leaves the window on Home when it was the only page', () => {
        const { panes, shown } = paneWindow(web('shop'));
        panes.dropWebPage('shop');
        expect(shown()).toEqual({ focused: 'primary', primary: '[]', secondary: null });
    });
});

describe('closing a side', () => {
    test('the other side becomes the whole window, history and all', () => {
        const left = splitWindow();
        left.panes.open('secondary', app('chats/c1'));
        left.panes.close('primary');
        expect(left.shown()).toEqual({
            focused: 'primary',
            primary: 'artifacts/a1 [chats/c1]',
            secondary: null,
        });
        const right = splitWindow();
        right.panes.navigate('primary', app('tasks'), 'push');
        right.panes.close('secondary');
        expect(right.shown()).toEqual({
            focused: 'primary',
            primary: 'inbox [tasks]',
            secondary: null,
        });
    });

    test('the only page never closes', () => {
        const { panes, shown } = paneWindow();
        panes.close('primary');
        expect(shown().primary).toBe('[inbox]');
    });
});

test('focus moves only to a side that is open', () => {
    const { panes, shown } = splitWindow();
    panes.focusPane('primary');
    expect(shown().focused).toBe('primary');
    panes.close('secondary');
    panes.focusPane('secondary');
    expect(shown().focused).toBe('primary');
});

describe('navigating a side', () => {
    test('moves only that side, and visiting the same address twice is one step', () => {
        const { panes, shown } = splitWindow();
        panes.navigate('primary', app('tasks'), 'push');
        panes.navigate('primary', app('tasks'), 'push');
        panes.navigate('primary', app('tasks/t1'), 'replace');
        expect(shown()).toEqual({
            focused: 'secondary',
            primary: 'inbox [tasks/t1]',
            secondary: '[artifacts/a1]',
        });
    });

    test('Back and Forward stop at the ends', () => {
        const { panes, shown } = paneWindow();
        panes.navigate('primary', app('tasks'), 'push');
        panes.go('primary', -1);
        panes.go('primary', -1);
        expect(shown().primary).toBe('[inbox] tasks');
        panes.go('primary', 1);
        panes.go('primary', 1);
        expect(shown().primary).toBe('inbox [tasks]');
    });

    test('a closed side ignores navigation', () => {
        const { panes, shown } = paneWindow();
        panes.navigate('secondary', app('tasks'), 'push');
        panes.go('secondary', -1);
        expect(shown()).toEqual({ focused: 'primary', primary: '[inbox]', secondary: null });
    });
});

test('Settings opens on the left, and opening it again keeps the section you are in', () => {
    const { panes, shown } = splitWindow();
    panes.openSettings(app('settings'));
    panes.navigate('primary', app('settings/members'), 'push');
    panes.focusPane('secondary');
    panes.openSettings(app('settings'));
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox settings [settings/members]',
        secondary: '[artifacts/a1]',
    });
});

test('a page is the same page through its sections, queries and drill-down', () => {
    const keys = [
        'chats/c1?message=m1',
        'agents/a1/setup',
        'settings/members',
        'tasks',
        'tasks/SEC-12',
        'files/c1',
        'pulls/acme/api/12',
    ].map((page) => pageKey(app(page)));
    expect(keys).toEqual([
        'chats/c1',
        'agents/a1',
        'settings',
        'tasks',
        'tasks/SEC-12',
        'files/c1',
        'pulls/acme/api/12',
    ]);
    expect(pageKey(web('docs'))).not.toBe(pageKey(web('blog')));
});

test('only web pages, files and attachments open beside', () => {
    expect([web('docs'), app('artifacts/a1'), app('files/c1')].map(opensBeside)).toEqual([
        true,
        true,
        true,
    ]);
    expect([app('chats/c1'), app('tasks/t1'), app('settings')].map(opensBeside)).toEqual([
        false,
        false,
        false,
    ]);
});
