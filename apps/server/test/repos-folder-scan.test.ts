import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { RepoFolderAnswer } from '@haus/api';
import {
    connectComputer,
    type FrameClient,
    type InvocationHarness,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { addMember } from './model-connection.fixture.ts';

let setup: InvocationHarness;
let computer: FrameClient;
let member: HausClient;
const answered = new Set<unknown>();
const defaultFolder = '/Users/ada/.haus/computer/servers/srv/repos';

beforeAll(async () => {
    setup = await startInvocationHarness({ slug: 'repos-folder' });
    await setup.harness.sql`
        update computers
        set reported_inventory = reported_inventory || ${{ defaultReposFolder: defaultFolder, name: 'Studio' }}::jsonb
        where id = ${setup.computerId}
    `;
    member = await addMember(setup.harness, setup, 'user_repos_folder_member');
    computer = await connectComputer(setup.harness, setup.computerCredential);
    for (const repository of ['haus/haus', 'haus/site']) {
        await setup.harness.sql`
            insert into repos (server_id, repository) values (${setup.serverId}, ${repository})`;
    }
    await setup.harness.sql`
        insert into repo_folders (server_id, computer_id, repository, path, added_by_user_id)
        values (${setup.serverId}, ${setup.computerId}, 'haus/site', ${`${defaultFolder}/haus/site`}, null)
    `;
});

afterAll(async () => {
    computer?.close();
    member?.close();
    await setup?.close();
});

test('the attacher sets the Repos folder on the online Computer, and resets it to the reported default', async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    expect((await setup.owner.trpc.computer.repos.query(scope)).reposFolder).toEqual({
        kind: 'default',
        path: defaultFolder,
    });
    await expect(
        member.trpc.computer.setReposFolder.mutate({ ...scope, path: '/Volumes/code' })
    ).rejects.toThrow('Only the person who attached Studio');

    const setting = setup.owner.trpc.computer.setReposFolder.mutate({
        ...scope,
        path: '/Volumes/code/',
    });
    const asked = await answerNext({
        isDefault: false,
        kind: 'prepare-repos-folder',
        path: '/Volumes/code',
    });
    expect(asked.operation).toEqual({ kind: 'prepare-repos-folder', path: '/Volumes/code/' });
    expect(await setting).toEqual({ reposFolder: { kind: 'chosen', path: '/Volumes/code' } });

    const unwritable = setup.owner.trpc.computer.setReposFolder.mutate({
        ...scope,
        path: '/System',
    });
    await answerNext({ error: 'Haus Computer cannot write to /System.', kind: 'failed' });
    await expect(unwritable).rejects.toThrow('Haus Computer cannot write to /System.');

    const same = setup.owner.trpc.computer.setReposFolder.mutate({ ...scope, path: defaultFolder });
    await answerNext({ isDefault: true, kind: 'prepare-repos-folder', path: defaultFolder });
    expect(await same).toEqual({ reposFolder: { kind: 'default', path: defaultFolder } });
});

test("scan reads the online Computer and names each checkout's standing on the Server and this Device", async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    const scanning = setup.owner.trpc.computer.scanRepoFolders.mutate({
        ...scope,
        path: '/Users/ada/code',
    });
    await answerNext({
        checkouts: [
            { path: '/Users/ada/code/haus', repository: 'haus/haus' },
            { path: '/Users/ada/code/site', repository: 'haus/site' },
            { path: '/Users/ada/code/new', repository: 'acme/new' },
        ],
        kind: 'scan',
        path: '/Users/ada/code',
    });

    expect(await scanning).toEqual({
        checkouts: [
            {
                deviceFolder: null,
                onServer: true,
                path: '/Users/ada/code/haus',
                repository: 'haus/haus',
            },
            {
                deviceFolder: { kind: 'haus-clone', path: `${defaultFolder}/haus/site` },
                onServer: true,
                path: '/Users/ada/code/site',
                repository: 'haus/site',
            },
            {
                deviceFolder: null,
                onServer: false,
                path: '/Users/ada/code/new',
                repository: 'acme/new',
            },
        ],
        path: '/Users/ada/code',
    });
    await expect(
        member.trpc.computer.scanRepoFolders.mutate({ ...scope, path: '/Users/ada/code' })
    ).rejects.toThrow('Only the person who attached Studio');
});

test('haus-computer repo acts as the signed-in person: the attacher links, scans, lists and sets the folder', async () => {
    const owner = await loginSession('user_repos-folder');
    const other = await loginSession('user_repos_folder_member');
    const scope = { accessToken: owner, computerId: setup.computerId };
    const checkout = { path: '/Users/ada/src/cli', repository: 'Haus/CLI' };

    expect(await post('/computer/repos/add', { ...scope, ...checkout })).toEqual({
        body: {
            addedToServer: true,
            path: '/Users/ada/src/cli',
            repository: 'haus/cli',
            status: 'linked',
        },
        status: 200,
    });
    expect(await post('/computer/repos/add', { ...scope, ...checkout })).toEqual({
        body: { path: '/Users/ada/src/cli', repository: 'haus/cli', status: 'unchanged' },
        status: 200,
    });
    expect(
        await post('/computer/repos/add', { ...scope, ...checkout, accessToken: other })
    ).toMatchObject({ body: { code: 'denied' }, status: 403 });
    expect(
        await post('/computer/repos/scan', {
            ...scope,
            checkouts: [{ path: '/Users/ada/src/cli', repository: 'haus/cli' }],
            path: '/Users/ada/src',
        })
    ).toEqual({
        body: {
            checkouts: [
                {
                    deviceFolder: { kind: 'linked', path: '/Users/ada/src/cli' },
                    onServer: true,
                    path: '/Users/ada/src/cli',
                    repository: 'haus/cli',
                },
            ],
            path: '/Users/ada/src',
        },
        status: 200,
    });
    expect(await post('/computer/repos/folder', { ...scope, path: '/Volumes/repos' })).toEqual({
        body: { reposFolder: { kind: 'chosen', path: '/Volumes/repos' } },
        status: 200,
    });
    const listed = await post('/computer/repos/list', scope);
    expect(listed.body).toMatchObject({
        computerName: 'Studio',
        reposFolder: { kind: 'chosen', path: '/Volumes/repos' },
    });
    expect(listed.body.folders.map((folder: { kind: string }) => folder.kind)).toEqual([
        'linked',
        'haus-clone',
    ]);
    expect(
        await post('/computer/repos/folder', { ...scope, accessToken: other, path: null })
    ).toMatchObject({
        body: { code: 'denied' },
        status: 403,
    });
    expect(
        await post('/computer/repos/add', { ...scope, ...checkout, accessToken: 'not-a-token' })
    ).toMatchObject({
        body: { code: 'computer_login_malformed' },
        status: 400,
    });
});

test('resetting the Repos folder needs no Computer', async () => {
    const scope = { computerId: setup.computerId, serverId: setup.serverId };
    computer.close();
    await computer.closed;

    expect(await setup.owner.trpc.computer.setReposFolder.mutate({ ...scope, path: null })).toEqual(
        {
            reposFolder: { kind: 'default', path: defaultFolder },
        }
    );
});

async function answerNext(answer: RepoFolderAnswer) {
    const request = await computer.next(
        (frame) => frame.type === 'repo-folder-request' && !answered.has(frame.requestId)
    );
    answered.add(request.requestId);
    computer.send({ answer, requestId: request.requestId, type: 'repo-folder-result' });
    return request;
}

async function loginSession(subject: string) {
    const client = createHausClient(
        setup.harness,
        await setup.harness.humans.mintSessionToken(subject)
    );
    try {
        const started = await post('/computer/login', { origin: setup.harness.url.origin });
        await client.trpc.computer.login.approve.mutate({ userCode: started.body.userCode });
        const exchanged = await post('/computer/login/poll', {
            deviceCode: started.body.deviceCode,
        });
        return exchanged.body.accessToken as string;
    } finally {
        client.close();
    }
}

async function post(path: string, body: object) {
    const response = await fetch(new URL(path, setup.harness.url), {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    return { body: await response.json(), status: response.status };
}
