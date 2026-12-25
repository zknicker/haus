import { expect, test } from 'bun:test';
import type { Chat, ChatMessage, ChatUnreadPreview, Task } from '@haus/api';
import {
    buildCapySidebar,
    type CapySidebarSources,
    projectIds,
    sortedOpenTaskSlots,
} from './sidebar-layout.ts';
import { agentDm, captainRow, openTaskRow, taskUnread } from './sidebar-model.ts';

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
        activity: 'idle',
        archivedAt: null,
        captainId: null,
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

test('the sidebar runs Captains, open Tasks, Projects, then People', () => {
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
        { kind: 'open-tasks', tasks: [{ chatId: null, shortId: 'eng00001', taskId: 't1' }] },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: null },
        { chatIds: ['dm-ada'], kind: 'people' },
    ]);
});

test('a new Haus keeps its Projects, Captains and Tasks sections with nothing in them', () => {
    expect(buildCapySidebar(sources({ agentIds: [], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
        { chatIds: [], kind: 'projects', teamRoomId: null },
    ]);
});

test('one Project and no Captain, or one Captain and no Project, keeps the empty section', () => {
    expect(
        buildCapySidebar(
            sources({ agentIds: [], chats: [chat({ id: 'eng', kind: 'channel', name: 'eng' })] })
        )
    ).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: null },
    ]);
    expect(buildCapySidebar(sources({ agentIds: ['forge'], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge'], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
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
        { kind: 'open-tasks', tasks: [] },
        { chatIds: ['eng'], kind: 'projects', teamRoomId: 'all' },
    ]);
});

test('People is hidden when there is no one, and Tasks stays for its New task button', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [
                chat({ id: 'eng', kind: 'channel', name: 'eng' }),
                chat({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge' }),
            ],
        })
    );
    expect(sections.map((section) => section.kind)).toEqual(['captains', 'open-tasks', 'projects']);
});

test('a Captain row shows its working state and counts its DM unread', () => {
    const chats = [chat({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge', unreadCount: 3 })];
    expect(captainRow(forge, agentDm(chats, 'forge'))).toEqual({
        agentId: 'forge',
        avatarUrl: null,
        dmChatId: 'dm-forge',
        name: 'Forge',
        unreadCount: 3,
        working: true,
    });
    expect(captainRow({ ...forge, availability: 'idle' }, null)).toMatchObject({
        dmChatId: null,
        unreadCount: 0,
        working: false,
    });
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

test('open Tasks ready to review lead the list, and subtasks stay under their parent', () => {
    const pull = {
        additions: 12,
        checks: 'passing',
        deletions: 3,
        number: 7,
        repository: 'haus/web',
        review: 'none',
        state: 'open',
    } as const;
    const newest = task('t1', 'ord00001', '2026-12-04');
    const ready = { ...task('t2', 'ord00002', '2026-12-02'), pullStatuses: [pull] };
    const parent = task('t3', 'ord00003', '2026-12-01');
    const readyChild = {
        ...task('t4', 'ord00004', '2026-12-03'),
        parentTask: { id: 't3', originSequence: null, shortId: 'ord00003', title: 'Parent' },
        pullStatuses: [pull],
    };
    expect(
        sortedOpenTaskSlots([newest, ready, parent, readyChild]).map((slot) => slot.taskId)
    ).toEqual(['t2', 't1', 't3', 't4']);
});

test('an active Task row carries its title, mark and unread count', () => {
    expect(
        openTaskRow({
            task: {
                ...task('t2', 'eng00002', '2026-11-18T12:00:00Z', 'c2'),
                mark: 'ready',
                markLabel: 'PR #7 · Awaiting review',
            },
            unread: taskUnread(undefined),
        })
    ).toEqual({
        captainId: null,
        chatId: 'c2',
        mark: 'ready',
        markLabel: 'PR #7 · Awaiting review',
        shortId: 'eng00002',
        taskId: 't2',
        title: 'Title eng00002',
        unreadCount: 0,
    });
});

test('active subtasks stay beside their parent and become roots when it archives', () => {
    const root = task('a', 'ord00001', '2026-12-01');
    const other = task('b', 'ord00002', '2026-12-02');
    const under = (id: string, day: string, parent: Task) => ({
        ...task(id, id, day),
        parentTask: {
            id: parent.id,
            title: parent.title,
            shortId: parent.shortId,
            originSequence: null,
        },
    });
    const first = under('c', '2026-12-03', root);
    const second = under('d', '2026-12-04', root);
    const nested = under('e', '2026-12-05', second);
    const tasks = [first, second, nested, other];
    const rows = sortedOpenTaskSlots([...tasks, root]);
    expect(rows.map((row) => row.taskId)).toEqual(['b', 'a', 'd', 'e', 'c']);
    expect(rows.map((row) => row.descendants ?? 0)).toEqual([0, 3, 1, 0, 0]);
    expect(rows.map((row) => row.rails ?? [])).toEqual([[], [], [true], [true, false], [false]]);
    const promoted = sortedOpenTaskSlots([...tasks, { ...root, archivedAt: '2026-12-06' }]);
    expect(promoted.map((row) => row.taskId)).toEqual(['d', 'e', 'c', 'b']);
    expect(promoted.map((row) => row.rails ?? [])).toEqual([[], [false], [], []]);
});
