import { afterAll, beforeAll, expect, test } from 'bun:test';
import { repoAccessSchema, repoListSchema } from '@haus/api';
import { hashComputerSecret } from '../src/computers/service.ts';
import { connectComputer, type FrameClient } from './agent-invocations.fixture.ts';
import { type GithubFixture, startGithubFixture } from './github.fixture.ts';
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

test('repo.list answers from the Server alone: no Device and no GitHub is asked', async () => {
    const asked = { frames: computer.frames.length, github: fixture.fake.requests.length };
    const listed = await fixture.owner.trpc.repo.list.query({ serverId: fixture.serverId });

    expect(repoListSchema.parse(listed)).toEqual(listed);
    expect(listed.canManage).toBe(true);
    expect(listed.repos).toEqual([
        { devices: [], repository: 'acme/hidden' },
        {
            devices: [device(computerId, 'Studio', 'linked', '/Users/ada/src/acme/widgets')],
            repository: 'acme/widgets',
        },
        {
            devices: [
                device(computerId, 'Studio', 'haus-clone', '/Users/ada/.haus/repos/ada/notes'),
                device(offlineId, 'Mac mini', 'linked', '/Users/ada/notes'),
            ],
            repository: 'ada/notes',
        },
        { devices: [], repository: 'stranger/tools' },
    ]);
    const asMember = await member.trpc.repo.list.query({ serverId: fixture.serverId });
    expect(asMember.canManage).toBe(false);
    expect(
        computer.frames.slice(asked.frames).filter((frame) => frame.type === 'repo-folder-request')
    ).toEqual([]);
    expect(fixture.fake.requests.slice(asked.github)).toEqual([]);
});

test('repo.access says what GitHub answers about each repo', async () => {
    const access = await member.trpc.repo.access.query({ serverId: fixture.serverId });
    const acme = {
        account: { id: 77, login: 'Acme', type: 'Organization' },
        githubInstallationId: selected,
    };

    expect(repoAccessSchema.parse(access)).toEqual(access);
    expect(access.repos).toEqual([
        {
            githubAccess: { installation: acme, status: 'app-needs-access' },
            repository: 'acme/hidden',
        },
        { githubAccess: { status: 'ready' }, repository: 'acme/widgets' },
        { githubAccess: { status: 'ready' }, repository: 'ada/notes' },
        {
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'stranger/tools',
        },
    ]);
});

test("repo.reachable lists what the App's live installation reaches on one account, not the connected person's view", async () => {
    fixture.fake.users.set('ghu_owner', { id: 9001, login: 'ada' });
    fixture.fake.repositories.set(`ghu_owner:${selected}`, [
        { full_name: 'Acme/widgets', id: 1, private: true },
    ]);
    fixture.fake.repositories.set(`ghu_owner:${everything}`, []);
    const reachable = (owner: string, client = fixture.owner) =>
        client.trpc.repo.reachable.query({ owner, serverId: fixture.serverId });

    expect(await reachable('Acme')).toEqual({
        repositories: ['acme/gizmos', 'acme/widgets'],
        status: 'ready',
    });
    expect(await reachable('ada')).toEqual({
        repositories: ['ada/journal', 'ada/notes'],
        status: 'ready',
    });
    expect(await reachable('stranger')).toEqual({ status: 'no-installation' });
    fixture.fake.repositoryStatus.set(everything, 503);
    expect(await reachable('ada')).toEqual({ status: 'github-unavailable' });
    expect(await reachable('acme')).toMatchObject({ status: 'ready' });
    fixture.fake.repositoryStatus.delete(everything);
    await expect(reachable('acme', member)).rejects.toThrow(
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

test('without a GitHub connection, repo.access says so, repo.add refuses and repo.reachable is not connected', async () => {
    await fixture.harness
        .sql`update mcp_connections set preset = null where id = ${fixture.connectionId}`;
    try {
        const access = await fixture.owner.trpc.repo.access.query({ serverId: fixture.serverId });

        expect(new Set(access.repos.map((repo) => repo.githubAccess.status))).toEqual(
            new Set(['github-not-connected'])
        );
        await expect(
            fixture.owner.trpc.repo.add.mutate({
                repository: 'ada/more',
                serverId: fixture.serverId,
            })
        ).rejects.toThrow('GitHub is not connected to this Server. Connect it under Haus → GitHub');
        expect(
            await fixture.owner.trpc.repo.reachable.query({
                owner: 'acme',
                serverId: fixture.serverId,
            })
        ).toEqual({
            status: 'github-not-connected',
        });
    } finally {
        await fixture.harness
            .sql`update mcp_connections set preset = 'github' where id = ${fixture.connectionId}`;
    }
});

function device(id: string, name: string, kind: string, path: string) {
    return { computerId: id, computerName: name, kind, path };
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
