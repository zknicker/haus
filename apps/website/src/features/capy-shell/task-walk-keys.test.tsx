import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { TaskListItem } from '@haus/api';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { isMacPlatform } from '../../hooks/browser/browser-shortcut-keys.ts';
import { SidebarNavigateProvider } from '../../hooks/shell/sidebar-navigate.tsx';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import {
    createTranscriptHarness,
    installTranscriptBrowserStubs,
    serverId,
} from '../../test-support/transcript-render-harness.tsx';
import { CommandMenuProvider } from '../shell/command-menu-provider.tsx';
import { CapyShellKeys } from './capy-shell-keys.tsx';
import { toggleFoldedTask } from './folded-tasks.ts';

installKeptChatViewTestDom();
let restoreStubs: () => void;
beforeAll(() => {
    restoreStubs = installTranscriptBrowserStubs();
});
afterAll(() => {
    restoreStubs();
});

const task = (id: string, day: number, parent?: string) =>
    ({
        activity: 'working',
        archivedAt: null,
        chatId: `cht_${id}`,
        createdAt: `2026-11-${day}T10:00:00.000Z`,
        id: `tsk_${id}`,
        parentTask: parent ? { id: `tsk_${parent}` } : null,
        shortId: id,
        title: id,
    }) as TaskListItem;

test('next and previous Task work in Settings, where the sidebar shows no Tasks', async () => {
    const { go, pathname, press, view } = await openSettings();
    await press('ArrowDown');
    expect(pathname()).toBe('/s/render/tasks/newest');
    await press('ArrowDown');
    expect(pathname()).toBe('/s/render/tasks/parent');
    await go('/s/render/settings/shortcuts');
    await press('ArrowUp');
    expect(pathname()).toBe('/s/render/tasks/child');
    await view.unmount();
});

test('a branch folded in the sidebar stays one row for the walk', async () => {
    toggleFoldedTask('tsk_parent');
    const { pathname, press, view } = await openSettings();
    await press('ArrowUp');
    expect(pathname()).toBe('/s/render/tasks/parent');
    toggleFoldedTask('tsk_parent');
    await view.unmount();
});

test('New task starts with the Captain whose chat is open when the keys are pressed', async () => {
    const { go, press, search, view } = await openSettings();
    await go('/s/render/captain/agt_blippy');
    await press('KeyN');
    expect(search()).toBe('?captain=agt_blippy');
    await go('/s/render/captain/agt_tiny');
    await press('KeyN');
    expect(search()).toBe('?captain=agt_tiny');
    await view.unmount();
});

async function openSettings() {
    const harness = createTranscriptHarness();
    harness.utils.task.listActive.setData({ serverId }, [
        task('newest', 20),
        task('parent', 19),
        task('child', 18, 'parent'),
    ]);
    const router: { navigate: (path: string) => void; pathname: string; search: string } = {
        navigate: () => undefined,
        pathname: '',
        search: '',
    };
    function Probe() {
        router.navigate = useNavigate();
        ({ pathname: router.pathname, search: router.search } = useLocation());
        return null;
    }
    const view = await harness.mount(
        <SidebarNavigateProvider>
            <Probe />
            <CommandMenuProvider>
                <CapyShellKeys serverId={serverId} slug="render" />
            </CommandMenuProvider>
        </SidebarNavigateProvider>
    );
    const go = (path: string) => React.act(async () => router.navigate(path));
    const press = (code: string) =>
        React.act(async () => {
            const command = isMacPlatform() ? { metaKey: true } : { ctrlKey: true };
            const chord = { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false };
            window.dispatchEvent(
                Object.assign(new Event('keydown', { cancelable: true }), {
                    ...chord,
                    ...command,
                    code,
                    key: code.replace('Key', ''),
                })
            );
        });
    await go('/s/render/settings/shortcuts');
    return { go, pathname: () => router.pathname, press, search: () => router.search, view };
}
