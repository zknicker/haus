import { expect, test } from 'bun:test';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import { exitSettings, settingsRailNavigate } from './settings-rail-router.tsx';

const fallback = '/s/acme/chats/all';

test('Settings sections push on the left, and leaving returns to the page before Settings', () => {
    const { panes, shown } = paneWindow();
    panes.goTo(app('tasks/t1'));
    panes.openOnRight(app('chats/c1'));
    panes.openSettings(app('settings'));
    const go = settingsRailNavigate(panes);
    go('/s/acme/settings/members');
    go('/s/acme/settings/usage');
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox tasks/t1 settings settings/members [settings/usage]',
        secondary: '[chats/c1]',
    });
    exitSettings(panes, 'acme', fallback);
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox [tasks/t1] settings settings/members settings/usage',
        secondary: '[chats/c1]',
    });
});

test('leaving Settings in a window that opened there goes to the fallback', () => {
    const { panes, shown } = paneWindow(app('settings/members'));
    exitSettings(panes, 'acme', fallback);
    expect(shown().primary).toBe('[chats/all]');
});
