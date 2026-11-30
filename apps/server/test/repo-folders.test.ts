import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { RepoFolderAnswer } from '@haus/api';
import {
    connectComputer,
    digest,
    type FrameClient,
    type InvocationHarness,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import type { HausClient } from './haus-client.ts';
import { addMember } from './model-connection.fixture.ts';

let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
const memberComputerId = 'cmp_repofoldersgrace';
const answered = new Set<unknown>();

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'repo-folders' });
    await setup.harness.sql`
        update computers set reported_inventory = reported_inventory || '{"name":"Studio"}'::jsonb
        where id = ${setup.computerId}
    `;
    member = await addMember(setup.harness, setup, 'user_repo_folders_member');
    await setup.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${memberComputerId}, ${setup.serverId},
                ${setup.harness.humans.userIdForSubject('user_repo_folders_member')},
                ${digest('computer-credential-grace-mac-0001')}, ${{ name: 'Grace Mac', runtimes: [] }}::jsonb, 'healthy')
    `;
    computer = await connectComputer(setup.harness, setup.computerCredential);
});

afterAll(async () => {
    computer?.close();
    member?.close();
    await setup?.close();
});

test('only the attacher links checkouts; each path is read on the online Computer, and an Owner adds its repo', async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    await expect(
        member.trpc.computer.linkRepoFolders.mutate({ ...scope, paths: ['/Users/ada/src/haus'] })
    ).rejects.toThrow('Only the person who attached Studio can link a folder');

    const linking = setup.owner.trpc.computer.linkRepoFolders.mutate({
        ...scope,
        paths: ['/Users/ada/src/haus/', '/Users/ada/src/other'],
    });
    const inspect = await answerNext(computer, {
        kind: 'inspect',
        path: '/Users/ada/src/haus',
        repository: 'Haus/Haus',
    });
    await answerNext(computer, { error: 'Its origin is not on github.com.', kind: 'failed' });

    expect(inspect.operation).toEqual({ kind: 'inspect', path: '/Users/ada/src/haus/' });
    expect(await linking).toEqual({
        outcomes: [
            {
                addedToServer: true,
                path: '/Users/ada/src/haus',
                repository: 'haus/haus',
                status: 'linked',
            },
            {
                message: 'Its origin is not on github.com.',
                path: '/Users/ada/src/other',
                reason: 'failed',
                status: 'refused',
            },
        ],
    });
    expect(await setup.owner.trpc.computer.repos.query(scope)).toMatchObject({
        canEdit: true,
        canRemove: true,
        folders: [{ addedBy: { name: 'Ada' }, kind: 'linked', path: '/Users/ada/src/haus' }],
        reposFolder: { kind: 'default', path: null },
    });
    expect(await member.trpc.computer.repos.query(scope)).toMatchObject({
        canEdit: false,
        canRemove: false,
    });

    const states = setup.owner.trpc.computer.repoFolderStates.query(scope);
    await answerNext(computer, {
        kind: 'check',
        states: [{ path: '/Users/ada/src/haus', state: 'missing' }],
    });
    expect(await states).toEqual({ states: [{ path: '/Users/ada/src/haus', state: 'missing' }] });
});

test("a member's Device links only listed repos, and refuses while offline", async () => {
    const scope = { computerId: memberComputerId, serverId: setup.serverId };
    await expect(
        member.trpc.computer.linkRepoFolders.mutate({ ...scope, paths: ['/Users/grace/haus'] })
    ).rejects.toThrow('Grace Mac is offline.');

    const grace = await connectComputer(setup.harness, 'computer-credential-grace-mac-0001');
    try {
        const linking = member.trpc.computer.linkRepoFolders.mutate({
            ...scope,
            paths: ['/Users/grace/haus', '/Users/grace/secret', '/Users/grace/haus-2'],
        });
        await answerNext(grace, {
            kind: 'inspect',
            path: '/Users/grace/haus',
            repository: 'haus/haus',
        });
        await answerNext(grace, {
            kind: 'inspect',
            path: '/Users/grace/secret',
            repository: 'grace/secret',
        });
        await answerNext(grace, {
            kind: 'inspect',
            path: '/Users/grace/haus-2',
            repository: 'haus/haus',
        });
        const { outcomes } = await linking;

        expect(outcomes[0]).toEqual({
            addedToServer: false,
            path: '/Users/grace/haus',
            repository: 'haus/haus',
            status: 'linked',
        });
        expect(outcomes[1]).toMatchObject({ reason: 'not-on-server', status: 'refused' });
        expect(outcomes[1]?.status === 'refused' && outcomes[1].message).toBe(
            "grace/secret is not one of this Server's repos. Ask an Owner or Admin to add it under Haus → Repositories, then link the folder."
        );
        expect(outcomes[2]).toEqual({
            message:
                'Grace Mac already has a linked folder for haus/haus at /Users/grace/haus. Remove it first.',
            path: '/Users/grace/haus-2',
            reason: 'conflict',
            status: 'refused',
        });
        expect(await repos()).not.toContain('grace/secret');
    } finally {
        grace.close();
    }
});

test('Change folder re-points a linked folder to another checkout of the same repo, never while worktrees remain', async () => {
    const scope = {
        computerId: setup.computerId,
        repository: 'haus/haus',
        serverId: setup.serverId,
    };
    const wrong = setup.owner.trpc.computer.changeRepoFolder.mutate({
        ...scope,
        path: '/Users/ada/site',
    });
    await answerNext(computer, {
        kind: 'inspect',
        path: '/Users/ada/site',
        repository: 'haus/site',
    });
    await expect(wrong).rejects.toThrow(
        '/Users/ada/site is a checkout of haus/site, not haus/haus.'
    );

    const kept = '/Users/ada/.haus/computer/servers/srv/worktrees/agt_1/haus/haus';
    const busy = setup.owner.trpc.computer.changeRepoFolder.mutate({
        ...scope,
        path: '/Volumes/haus',
    });
    await answerNext(computer, { kind: 'inspect', path: '/Volumes/haus', repository: 'haus/haus' });
    const asked = await answerNext(computer, { kind: 'worktrees', worktrees: [kept] });
    expect(asked.operation).toEqual({ kind: 'worktrees', path: '/Users/ada/src/haus' });
    await expect(busy).rejects.toThrow(
        `Haus still has worktrees of /Users/ada/src/haus on Studio: ${kept}. Change the folder once they are gone.`
    );

    const changing = setup.owner.trpc.computer.changeRepoFolder.mutate({
        ...scope,
        path: '/Volumes/haus',
    });
    await answerNext(computer, { kind: 'inspect', path: '/Volumes/haus', repository: 'haus/haus' });
    await answerNext(computer, { kind: 'worktrees', worktrees: [] });
    expect(await changing).toEqual({
        changed: true,
        path: '/Volumes/haus',
        repository: 'haus/haus',
    });
    await expect(
        member.trpc.computer.changeRepoFolder.mutate({ ...scope, path: '/Users/ada/src/haus' })
    ).rejects.toThrow('Only the person who attached Studio');
});

test('unlinking a linked folder forgets it without touching its files', async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    const unlinking = setup.owner.trpc.computer.removeRepoFolder.mutate({
        ...scope,
        repository: 'haus/haus',
    });
    const asked = await answerNext(computer, { kind: 'worktrees', worktrees: [] });

    expect(asked.operation).toEqual({ kind: 'worktrees', path: '/Volumes/haus' });
    expect(await unlinking).toEqual({ removed: true, repository: 'haus/haus' });
    expect((await setup.owner.trpc.computer.repos.query(scope)).folders).toEqual([]);
});

test('a Haus clone blocks linking the same repo and cannot be re-pointed; removing waits for its worktrees, then deletes it on the Device', async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    const clone = '/Users/ada/.haus/computer/servers/srv/repos/haus/docs';
    await setup.harness
        .sql`insert into repos (server_id, repository) values (${setup.serverId}, 'haus/docs')`;
    await setup.harness.sql`
        insert into repo_folders (server_id, computer_id, repository, path, added_by_user_id)
        values (${setup.serverId}, ${setup.computerId}, 'haus/docs', ${clone}, null)
    `;

    const linking = setup.owner.trpc.computer.linkRepoFolders.mutate({
        ...scope,
        paths: ['/Users/ada/docs'],
    });
    await answerNext(computer, {
        kind: 'inspect',
        path: '/Users/ada/docs',
        repository: 'haus/docs',
    });
    expect((await linking).outcomes).toEqual([
        {
            message: `Studio already has Haus's own clone for haus/docs at ${clone}. Remove it first.`,
            path: '/Users/ada/docs',
            reason: 'conflict',
            status: 'refused',
        },
    ]);
    await expect(
        setup.owner.trpc.computer.changeRepoFolder.mutate({
            ...scope,
            path: '/Users/ada/docs',
            repository: 'haus/docs',
        })
    ).rejects.toThrow("Studio's folder for haus/docs is Haus's own clone");

    await expect(
        member.trpc.computer.removeRepoFolder.mutate({ ...scope, repository: 'haus/docs' })
    ).rejects.toThrow('Only the person who attached Studio, an Owner, or an Admin');
    const refused = setup.owner.trpc.computer.removeRepoFolder.mutate({
        ...scope,
        repository: 'Haus/Docs',
    });
    await answerNext(computer, { kind: 'worktrees', worktrees: [`${clone}-wt`] });
    await expect(refused).rejects.toThrow(
        `Haus still has worktrees of ${clone} on Studio: ${clone}-wt.`
    );

    const kept = setup.owner.trpc.computer.removeRepoFolder.mutate({
        ...scope,
        repository: 'Haus/Docs',
    });
    await answerNext(computer, { kind: 'worktrees', worktrees: [] });
    const deleting = await answerNext(computer, {
        error: `${clone} is a checkout of haus/site, not haus/docs, so Haus Computer leaves it on disk.`,
        kind: 'failed',
    });
    expect(deleting.operation).toEqual({
        kind: 'remove-clone',
        path: clone,
        reposFolder: null,
        repository: 'haus/docs',
    });
    await expect(kept).rejects.toThrow('so Haus Computer leaves it on disk.');
    expect((await setup.owner.trpc.computer.repos.query(scope)).folders).toMatchObject([
        { kind: 'haus-clone', path: clone },
    ]);

    const removing = setup.owner.trpc.computer.removeRepoFolder.mutate({
        ...scope,
        repository: 'haus/docs',
    });
    await answerNext(computer, { kind: 'worktrees', worktrees: [] });
    await answerNext(computer, { kind: 'remove-clone', path: clone, removed: true });
    expect(await removing).toEqual({ removed: true, repository: 'haus/docs' });
    expect((await setup.owner.trpc.computer.repos.query(scope)).folders).toEqual([]);
    expect(await repos()).toContain('haus/docs');
});

async function answerNext(client: FrameClient, answer: RepoFolderAnswer) {
    const request = await client.next(
        (frame) => frame.type === 'repo-folder-request' && !answered.has(frame.requestId)
    );
    answered.add(request.requestId);
    client.send({ answer, requestId: request.requestId, type: 'repo-folder-result' });
    return request;
}

async function repos() {
    const rows = await setup.harness.sql`
        select repository from repos where server_id = ${setup.serverId} order by repository`;
    return rows.map((row: { repository: string }) => row.repository);
}
