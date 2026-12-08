import { expect, test } from 'bun:test';
import type { Chat, ChatMessage, ChatUnreadPreview, Task } from '@haus/api';
import {
    buildCapySidebar,
    type CapySidebarSources,
    projectIds,
    sortedOpenTaskSlots,
} from './sidebar-layout.ts';
import { agentDm, captainTile, openTaskRow, taskUnread } from './sidebar-model.ts';

const chat = (fields: Partial<Chat> & Pick<Chat, 'id' | 'kind'>) =>
    ({
        color: null,
        icon: null,
        name: null,
        participantAgentIds: [],
        peerAgentId: null,
        peerUserId: null,
        unreadCount: 0,
        ...fields,
    }) as Chat;

const task = (id: string, shortId: string, createdAt: string, chatId: string | null = null) =>
    ({
        archivedAt: null,
        chatId,
        createdAt,
        id,
        lastActivityAt: chatId ? '2026-11-18T12:30:00.000Z' : null,
        shortId,
        title: `Title ${shortId}`,
    }) as Task;

const preview = (chatId: string, contents: string[]) =>
    ({
        chatId,
        earlierUnreadCount: 1,
        messages: contents.map((content) => ({ content }) as ChatMessage),
        task: null,
    }) as ChatUnreadPreview;

const forge = {
    availability: 'working',
    avatarUrl: null,
    displayName: 'Forge',
    id: 'forge',
} as const;

const sources = (fields: Partial<CapySidebarSources>) =>
    ({
        agentIds: ['forge', 'orbit'],
        chats: [],
        openTasks: [],
        ...fields,
    }) satisfies CapySidebarSources;

test('the sidebar runs Captains, Projects, open Tasks, then People', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [
                chat({ id: 'eng', kind: 'channel', name: 'eng' }),
                chat({ id: 'dm-ada', kind: 'dm', peerUserId: 'ada', unreadCount: 2 }),
            ],
            openTasks: [task('t1', 'eng00001', '2026-11-18T10:00:00.000Z')],
        })
    );
    expect(sections).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge', 'orbit'], kind: 'captains' },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: null },
        { kind: 'open-tasks', tasks: [{ chatId: null, shortId: 'eng00001', taskId: 't1' }] },
        { chatIds: ['dm-ada'], kind: 'people' },
    ]);
});

test('a new Haus with no Captains and no Projects keeps both headers with nothing below', () => {
    expect(buildCapySidebar(sources({ agentIds: [], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { chatIds: [], kind: 'projects', teamRoomId: null },
    ]);
});

test('one Project and no Captain, or one Captain and no Project, keeps the empty header', () => {
    expect(
        buildCapySidebar(
            sources({ agentIds: [], chats: [chat({ id: 'eng', kind: 'channel', name: 'eng' })] })
        )
    ).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: null },
    ]);
    expect(buildCapySidebar(sources({ agentIds: ['forge'], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge'], kind: 'captains' },
        { chatIds: [], kind: 'projects', teamRoomId: null },
    ]);
});

test('#all is the team room, pinned first under Projects but not a Project', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [
                chat({ id: 'all', isAll: true, kind: 'channel', name: 'all' }),
                chat({ id: 'eng', kind: 'channel', name: 'eng' }),
            ],
        })
    );
    expect(sections).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge', 'orbit'], kind: 'captains' },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: 'all' },
    ]);
});

test('People and open Tasks are hidden when there are none', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [
                chat({ id: 'eng', kind: 'channel', name: 'eng' }),
                chat({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge' }),
            ],
        })
    );
    expect(sections.map((section) => section.kind)).toEqual(['captains', 'projects']);
});

test('a Captain tile shows its working state and counts its DM unread', () => {
    const chats = [chat({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge', unreadCount: 3 })];
    expect(captainTile(forge, agentDm(chats, 'forge'))).toEqual({
        agentId: 'forge',
        avatarUrl: null,
        dmChatId: 'dm-forge',
        name: 'Forge',
        presence: 'working',
        unreadCount: 3,
    });
    expect(captainTile({ ...forge, availability: 'idle' }, null)).toMatchObject({
        dmChatId: null,
        presence: null,
        unreadCount: 0,
    });
});

test('a Captain tile flags an Agent that needs attention or is paused', () => {
    expect(captainTile({ ...forge, availability: 'error' }, null).presence).toBe('error');
    expect(
        captainTile(
            { ...forge, availability: 'idle', wakePause: { reason: 'budget' } as never },
            null
        ).presence
    ).toBe('paused');
    expect(captainTile({ ...forge, availability: 'offline' }, null).presence).toBeNull();
});

test('Projects list in Server order; the sortable list applies the stored order', () => {
    const eng = chat({ id: 'eng', kind: 'channel', name: 'eng', participantAgentIds: ['forge'] });
    const sec = chat({ id: 'sec', kind: 'channel', name: 'sec', unreadCount: 4 });
    expect(projectIds([eng, sec])).toEqual(['eng', 'sec']);
});

test('open Tasks sort newest first, whoever they mention', () => {
    const tasks = [
        task('t1', 'eng00001', '2026-11-18T12:00:00.000Z', 'c1'),
        task('t2', 'sec00002', '2026-11-18T09:00:00.000Z', 'c2'),
        task('t3', 'eng00003', '2026-11-18T11:00:00.000Z', 'c3'),
    ];
    expect(sortedOpenTaskSlots(tasks).map((slot) => slot.shortId)).toEqual([
        'eng00001',
        'eng00003',
        'sec00002',
    ]);
    expect(
        taskUnread(preview('c2', ['[@Zach](user://zach) can you approve the rotation?']))
    ).toEqual({ unreadCount: 2 });
});

test("an active Task row is one line: title, unread, and its chat's last activity", () => {
    expect(
        openTaskRow({
            task: task('t2', 'eng00002', '2026-11-18T12:00:00Z', 'c2'),
            unread: taskUnread(undefined),
        })
    ).toEqual({
        chatId: 'c2',
        lastActivityAt: '2026-11-18T12:30:00.000Z',
        shortId: 'eng00002',
        state: 'active',
        taskId: 't2',
        title: 'Title eng00002',
        unreadCount: 0,
        working: false,
    });
});

test('a Task with no chat activity yet dates from its creation', () => {
    expect(
        openTaskRow({
            task: task('t1', 'eng00001', '2026-11-18T12:00:00Z'),
            unread: taskUnread(undefined),
        }).lastActivityAt
    ).toBe('2026-11-18T12:00:00Z');
});
