import { afterEach, expect, test } from 'bun:test';
import { cleanups, drainCleanups } from '../runner-test-server.ts';
import { createCodexToolServer } from './codex-tool-server.ts';
import { codexToolSpecs } from './codex-tools.ts';

afterEach(drainCleanups);

function openServer() {
    const server = createCodexToolServer();
    cleanups.push(() => server.close());
    const calls: string[] = [];
    const admit = (agent: string) =>
        server.admit({
            call(threadId, { name }) {
                calls.push(`${agent} ${threadId} ${name}`);
                return Promise.resolve({
                    content: [{ text: 'ran', type: 'text' }],
                    isError: false,
                });
            },
            tools: codexToolSpecs(),
        });
    return { admit, calls };
}

function callShell(url: string, token: string | null) {
    return fetch(url, {
        body: JSON.stringify({
            id: 1,
            jsonrpc: '2.0',
            method: 'tools/call',
            params: {
                _meta: { callId: 'exec-1', threadId: 'thr_1' },
                arguments: { command: ['ls'] },
                name: 'shell',
            },
        }),
        headers: token === null ? {} : { authorization: `Bearer ${token}` },
        method: 'POST',
    });
}

test('each Codex process reaches only its own Agent’s tools, and nobody else on the machine reaches any', async () => {
    const { admit, calls } = openServer();
    const ada = admit('ada');
    const grace = admit('grace');

    expect((await callShell(ada.url, null)).status).toBe(401);
    expect((await callShell(ada.url, 'guess')).status).toBe(401);
    expect(await (await callShell(grace.url, grace.token)).json()).toMatchObject({
        id: 1,
        result: { content: [{ text: 'ran', type: 'text' }], isError: false },
    });
    expect(calls).toEqual(['grace thr_1 shell']);

    ada.dismiss();
    expect((await callShell(ada.url, ada.token)).status).toBe(401);
});

test('it listens on loopback only', () => {
    const { admit } = openServer();
    expect(new URL(admit('ada').url).hostname).toBe('127.0.0.1');
});
