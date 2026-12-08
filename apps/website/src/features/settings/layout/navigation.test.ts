import assert from 'node:assert/strict';
import test from 'node:test';
import { settingsNavGroups, settingsPageLabel } from './navigation.ts';

function railShape(input: { canOperate: boolean; query: string }) {
    return settingsNavGroups(input).map((group) => ({
        label: group.label,
        rows: group.matches.map((match) =>
            match.row ? `${match.item.label} · ${match.row}` : match.item.label
        ),
    }));
}

test('the rail groups pages by whose settings they are and hides Devices from members', () => {
    assert.deepEqual(railShape({ canOperate: true, query: '' }), [
        {
            label: 'You',
            rows: ['Profile', 'Preferences', 'Appearance', 'Notifications', 'Shortcuts', 'Servers'],
        },
        { label: 'Captains', rows: ['Models', 'Git', 'Skills', 'Connections'] },
        {
            label: 'Haus',
            rows: [
                'General',
                'Members',
                'Projects',
                'GitHub',
                'Devices',
                'Usage',
                'Archived chats',
            ],
        },
    ]);
    assert.deepEqual(railShape({ canOperate: false, query: '' }).at(-1), {
        label: 'Haus',
        rows: ['General', 'Members', 'Projects', 'GitHub', 'Usage', 'Archived chats'],
    });
});

test('search matches page titles and rows at word starts, naming the row it found', () => {
    const search = (query: string, canOperate = true) =>
        railShape({ canOperate, query }).flatMap((group) =>
            group.rows.map((row) => `${group.label}: ${row}`)
        );
    assert.deepEqual(
        {
            background: search('background'),
            blur: search('blur'),
            chatgpt: search('chatgpt', false),
            ember: search('ember'),
            mem: search('  MEM '),
            newProject: search('new proj', false),
            proj: search('proj', false),
            reposit: search('reposit', false),
            runtimes: search('runtimes'),
            serverId: search('server id'),
            testNotification: search('test notification'),
            time: search('time'),
            zoom: search('zoom'),
        },
        {
            background: ['You: Appearance · Background'],
            blur: ['You: Appearance · Blur'],
            chatgpt: ['Captains: Models · ChatGPT plan'],
            ember: [],
            mem: ['Haus: Members'],
            newProject: ['Haus: Projects · New project'],
            proj: ['Captains: Connections · Project access', 'Haus: Projects'],
            reposit: ['Haus: GitHub · Repositories'],
            runtimes: [],
            serverId: ['Haus: General · Server ID'],
            testNotification: ['You: Notifications · Test notification'],
            time: ['You: Profile · Timezone'],
            zoom: ['You: Shortcuts · Zoom in'],
        }
    );
});

test('search does not reveal operator pages to members', () => {
    assert.deepEqual(railShape({ canOperate: false, query: '1password' }), []);
    assert.deepEqual(railShape({ canOperate: true, query: '1password' }), [
        { label: 'Haus', rows: ['Devices · 1Password'] },
    ]);
});

test('a page names its window and tab; anything else falls back to Settings', () => {
    assert.deepEqual(
        ['archived', 'computers', 'projects', 'retired', undefined].map(settingsPageLabel),
        ['Archived chats', 'Devices', 'Projects', undefined, undefined]
    );
});
