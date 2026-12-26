import { expect, test } from 'bun:test';
import type { ChatMessage, ChatUnreadPreview, Task } from '@haus/api';
import { testChat } from '../chats/chat.fixture.ts';
import {
    buildCapySidebar,
    type CapySidebarSources,
    joinedChannelIds,
    sortedOpenTaskSlots,
} from './sidebar-layout.ts';
import { agentDm, captainRow, openTaskRow, taskUnread } from './sidebar-model.ts';

const viewerUserId = 'usr_pat';
const channel = (id: string, participantUserIds: string[] = [viewerUserId]) =>
    testChat({ id, name: id, participantUserIds });
const dm = (fields: Parameters<typeof testChat>[0]) => testChat({ name: null, ...fields });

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
        viewerUserId,
        ...fields,
    }) satisfies CapySidebarSources;

test('the sidebar runs Captains, open Tasks, channels, then People', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [
                channel('eng'),
                dm({ id: 'dm-ada', kind: 'dm', peerUserId: 'ada', unreadCount: 2 }),
            ],
            openTasks: [task('t1', 'eng00001', '2026-11-18T10:00:00.000Z')],
        })
    );
    expect(sections).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge', 'orbit'], kind: 'captains' },
        { kind: 'open-tasks', tasks: [{ chatId: null, shortId: 'eng00001', taskId: 't1' }] },
        { chatIds: ['eng'], kind: 'channels' },
        { chatIds: ['dm-ada'], kind: 'people' },
    ]);
});

test('a new Haus keeps its Captains, Tasks and channels sections with nothing in them', () => {
    expect(buildCapySidebar(sources({ agentIds: [], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
        { chatIds: [], kind: 'channels' },
    ]);
});

test('one channel and no Captain, or one Captain and no channel, keeps the empty section', () => {
    expect(buildCapySidebar(sources({ agentIds: [], chats: [channel('eng')] }))).toEqual([
        { agentDmChatIds: {}, agentIds: [], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
        { chatIds: ['eng'], kind: 'channels' },
    ]);
    expect(buildCapySidebar(sources({ agentIds: ['forge'], chats: [] }))).toEqual([
        { agentDmChatIds: {}, agentIds: ['forge'], kind: 'captains' },
        { kind: 'open-tasks', tasks: [] },
        { chatIds: [], kind: 'channels' },
    ]);
});

test('People is hidden when there is no one, and Tasks stays for its New task button', () => {
    const sections = buildCapySidebar(
        sources({
            chats: [channel('eng'), dm({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge' })],
        })
    );
    expect(sections.map((section) => section.kind)).toEqual(['captains', 'open-tasks', 'channels']);
});

test('a Captain row shows its working state and counts its DM unread', () => {
    const chats = [dm({ id: 'dm-forge', kind: 'captain', peerAgentId: 'forge', unreadCount: 3 })];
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

test('only joined channels are listed, in Server order', () => {
    const chats = [channel('eng'), channel('launch', ['usr_sam']), channel('sec')];
    expect(joinedChannelIds(chats, viewerUserId)).toEqual(['eng', 'sec']);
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
