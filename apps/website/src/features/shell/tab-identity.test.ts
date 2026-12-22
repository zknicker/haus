import { expect, test } from 'vitest';
import { parseTabPage, resolveTabIdentity, type TabIdentityRecords } from './tab-identity.ts';

const app = (path: string) => ({ kind: 'app', path }) as const;

const records: TabIdentityRecords = {
    artifactTitle: null,
    agents: [{ avatarUrl: 'https://a/blippy.png', displayName: 'Blippy', id: 'ag1' }],
    browserTab: null,
    chats: [
        {
            color: 'blue',
            icon: 'Rocket01Icon',
            id: 'c1',
            kind: 'channel',
            name: 'product',
            peerAgentDisplayName: null,
            peerAgentId: null,
        },
        {
            color: null,
            icon: null,
            id: 'd1',
            kind: 'captain',
            name: null,
            peerAgentDisplayName: 'Blippy',
            peerAgentId: 'ag1',
        },
    ],
    taskTitle: null,
};

test('app paths parse to the page they show', () => {
    expect(parseTabPage(app('/s/acme/chats/c1?message=m1'))).toEqual({
        chatId: 'c1',
        kind: 'chat',
    });
    expect(parseTabPage(app('/s/acme/captain/ag1'))).toEqual({ agentId: 'ag1', kind: 'captain' });
    expect(parseTabPage(app('/s/acme/agents/ag1/setup'))).toEqual({
        agentId: 'ag1',
        kind: 'agent',
    });
    expect(parseTabPage(app('/s/acme/files/c1'))).toEqual({ chatId: 'c1', kind: 'files' });
    expect(parseTabPage(app('/s/acme/artifacts/workspaceFile%3Aag1%3Aplan.md?title=Plan'))).toEqual(
        { kind: 'artifact', shared: null, title: 'Plan' }
    );
    expect(parseTabPage(app('/s/acme/settings/members'))).toEqual({
        kind: 'settings',
        page: 'members',
    });
    expect(parseTabPage(app('/s/acme/inbox'))).toEqual({ kind: 'inbox' });
    expect(parseTabPage(app('/s/acme/artifacts'))).toEqual({
        kind: 'section',
        section: 'artifacts',
    });
    expect(parseTabPage(app('/s/acme/artifacts/art_123?revision=rev_456'))).toEqual({
        kind: 'artifact',
        shared: { artifactId: 'art_123', revisionId: 'rev_456' },
        title: null,
    });
    expect(parseTabPage(app('/s/acme/chats/%E0'))).toEqual({ chatId: '%E0', kind: 'chat' });
});

test('a channel shows its icon box; a DM and an Agent page show the avatar', () => {
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/chats/c1')), records)).toEqual({
        label: 'product',
        mark: { color: 'blue', icon: 'Rocket01Icon', kind: 'channel' },
        place: null,
    });
    const dm = resolveTabIdentity(parseTabPage(app('/s/acme/chats/d1')), records);
    expect(dm.label).toBe('Blippy');
    expect(dm.mark).toEqual({ kind: 'avatar', name: 'Blippy', src: 'https://a/blippy.png' });
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/agents/ag1')), records).label).toBe(
        'Blippy'
    );
});

test('a page whose record has not loaded keeps an empty slot', () => {
    expect(
        resolveTabIdentity(parseTabPage(app('/s/acme/chats/c1')), { ...records, chats: null })
    ).toEqual({ label: '', mark: { kind: 'none' }, place: null });
});

test('an Attachments page wears its chat mark and names it as context', () => {
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/files/c1')), records)).toEqual({
        label: 'Attachments',
        mark: { color: 'blue', icon: 'Rocket01Icon', kind: 'channel' },
        place: '#product › attachments',
    });
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/files/d1')), records).place).toBe(
        'DM › attachments'
    );
});

test('a shared artifact tab shows its file title once the record loads', () => {
    const page = parseTabPage(app('/s/acme/artifacts/art_123'));
    expect(page).toEqual({
        kind: 'artifact',
        shared: { artifactId: 'art_123', revisionId: null },
        title: null,
    });
    expect(resolveTabIdentity(page, records)).toEqual({
        label: '',
        mark: { glyph: 'artifact', kind: 'glyph' },
        place: null,
    });
    expect(resolveTabIdentity(page, { ...records, artifactTitle: 'Launch plan' }).label).toBe(
        'Launch plan'
    );
    const workspace = parseTabPage(app('/s/acme/artifacts/workspaceFile%3Aag1%3Aplan.md'));
    expect(resolveTabIdentity(workspace, records).label).toBe('Workspace');
});

test('a pull request tab shows its repository name and number', () => {
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/pulls/acme/api/1423')), records)).toEqual({
        label: 'api#1423',
        mark: { glyph: 'pullRequest', kind: 'glyph' },
        place: 'acme/api',
    });
});

test('a Task tab shows its title, with the short id standing in until it loads', () => {
    const task = parseTabPage(app('/s/acme/tasks/k3mq7xta'));
    expect(task).toEqual({ kind: 'task', shortId: 'k3mq7xta' });
    expect(parseTabPage(app('/s/acme/tasks/SEC-12'))).not.toMatchObject({ kind: 'task' });
    expect(resolveTabIdentity(task, records)).toEqual({
        label: 'k3mq7xta',
        mark: { glyph: 'task', kind: 'glyph' },
        place: null,
    });
    expect(resolveTabIdentity(task, { ...records, taskTitle: 'Fulfillment audit' })).toEqual({
        label: 'Fulfillment audit',
        mark: { glyph: 'task', kind: 'glyph' },
        place: 'k3mq7xta',
    });
    expect(parseTabPage(app('/s/acme/tasks/SEC'))).toEqual({
        kind: 'section',
        section: 'tasks',
    });
});

test('sections wear their glyph; web pages prefer the live title and favicon', () => {
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/tasks')), records)).toEqual({
        label: 'Tasks',
        mark: { glyph: 'tasks', kind: 'glyph' },
        place: null,
    });
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/artifacts')), records)).toEqual({
        label: 'Drive',
        mark: { glyph: 'artifacts', kind: 'glyph' },
        place: null,
    });
    const web = { kind: 'browser', title: 'Old', url: 'https://x.dev', viewId: 'v1' } as const;
    expect(resolveTabIdentity(parseTabPage(web), records)).toEqual({
        label: 'Old',
        mark: { kind: 'favicon', loading: false, url: null },
        place: 'https://x.dev',
    });
    expect(
        resolveTabIdentity(parseTabPage(web), {
            ...records,
            browserTab: {
                faviconUrl: 'https://x.dev/f.ico',
                loading: true,
                title: 'New',
                url: 'https://x.dev/a',
            },
        })
    ).toEqual({
        label: 'New',
        mark: { kind: 'favicon', loading: true, url: 'https://x.dev/f.ico' },
        place: 'https://x.dev/a',
    });
});

test('the new tab page reads as New tab with a globe', () => {
    const page = parseTabPage({ kind: 'newTab' });
    expect(page).toEqual({ kind: 'newTab' });
    expect(resolveTabIdentity(page, records)).toEqual({
        label: 'New tab',
        mark: { glyph: 'newTab', kind: 'glyph' },
        place: null,
    });
});

test('the Server root is Home', () => {
    const home = { label: 'Home', mark: { glyph: 'home', kind: 'glyph' }, place: null };
    expect(resolveTabIdentity(parseTabPage(app('/s/acme')), records)).toEqual(home);
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/')), records)).toEqual(home);
});

test('the Inbox is its own tab page, not Home', () => {
    const inbox = { label: 'Inbox', mark: { glyph: 'inbox', kind: 'glyph' }, place: null };
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/inbox')), records)).toEqual(inbox);
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/inbox?d=dcs_1')), records)).toEqual(inbox);
});

test('a Settings tab is named for the page it shows', () => {
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/settings/archived')), records)).toEqual({
        label: 'Archived chats',
        mark: { glyph: 'settings', kind: 'glyph' },
        place: null,
    });
    expect(resolveTabIdentity(parseTabPage(app('/s/acme/settings')), records).label).toBe(
        'Settings'
    );
});
