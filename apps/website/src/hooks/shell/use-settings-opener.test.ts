import { expect, test } from 'bun:test';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import { openSettingsPage } from './use-settings-opener.ts';

test('the Settings button opens Settings on the left, or where a modified press asks', () => {
    const { newWindows, panes, shown } = paneWindow();
    const { path } = app('settings');
    openSettingsPage(panes, path, 'right');
    openSettingsPage(panes, path, 'auto');
    openSettingsPage(panes, path, 'newWindow');
    expect(shown()).toEqual({
        focused: 'primary',
        primary: 'inbox [settings]',
        secondary: '[settings]',
    });
    expect(newWindows).toEqual([path]);
});
