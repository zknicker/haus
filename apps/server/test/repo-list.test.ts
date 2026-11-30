import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type RepoFolderAnswer, repoListSchema } from '@haus/api';
import { hashComputerSecret } from '../src/computers/service.ts';
import { connectComputer, type FrameClient } from './agent-invocations.fixture.ts';
import { type GithubFixture, startGithubFixture } from './github-fixture.ts';
import type { HausClient } from './haus-client.ts';
import { addMember } from './model-connection.fixture.ts';

const secret = 'repo-list-computer-secret-0123456789abcdef';
const selected = 5201;
const everything = 5202;
const offlineId = 'cmp_repolistoffline0';
const computerId = 'cmp_repoliststudio00';
let fixture: GithubFixture;
let computer: FrameClient;
let member: HausClient;
const answered = new Set<unknown>();

beforeAll(async () => {
    fixture = await startGithubFixture('repo_list');
    member = await addMember(fixture.harness, fixture, 'repo_list_member');
    await insertComputer(computerId, 'Studio', hashComputerSecret(secret));
    await insertComputer(offlineId, 'Mac mini', 'c'.repeat(64));
    fixture.fake.installations.set(selected, {
        account: { id: 77, login: 'Acme', type: 'Organization' },
        id: selected,
    });
    fixture.fake.installationRepositories.set(selected, ['widgets']);
    fixture.fake.appRepositories.set(selected, [
        { full_name: 'Acme/widgets', id: 1, private: true },
        { full_name: 'Acme/gizmos', id: 2, private: false },
    ]);
    fixture.fake.appRepositories.set(everything, [
        { full_name: 'ada/notes', id: 3, private: true },
        { full_name: 'ada/Journal', id: 4, private: true },
    ]);
    fixture.fake.installations.set(everything, {
        account: { id: 78, login: 'ada', type: 'User' },
        id: everything,
        repository_selection: 'all',
    });
    await insertInstallation('ghi_repolistacme0001', selected, 77, 'Acme', 'selected');
    await insertInstallation('ghi_repolistada00001', everything, 78, 'ada', 'all');
    for (const repository of ['acme/widgets', 'acme/hidden', 'ada/notes', 'stranger/tools']) {
        await fixture.harness.sql`
            insert into repos (server_id, repository) values (${fixture.serverId}, ${repository})`;
    }
    await insertFolder(
        computerId,
        'acme/widgets',
        '/Users/ada/src/acme/widgets',
        fixture.ownerUserId
    );
    await insertFolder(computerId, 'ada/notes', '/Users/ada/.haus/repos/ada/notes', null);
    await insertFolder(offlineId, 'ada/notes', '/Users/ada/notes', fixture.ownerUserId);
    computer = await connectComputer(fixture.harness, secret);
});

afterAll(async () => {
    computer?.close();
    member?.close();
    await fixture?.close();
});

test('repo.list carries the Server GitHub facts, the App access per repo, and each Device folder by kind', async () => {
    const listing = fixture.owner.trpc.repo.list.query({ serverId: fixture.serverId });
    await answerNext({
        kind: 'check',
        states: [
            { path: '/Users/ada/.haus/repos/ada/notes', state: 'present' },
            { path: '/Users/ada/src/acme/widgets', state: 'missing' },
        ],
    });
    const listed = await listing;

    expect(repoListSchema.parse(listed)).toEqual(listed);
    expect(listed.canManage).toBe(true);
    expect(listed.github).toEqual({
        connectionId: fixture.connectionId,
        hasLiveInstallation: true,
        status: 'connected',
    });
    const acme = {
        account: { id: 77, login: 'Acme', type: 'Organization' },
        githubInstallationId: selected,
    };
    expect(listed.repos).toEqual([
        {
            devices: [],
            githubAccess: { installation: acme, status: 'app-needs-access' },
            repository: 'acme/hidden',
        },
        {
            devices: [
                device(computerId, 'Studio', 'linked', '/Users/ada/src/acme/widgets', 'missing'),
            ],
            githubAccess: { status: 'ready' },
            repository: 'acme/widgets',
        },
        {
            devices: [
                device(
                    computerId,
                    'Studio',
                    'haus-clone',
                    '/Users/ada/.haus/repos/ada/notes',
                    'present'
                ),
                device(offlineId, 'Mac mini', 'linked', '/Users/ada/notes', null),
            ],
            githubAccess: { status: 'ready' },
            repository: 'ada/notes',
        },
        {
            devices: [],
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'stranger/tools',
        },
    ]);
    const asMember = member.trpc.repo.list.query({ serverId: fixture.serverId });
    await answerNext({ kind: 'check', states: [] });
    expect((await asMember).canManage).toBe(false);
});

test("repo.reachable lists what the App's live installations reach, not the connected person's view, marking the ones already added", async () => {
    fixture.fake.users.set('ghu_owner', { id: 9001, login: 'ada' });
    fixture.fake.repositories.set(`ghu_owner:${selected}`, [
        { full_name: 'Acme/widgets', id: 1, private: true },
    ]);
    fixture.fake.repositories.set(`ghu_owner:${everything}`, []);

    expect(await fixture.owner.trpc.repo.reachable.query({ serverId: fixture.serverId })).toEqual({
        repos: [
            { onServer: false, private: false, repository: 'acme/gizmos' },
            { onServer: true, private: true, repository: 'acme/widgets' },
            { onServer: false, private: true, repository: 'ada/journal' },
            { onServer: true, private: true, repository: 'ada/notes' },
        ],
        status: 'ready',
        truncated: false,
    });
    expect(
        await fixture.owner.trpc.repo.reachable.query({ query: 'GIZ', serverId: fixture.serverId })
    ).toMatchObject({ repos: [{ repository: 'acme/gizmos' }] });
    fixture.fake.repositoryStatus.set(everything, 503);
    expect(await fixture.owner.trpc.repo.reachable.query({ serverId: fixture.serverId })).toEqual({
        status: 'github-unavailable',
    });
    fixture.fake.repositoryStatus.delete(everything);
    await expect(member.trpc.repo.reachable.query({ serverId: fixture.serverId })).rejects.toThrow(
        "Only an Owner or Admin adds or removes this Server's repos."
    );
});

test('repo.add takes a repo by name only when the App reads it through a live installation', async () => {
    const add = (repository: string, client = fixture.owner) =>
        client.trpc.repo.add.mutate({ repository, serverId: fixture.serverId });

    expect(await add('Ada/Journal')).toEqual({ added: true, repository: 'ada/journal' });
    expect(await add('acme/widgets')).toEqual({ added: false, repository: 'acme/widgets' });
    await expect(add('acme/widgtes')).rejects.toThrow(
        'The Haus GitHub App cannot reach acme/widgtes. Check the name, or give the App access to it under Haus → GitHub.'
    );
    await expect(add('ada/joural')).rejects.toThrow(
        'The Haus GitHub App cannot reach ada/joural. Check the name'
    );
    expect(fixture.fake.requests).toContain('GET /repos/ada/joural');
    await expect(add('stranger/tools-2')).rejects.toThrow(
        'The Haus GitHub App cannot reach stranger/tools-2.'
    );
    await expect(add('ada/other', member)).rejects.toThrow(
        "Only an Owner or Admin adds or removes this Server's repos."
    );
    expect(await repos()).toContain('ada/journal');
    expect(await repos()).not.toContain('acme/widgtes');
    expect(await repos()).not.toContain('ada/joural');
});

test('repo.remove drops the repo and every Device folder record without asking any Device, even an offline one', async () => {
    const before = computer.frames.length;
    await expect(
        member.trpc.repo.remove.mutate({ repository: 'ada/notes', serverId: fixture.serverId })
    ).rejects.toThrow("Only an Owner or Admin adds or removes this Server's repos.");

    expect(
        await fixture.owner.trpc.repo.remove.mutate({
            repository: 'ada/notes',
            serverId: fixture.serverId,
        })
    ).toEqual({
        removed: true,
        repository: 'ada/notes',
    });
    expect(
        await fixture.owner.trpc.repo.remove.mutate({
            repository: 'ada/notes',
            serverId: fixture.serverId,
        })
    ).toEqual({
        removed: false,
        repository: 'ada/notes',
    });
    expect(await repos()).not.toContain('ada/notes');
    expect(
        await fixture.harness.sql`select path from repo_folders where repository = 'ada/notes'`
    ).toEqual([]);
    expect(
        computer.frames.slice(before).filter((frame) => frame.type === 'repo-folder-request')
    ).toEqual([]);
});

test('without a GitHub connection, repo.list says so, repo.add refuses and repo.reachable is not connected', async () => {
    await fixture.harness
        .sql`update mcp_connections set preset = null where id = ${fixture.connectionId}`;
    try {
        const listing = fixture.owner.trpc.repo.list.query({ serverId: fixture.serverId });
        await answerNext({ kind: 'check', states: [] });
        const listed = await listing;

        expect(listed.github).toEqual({ status: 'not-connected' });
        expect(new Set(listed.repos.map((repo) => repo.githubAccess.status))).toEqual(
            new Set(['github-not-connected'])
        );
        await expect(
            fixture.owner.trpc.repo.add.mutate({
                repository: 'ada/more',
                serverId: fixture.serverId,
            })
        ).rejects.toThrow('GitHub is not connected to this Server. Connect it under Haus → GitHub');
        expect(
            await fixture.owner.trpc.repo.reachable.query({ serverId: fixture.serverId })
        ).toEqual({
            status: 'github-not-connected',
        });
    } finally {
        await fixture.harness
            .sql`update mcp_connections set preset = 'github' where id = ${fixture.connectionId}`;
    }
});

function device(id: string, name: string, kind: string, path: string, state: string | null) {
    return { computerId: id, computerName: name, kind, path, state };
}

async function answerNext(answer: RepoFolderAnswer) {
    const request = await computer.next(
        (frame) => frame.type === 'repo-folder-request' && !answered.has(frame.requestId)
    );
    answered.add(request.requestId);
    computer.send({ answer, requestId: request.requestId, type: 'repo-folder-result' });
    return request;
}

async function repos() {
    const rows = await fixture.harness.sql`
        select repository from repos where server_id = ${fixture.serverId} order by repository`;
    return rows.map((row: { repository: string }) => row.repository);
}

async function insertComputer(id: string, name: string, hash: string) {
    await fixture.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${id}, ${fixture.serverId}, ${fixture.ownerUserId}, ${hash},
                ${{ name, runtimes: [] }}::jsonb, 'offline')
    `;
}

async function insertFolder(id: string, repository: string, path: string, adder: string | null) {
    await fixture.harness.sql`
        insert into repo_folders (server_id, computer_id, repository, path, added_by_user_id)
        values (${fixture.serverId}, ${id}, ${repository}, ${path}, ${adder})
    `;
}

async function insertInstallation(
    id: string,
    installationId: number,
    accountId: number,
    login: string,
    selection: 'all' | 'selected'
) {
    const now = new Date();
    await fixture.harness.sql`
        insert into github_installations
            (id, server_id, connection_id, installation_id, account_id, account_login, account_type,
             repository_selection, permissions, events, status, created_at, updated_at, synced_at)
        values (${id}, ${fixture.serverId}, ${fixture.connectionId}, ${installationId},
                ${accountId}, ${login}, ${login === 'ada' ? 'User' : 'Organization'}, ${selection},
                ${{ contents: 'write', metadata: 'read' }}::jsonb, '{}', 'active', ${now}, ${now}, ${now})
    `;
}
