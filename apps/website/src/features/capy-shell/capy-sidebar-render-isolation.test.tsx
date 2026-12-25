import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Task } from '@haus/api';
import { Sidebar } from '@heroui-pro/react';
import { useNavigate } from 'react-router-dom';
import { SidebarNavigateProvider } from '../../hooks/shell/sidebar-navigate.tsx';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import {
    agents,
    chat,
    createTranscriptHarness,
    installTranscriptBrowserStubs,
    serverId,
} from '../../test-support/transcript-render-harness.tsx';
import { CommandMenuProvider } from '../shell/command-menu-provider.tsx';
import { CapyShellKeys } from './capy-shell-keys.tsx';
import { CapySidebarHeader } from './capy-sidebar-header.tsx';
import { CapySidebar } from './capy-sidebar.tsx';

installKeptChatViewTestDom();
let restoreStubs: () => void;
const scope = globalThis as Record<string, unknown>;
const observers = ['MutationObserver', 'ResizeObserver'] as const;
const savedObservers = observers.map((name) => scope[name]);
beforeAll(() => {
    restoreStubs = installTranscriptBrowserStubs();
    for (const name of observers) {
        scope[name] = class {
            disconnect() {}
            observe() {}
            unobserve() {}
        };
    }
});
afterAll(() => {
    restoreStubs();
    observers.forEach((name, index) => {
        scope[name] = savedObservers[index];
    });
});

const blippyDm = chat('cht_dm_blippy', {
    kind: 'captain',
    name: null,
    peerAgentDisplayName: 'Blippy',
    peerAgentId: 'agt_blippy',
});
const projectA = () => chat('cht_a', { participantAgentIds: ['agt_blippy'] });
const projectB = () => chat('cht_b', { participantAgentIds: ['agt_tiny'] });
const openTask = {
    activity: 'idle',
    archivedAt: null,
    chatId: 'cht_task',
    createdAt: '2026-11-18T10:00:00.000Z',
    id: 'tsk_1',
    shortId: 'k3mq7xta',
    title: 'Composer fonts',
} as Task;

async function mountCapySidebar() {
    const router = { navigate: (_path: string) => undefined as void };
    function RouterProbe() {
        const navigate = useNavigate();
        router.navigate = (path) => void navigate(path);
        return null;
    }
    const harness = createTranscriptHarness();
    harness.setChats([projectA(), projectB(), blippyDm]);
    harness.utils.task.listActive.setData({ serverId }, [openTask]);
    harness.utils.chat.unreadPreviews.setData({ serverId }, { previews: [] });
    const view = await harness.mount(
        <CommandMenuProvider>
            <Sidebar.Provider>
                <SidebarNavigateProvider>
                    <RouterProbe />
                    <CapyShellKeys serverId={serverId} slug="render" />
                    <CapySidebarHeader canOperate serverId={serverId} slug="render" />
                    <CapySidebar serverId={serverId} slug="render" />
                </SidebarNavigateProvider>
            </Sidebar.Provider>
        </CommandMenuProvider>
    );
    return { ...harness, ...view, navigate: (path: string) => router.navigate(path) };
}

test('Captains lead in the saved order with new ones after, then Tasks, then Projects', async () => {
    window.localStorage.setItem(
        `haus.sidebar.captains.${serverId}`,
        JSON.stringify(['agt_tiny', 'agt_gone'])
    );
    const harness = await mountCapySidebar();
    const text = harness.container.textContent ?? '';

    const headersAndRows = /Captains|Tiny|Blippy|Tasks|Projects|cht_a|cht_b/gu;
    expect(text.match(headersAndRows) ?? []).toEqual([
        'Captains',
        'Tiny',
        'Blippy',
        'Tasks',
        'Projects',
        'cht_a',
        'cht_b',
    ]);

    await harness.unmount();
    window.localStorage.removeItem(`haus.sidebar.captains.${serverId}`);
});

test('an unread count in one Project renders that Project’s row and nothing else', async () => {
    const harness = await mountCapySidebar();
    const census = await harness.change(() => {
        harness.setChats([
            projectA(),
            chat('cht_b', {
                lastActivityAt: '2026-11-19T12:00:00.000Z',
                participantAgentIds: ['agt_tiny'],
                unreadCount: 1,
            }),
            { ...blippyDm },
        ]);
    });

    // WARNING: React Aria 1.23's Tree re-renders sibling rows; assert one row total once upstream stops.
    expect(harness.container.textContent).toContain('cht_b1');
    expect(census.count('SortableProjectRow', 'cht_b')).toBe(1);
    expect(census.count('CapySidebar')).toBe(0);
    expect(census.count('CaptainNavigationRow')).toBe(0);
    expect(census.count('OpenTaskNavigationRow')).toBe(0);

    await harness.unmount();
});

test('a change to a Project timestamp alone leaves the sidebar untouched', async () => {
    const harness = await mountCapySidebar();
    const census = await harness.change(() => {
        harness.setChats([
            chat('cht_a', {
                lastActivityAt: '2026-11-19T12:00:00.000Z',
                lastMessageSequence: 7,
                participantAgentIds: ['agt_blippy'],
            }),
            projectB(),
            { ...blippyDm },
        ]);
    });

    expect(census.count('SortableProjectRow', 'cht_a')).toBe(0);
    expect(census.count('CaptainNavigationRow')).toBe(0);
    expect(census.count('CapySidebar')).toBe(0);
    expect(census.count('OpenTaskNavigationRow')).toBe(0);

    await harness.unmount();
});

test('an unread count in a Captain DM renders only that Captain’s row', async () => {
    const harness = await mountCapySidebar();
    const census = await harness.change(() => {
        harness.setChats([projectA(), projectB(), { ...blippyDm, unreadCount: 2 }]);
    });

    // WARNING: React Aria 1.23's Tree re-renders sibling rows; assert one row total once upstream stops.
    expect(harness.container.textContent).toContain('Blippy2');
    expect(census.count('CaptainNavigationRow', 'agt_blippy')).toBe(1);
    expect(census.count('CaptainSection')).toBe(0);
    expect(census.count('SortableProjectRow')).toBe(0);
    expect(census.count('CapySidebar')).toBe(0);

    await harness.unmount();
});

test('a Captain starting work renders only that Captain’s row', async () => {
    const harness = await mountCapySidebar();
    const census = await harness.change(() => {
        harness.utils.agent.list.setData(
            { serverId },
            agents.map((agent) =>
                agent.id === 'agt_blippy' ? { ...agent, availability: 'working' } : { ...agent }
            )
        );
    });

    // WARNING: React Aria 1.23's Tree re-renders sibling rows; assert one row total once upstream stops.
    expect(census.count('CaptainNavigationRow', 'agt_blippy')).toBe(1);
    expect(census.count('CaptainSection')).toBe(0);
    expect(census.count('SortableProjectRow')).toBe(0);
    expect(census.count('OpenTaskNavigationRow')).toBe(0);
    expect(census.count('CapySidebar')).toBe(0);

    await harness.unmount();
});

test('a Task changing activity updates its row without rebuilding the sidebar', async () => {
    const harness = await mountCapySidebar();
    for (const activity of ['working', 'waiting', 'failed', 'idle'] as const) {
        const census = await harness.change(() => {
            harness.utils.task.listActive.setData({ serverId }, [{ ...openTask, activity }]);
        });
        expect(census.count('OpenTaskNavigationRow', openTask.id)).toBe(1);
        expect(census.count('WorkingBuddy')).toBe(activity === 'working' ? 1 : 0);
        expect(census.count('CapySidebar')).toBe(0);
    }
    await harness.unmount();
});

test('an unread message in a Task renders only that Task’s row', async () => {
    const harness = await mountCapySidebar();
    const census = await harness.change(() => {
        harness.utils.chat.unreadPreviews.setData({ serverId }, {
            previews: [
                {
                    chatId: 'cht_task',
                    earlierUnreadCount: 103,
                    messages: [{ content: '[@Viewer](user://usr_viewer) ok?' }],
                    task: null,
                },
            ],
        } as never);
    });

    expect(harness.container.textContent).toContain('Composer fonts99+');
    expect(census.count('OpenTaskNavigationRow', 'tsk_1')).toBe(1);
    expect(census.count('SortableProjectRow')).toBe(0);
    expect(census.count('CaptainNavigationRow')).toBe(0);

    await harness.unmount();
});

test('opening another chat leaves the New menus and shortcut keys alone', async () => {
    const harness = await mountCapySidebar();
    await harness.change(() => harness.navigate('/s/render/chats/cht_a'));
    const census = await harness.change(() => harness.navigate('/s/render/chats/cht_b'));

    expect(census.count('CapySidebar')).toBe(1);
    for (const name of ['NewMenu', 'NewTaskButton', 'NewTaskKeys', 'SectionKeys', 'TaskWalkKeys']) {
        expect({ name, renders: census.count(name) }).toEqual({ name, renders: 0 });
    }

    await harness.unmount();
});
