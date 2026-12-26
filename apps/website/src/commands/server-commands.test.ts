import { describe, expect, test } from 'bun:test';
import type { Agent } from '@haus/api';
import { testChat } from '../features/chats/chat.fixture.ts';
import { testProject } from '../features/chats/project.fixture.ts';
import { getCurrentChatId } from './current-chat-id.ts';
import { buildCommandGroups } from './server-commands.ts';
import { getCommandSearchText } from './types.ts';

const agent = {
    displayName: 'Cove',
    handle: 'cove',
    id: 'agt_cove',
} as Agent;
const chats = [
    testChat({ id: 'cht_launch', name: 'launch', participantUserIds: ['usr_sam'] }),
    testChat({ id: 'cht_cove', kind: 'captain', name: null, peerAgentId: agent.id }),
    testChat({ id: 'cht_bo', kind: 'dm', name: null, peerUserId: 'usr_bo' }),
];
const projects = [testProject({ color: 'violet', icon: 'RocketIcon', id: 'prj_ops', name: 'ops' })];

describe('Server command groups', () => {
    test('preserves Server navigation, Chats, current-Chat actions, settings, and developer groups', () => {
        const navigated: string[] = [];
        const groups = buildCommandGroups({
            agents: [agent],
            chats,
            devMode: false,
            navigate: (path) => navigated.push(path),
            openAgentProfile: () => undefined,
            pathname: '/s/dev/chats/cht_cove',
            projects,
            role: 'owner',
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        });

        expect(groups.map((group) => group.title)).toEqual([
            'Navigation',
            'Channels',
            'Projects',
            'Captains',
            'DMs',
            'Current Chat',
            'Settings',
            'Developer',
        ]);
        const titles = groups.flatMap((group) => group.commands.map((command) => command.title));
        expect(titles).toContain('Focus Composer');
        expect(titles).toContain('Captain Profile');
        expect(titles).not.toContain('Reminders');
        expect(groups.find((group) => group.id === 'developer')?.commands).toHaveLength(2);

        const captainChat = groups.find((group) => group.id === 'captain-chats')?.commands[0];
        expect(captainChat?.title).toBe('Cove');
        expect(captainChat?.keywords).toContain('cove');
        captainChat?.run();
        groups.find((group) => group.id === 'direct-messages')?.commands[0]?.run();
        expect(navigated).toEqual(['/s/dev/chats/cht_cove', '/s/dev/chats/cht_bo']);
    });

    test('a channel the person has not joined opens its chat, and a Project its settings', () => {
        const navigated: string[] = [];
        const groups = buildCommandGroups({
            agents: [agent],
            chats,
            devMode: false,
            navigate: (path) => navigated.push(path),
            openAgentProfile: () => undefined,
            pathname: '/s/dev',
            projects,
            role: 'owner',
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        });
        const [channel] = groups.find((group) => group.id === 'channels')?.commands ?? [];
        const [project] = groups.find((group) => group.id === 'projects')?.commands ?? [];

        expect(channel).toMatchObject({ icon: { kind: 'channel' }, title: 'launch' });
        expect(channel && getCommandSearchText(channel)).toContain('#launch');
        expect(project).toMatchObject({
            icon: { color: 'violet', icon: 'RocketIcon', kind: 'project' },
            title: 'ops',
        });
        channel?.run();
        project?.run();
        expect(navigated).toEqual(['/s/dev/chats/cht_launch', '/s/dev/settings/projects/prj_ops']);
    });

    test('recognizes Server Chat routes and omits operator commands for members', () => {
        expect(getCurrentChatId('/s/dev/chats/cht_cove', 'dev')).toBe('cht_cove');
        expect(getCurrentChatId('/s/dev/tasks', 'dev')).toBeNull();

        const navigated: string[] = [];
        const groups = buildCommandGroups({
            agents: [agent],
            chats,
            devMode: false,
            navigate: (path) => navigated.push(path),
            openAgentProfile: () => undefined,
            pathname: '/s/dev/tasks',
            projects,
            role: 'member',
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        });
        const titles = groups.flatMap((group) => group.commands.map((command) => command.title));

        expect(titles).toContain('Activity');
        expect(titles).not.toContain('Computers');
        expect(titles).not.toContain('Reminders');

        groups
            .find((group) => group.id === 'navigation')
            ?.commands.find((command) => command.title === 'Home')
            ?.run();
        expect(navigated).toEqual(['/s/dev']);
    });

    test('offers archived Chats, which no longer have a sidebar row', () => {
        const navigated: string[] = [];
        const groups = buildCommandGroups({
            agents: [agent],
            chats,
            devMode: false,
            navigate: (path) => navigated.push(path),
            openAgentProfile: () => undefined,
            pathname: '/s/dev/tasks',
            projects,
            role: 'member',
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        });

        groups
            .find((group) => group.id === 'navigation')
            ?.commands.find((command) => command.title === 'Archived chats')
            ?.run();
        expect(navigated).toEqual(['/s/dev/settings/archived']);
    });

    test('omits a retired Captain from chat commands', () => {
        const retiredChats = chats.map((chat) =>
            chat.id === 'cht_cove'
                ? {
                      ...chat,
                      peerAgentDisplayName: 'Cove',
                      peerAgentRetired: true,
                  }
                : chat
        );
        const groups = buildCommandGroups({
            agents: [],
            chats: retiredChats,
            devMode: false,
            navigate: () => undefined,
            openAgentProfile: () => undefined,
            pathname: '/s/dev/chats/cht_cove',
            projects,
            role: 'owner',
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        });
        const titles = groups.flatMap((group) => group.commands.map((command) => command.title));

        expect(titles).not.toContain('Cove');
        expect(titles).not.toContain('Focus Composer');
    });

    test('offers the composer only in a channel the person has joined', () => {
        const titlesFor = (viewerUserId: string) =>
            buildCommandGroups({
                agents: [agent],
                chats,
                devMode: false,
                navigate: () => undefined,
                openAgentProfile: () => undefined,
                pathname: '/s/dev/chats/cht_launch',
                projects,
                role: 'member',
                serverSlug: 'dev',
                setDevMode: () => undefined,
                viewerUserId,
            }).flatMap((group) => group.commands.map((command) => command.title));

        expect(titlesFor('usr_sam')).toContain('Focus Composer');
        expect(titlesFor('usr_ada')).toContain('Copy Chat Link');
        expect(titlesFor('usr_ada')).not.toContain('Focus Composer');
    });

    test('with the Capy shell on, Navigation offers Home in place of Chat and Inbox', () => {
        const navigated: string[] = [];
        const context = {
            agents: [agent],
            chats,
            devMode: false,
            navigate: (path: string) => navigated.push(path),
            openAgentProfile: () => undefined,
            pathname: '/s/dev/chats/cht_cove',
            projects,
            role: 'owner' as const,
            serverSlug: 'dev',
            setDevMode: () => undefined,
            viewerUserId: 'usr_ada',
        };
        const navigation = () =>
            buildCommandGroups(context)
                .find((group) => group.id === 'navigation')
                ?.commands.map((command) => command.title);

        expect(navigation()).toEqual([
            'Search',
            'Home',
            'Work · Issues',
            'Find tasks',
            'Drive',
            'Activity',
            'Members',
            'Archived chats',
        ]);
        const shortcuts = buildCommandGroups(context)
            .find((group) => group.id === 'navigation')
            ?.commands.filter((command) => command.shortcut)
            .map((command) => command.title);
        expect(shortcuts).toEqual(['Work · Issues', 'Find tasks', 'Drive', 'Activity']);
        buildCommandGroups(context)
            .find((group) => group.id === 'navigation')
            ?.commands.find((command) => command.title === 'Home')
            ?.run();
        expect(navigated).toEqual(['/s/dev']);
    });
});
