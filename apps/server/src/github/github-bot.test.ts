import { describe, expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { createGithubApp } from './github-app.ts';
import { createGithubBot } from './github-bot.ts';

const mcpUrl = 'https://api.githubcopilot.com/mcp/';
const userAuthorization = 'Bearer ghu_user';
const hour = 3_600_000;

describe('createGithubBot', () => {
    test('sends a tool call for an installed owner as the App', async () => {
        const harness = await createHarness();
        await harness.call(toolCall('MerchBaseCo'));
        expect(harness.sent).toEqual(['Bearer ghs_1']);
        expect(harness.targets).toEqual([{ owner: 'MerchBaseCo', repo: 'core' }]);
    });

    test('keeps the user token for discovery and ownerless reads', async () => {
        const harness = await createHarness();
        await harness.call(ownerlessCall('search_code'));
        await harness.call(ownerlessCall('get_me'));
        await harness.call(JSON.stringify({ id: 3, method: 'tools/list', params: {} }));
        await harness.call('not json');
        expect(harness.sent).toEqual(new Array(4).fill(userAuthorization));
        expect(harness.mints()).toBe(0);
    });

    test('refuses an owner without an installation instead of acting as the person', async () => {
        const harness = await createHarness();
        const body = await (await harness.call(toolCall('someone-else'))).json();
        expect(body).toMatchObject({
            id: 7,
            result: {
                content: [
                    {
                        text: 'The Haus GitHub App is not installed on someone-else, so Agents cannot act there. Ask an Owner or Admin to install it on someone-else.',
                    },
                ],
                isError: true,
            },
        });
        expect(harness.sent).toEqual([]);
    });

    test('changes a listed repo with a token for that repo alone', async () => {
        const harness = await createHarness();
        await harness.call(ownedCall('push_files', 'core'));
        expect(harness.scopes).toEqual([{ repositories: ['core'] }]);
        expect(harness.sent).toEqual(['Bearer ghs_1']);
    });

    test.each(['push_files', 'issue_write', 'actions_run_trigger', 'a_tool_added_later'])(
        'refuses %s on a repo that is not listed',
        async (name) => {
            const harness = await createHarness();
            const body = await (await harness.call(ownedCall(name, 'elsewhere'))).json();
            expect(body).toMatchObject({
                id: 7,
                result: {
                    content: [
                        {
                            text: "merchbaseco/elsewhere is not one of this Server's repos, so Agents can read it on GitHub but not change it. An Owner or Admin adds it under Haus → GitHub.",
                        },
                    ],
                    isError: true,
                },
            });
            expect(harness.sent).toEqual([]);
            expect(harness.mints()).toBe(0);
        }
    );

    test.each(['get_file_contents', 'pull_request_read', 'actions_list', 'search_issues'])(
        'lets %s read a repo that is not listed',
        async (name) => {
            const harness = await createHarness();
            await harness.call(ownedCall(name, 'elsewhere'));
            expect(harness.sent).toEqual(['Bearer ghs_1']);
        }
    );

    test('refuses a change that names no repo, except to GitHub Projects', async () => {
        const harness = await createHarness();
        const ruleset = await (await harness.call(ownedCall('create_repository_ruleset'))).json();
        expect(ruleset).toMatchObject({ id: 7, result: { isError: true } });
        expect(harness.sent).toEqual([]);
        await harness.call(ownedCall('projects_write'));
        expect(harness.sent).toEqual(['Bearer ghs_1']);
    });

    test('refuses an ownerless write and an unreadable tool call', async () => {
        const harness = await createHarness();
        const write = await (await harness.call(ownerlessCall('create_repository'))).json();
        const unreadable = await (
            await harness.call(
                JSON.stringify({ id: 9, method: 'tools/call', params: { arguments: { owner: 1 } } })
            )
        ).json();
        expect(write).toMatchObject({ id: 7, result: { isError: true } });
        expect(unreadable).toMatchObject({ id: 9, result: { isError: true } });
        expect(harness.sent).toEqual([]);
    });

    test('reuses a token until shortly before it expires', async () => {
        const harness = await createHarness();
        await harness.call(toolCall());
        harness.advance(hour - 6 * 60_000);
        await harness.call(toolCall());
        harness.advance(2 * 60_000);
        await harness.call(toolCall());
        expect(harness.sent).toEqual(['Bearer ghs_1', 'Bearer ghs_1', 'Bearer ghs_2']);
    });

    test('shares one mint between concurrent calls', async () => {
        const harness = await createHarness();
        await Promise.all([harness.call(toolCall()), harness.call(toolCall())]);
        expect(harness.mints()).toBe(1);
    });

    test('mints a fresh token once after a 401', async () => {
        const harness = await createHarness();
        harness.rejected.add('Bearer ghs_1');
        const response = await harness.call(toolCall());
        expect(response.status).toBe(200);
        expect(harness.sent).toEqual(['Bearer ghs_1', 'Bearer ghs_2']);
    });

    test('fails the call rather than posting as the user when minting fails', async () => {
        const harness = await createHarness();
        harness.mintStatus = 403;
        await expect(harness.call(toolCall())).rejects.toThrow('403');
        expect(harness.sent).toEqual([]);
    });
});

function toolCall(owner = 'merchbaseco') {
    return JSON.stringify({
        id: 7,
        method: 'tools/call',
        params: { arguments: { owner, repo: 'core' }, name: 'add_issue_comment' },
    });
}

function ownedCall(name: string, repo?: string) {
    return JSON.stringify({
        id: 7,
        method: 'tools/call',
        params: { arguments: { owner: 'merchbaseco', repo }, name },
    });
}

function ownerlessCall(name: string) {
    return JSON.stringify({ id: 7, method: 'tools/call', params: { arguments: {}, name } });
}

async function createHarness() {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    let clock = 0;
    let minted = 0;
    const harness = {
        advance(ms: number) {
            clock += ms;
        },
        call: (body: string) =>
            bot.fetch('connection-one', next)(mcpUrl, {
                body,
                headers: { Authorization: userAuthorization },
                method: 'POST',
            }),
        mints: () => minted,
        mintStatus: 201,
        scopes: [] as unknown[],
        targets: [] as { owner: string; repo: string | undefined }[],
        rejected: new Set<string>(),
        sent: [] as (string | null)[],
    };
    const app = await createGithubApp(
        {
            appId: '123456',
            clientId: 'client',
            clientSecret: 'secret',
            privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
            slug: 'haus-test',
            webhookSecret: 'w'.repeat(32),
        },
        {
            fetch: (async (_url: string, init?: RequestInit) => {
                if (harness.mintStatus !== 201) {
                    return new Response('{}', { status: harness.mintStatus });
                }
                minted += 1;
                harness.scopes.push(init?.body ? JSON.parse(String(init.body)) : null);
                return Response.json(
                    {
                        expires_at: new Date(clock + hour).toISOString(),
                        token: `ghs_${minted}`,
                    },
                    { status: 201 }
                );
            }) as unknown as typeof fetch,
        }
    );
    const bot = createGithubBot(
        app,
        (_connectionId, target) => {
            harness.targets.push(target);
            return Promise.resolve(
                target.owner.toLowerCase() === 'merchbaseco'
                    ? { installationId: 42, listed: target.repo === 'core' }
                    : null
            );
        },
        () => clock
    );
    const next = (_url: string | URL, init?: RequestInit) => {
        const authorization = new Headers(init?.headers).get('Authorization');
        harness.sent.push(authorization);
        const rejected = authorization !== null && harness.rejected.has(authorization);
        return Promise.resolve(new Response('{}', { status: rejected ? 401 : 200 }));
    };
    return harness;
}
